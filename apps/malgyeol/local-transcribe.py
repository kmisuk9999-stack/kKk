#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
고요STT · local-transcribe.py
로컬에서 오디오 파일의 잡음을 줄이고 Whisper로 받아쓰기까지 하는 단일 파일 스크립트.
API 키·토큰·서버 전송 없음. 모델은 처음 한 번만 내려받아 이 컴퓨터에 저장됩니다.

준비:
    pip install faster-whisper numpy

사용:
    python local-transcribe.py 녹음.m4a --lang ko --model small
    python local-transcribe.py *.wav --lang ko --model medium --out 결과폴더
    python local-transcribe.py 녹음.mp3 --no-clean          # 잡음 정리 없이 받아쓰기만
    python local-transcribe.py 녹음.m4a --clean-only        # 잡음 정리 WAV만 만들기
    python local-transcribe.py --help

결과물(원본 폴더 또는 --out 폴더):
    이름.txt   받아쓴 전체 글
    이름.srt   구간별 자막(시작·끝 시간)
    이름_clean.wav   잡음 정리본(16 kHz 모노)  ← --clean-only 가 아니면 같이 저장
"""
import argparse
import os
import sys
import time
import wave

import numpy as np

AUDIO_EXTS = {".m4a", ".mp3", ".wav", ".webm", ".ogg", ".flac", ".aac", ".opus", ".mp4", ".caf", ".amr", ".wma"}
SR = 16000
FRAME = 1024
HOP = 512


# ---------------------------------------------------------------- DSP (numpy only)
def _sqrt_hann(n):
    return np.sqrt(0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n) / n)).astype(np.float32)


def _frame_rms(x, n=1024, hop=512):
    if len(x) < n:
        return np.array([float(np.sqrt(np.mean(x * x)) if len(x) else 0.0)], dtype=np.float32)
    nf = (len(x) - n) // hop + 1
    idx = np.arange(nf)[:, None] * hop + np.arange(n)[None, :]
    frames = x[idx]
    return np.sqrt(np.mean(frames * frames, axis=1)).astype(np.float32)


def _stft(x, win, n=FRAME, hop=HOP):
    pad = n - ((len(x) - n) % hop) if len(x) >= n else n
    xp = np.concatenate([x, np.zeros(max(pad, 0), dtype=np.float32)])
    nf = (len(xp) - n) // hop + 1
    idx = np.arange(nf)[:, None] * hop + np.arange(n)[None, :]
    frames = xp[idx] * win[None, :]
    return np.fft.rfft(frames, axis=1)


def _istft(spec, win, out_len, n=FRAME, hop=HOP):
    frames = np.fft.irfft(spec, n=n, axis=1).astype(np.float32) * win[None, :]
    out = np.zeros(n + hop * (len(frames) - 1), dtype=np.float32)
    for i in range(len(frames)):
        out[i * hop:i * hop + n] += frames[i]
    return out[:out_len]


def _eq_curve(freqs, hp=90.0, lp=8000.0, hum=True, presence=True):
    f = np.maximum(freqs, 1e-3)
    g = 1.0 / np.sqrt(1.0 + (hp / f) ** 4)            # 저역 컷
    g *= 1.0 / np.sqrt(1.0 + (f / max(lp, 500.0)) ** 4)  # 고역 컷
    if hum:
        for f0 in (60.0, 120.0):
            if f0 < freqs[-1]:
                bw = max(3.0, f0 * 0.035)
                g *= 1.0 - 0.92 * np.exp(-0.5 * ((f - f0) / bw) ** 2)
    if presence:
        g *= 10 ** (-1.5 * np.exp(-0.5 * (np.log2(f / 280.0) / 0.8) ** 2) / 20.0)
        g *= 10 ** (3.5 * np.exp(-0.5 * (np.log2(f / 3000.0) / 0.8) ** 2) / 20.0)
    return g.astype(np.float32)


def _compress(x, sr=SR, threshold_db=-24.0, ratio=3.5, attack=0.004, release=0.16):
    n = 512
    hop = 256
    if len(x) < n * 2:
        return x
    rms = _frame_rms(x, n=n, hop=hop)
    db = 20 * np.log10(np.maximum(rms, 1e-9))
    over = np.maximum(db - threshold_db, 0.0)
    target_db = -over * (1.0 - 1.0 / ratio)
    gain = 10 ** (target_db / 20.0)
    out_gain = np.empty_like(gain)
    g = 1.0
    a_att = np.exp(-hop / sr / attack)
    a_rel = np.exp(-hop / sr / release)
    for i in range(len(gain)):
        coef = a_att if gain[i] < g else a_rel
        g = coef * g + (1 - coef) * gain[i]
        out_gain[i] = g
    centers = (np.arange(len(out_gain)) * hop + n / 2).astype(np.float32)
    full = np.interp(np.arange(len(x), dtype=np.float32), centers, out_gain).astype(np.float32)
    return x * full


def denoise(x, sr=SR, strength=55.0, hp=90.0, lp=8000.0, hum=True, presence=True, compress=True, verbose=True):
    """스펙트럼 잡음 억제 + 주파수 EQ + 압축 + 피크 정규화. x: float32 모노."""
    x = np.asarray(x, dtype=np.float32)
    if len(x) < FRAME:
        return x
    win = _sqrt_hann(FRAME)
    strength = float(np.clip(strength, 0, 100))
    alpha = 0.2 + (strength / 100.0) * 2.4
    floor_db = -(12.0 + (strength / 100.0) * 22.0)
    floor_gain = 10 ** (floor_db / 20.0)

    # 1) 조용한 프레임(하위 15%)의 평균 스펙트럼을 잡음 프로파일로
    rms = _frame_rms(x)
    order = np.argsort(rms)
    k = max(1, int(len(order) * 0.15))
    median = rms[order[len(order) // 2]]
    picked = [int(i) for i in order[:k] if rms[i] <= median * 0.5]
    if len(picked) < max(2, int(len(order) * 0.02)):
        picked = [int(i) for i in order[: max(1, int(len(order) * 0.05))]]
    if len(picked) > 600:
        step = len(picked) / 600.0
        picked = [picked[int(i * step)] for i in range(600)]
    nf = (len(x) - FRAME) // HOP + 1
    idx = np.arange(nf)[:, None] * HOP + np.arange(FRAME)[None, :]
    all_frames = np.fft.rfft(x[idx] * win[None, :], axis=1)
    noise_pow = np.mean(np.abs(all_frames[picked]) ** 2, axis=0)
    noise_mag = np.sqrt(noise_pow) * 1.15
    # 주파수 방향 5빈 스무딩
    ker = np.ones(5) / 5.0
    noise_mag = np.convolve(np.pad(noise_mag, 2, mode="edge"), ker, mode="valid").astype(np.float32)

    freqs = np.fft.rfftfreq(FRAME, 1.0 / sr)
    eq = _eq_curve(freqs, hp=hp, lp=lp, hum=hum, presence=presence)

    # 2) 의사결정 기반 위너 게인
    bins = FRAME // 2 + 1
    gain_prev = np.ones(bins, dtype=np.float32)
    gamma_prev = np.ones(bins, dtype=np.float32)
    a = 0.98
    a2 = alpha * alpha
    nk = noise_mag * noise_mag * a2 + 1e-18
    out_spec = np.empty_like(all_frames)
    for t in range(nf):
        p = np.abs(all_frames[t]) ** 2
        gamma = p / nk
        xi = a * gain_prev * gain_prev * gamma_prev + (1 - a) * np.maximum(gamma - 1.0, 0.0)
        g = xi / (1.0 + xi)
        g = np.clip(g, floor_gain, 1.0)
        gamma_prev = gamma
        gain_prev = g
        gs = 0.25 * np.concatenate([g[:1], g[:-1]]) + 0.5 * g + 0.25 * np.concatenate([g[1:], g[-1:]])
        out_spec[t] = all_frames[t] * gs * eq
    y = _istft(out_spec, win, len(x))

    if compress:
        y = _compress(y, sr=sr)
    # 3) 피크 −1 dBFS 정규화 (최대 +18 dB)
    peak = float(np.max(np.abs(y))) if len(y) else 0.0
    if peak > 1e-5:
        gain = min(10 ** (-1.0 / 20.0) / peak, 7.94)
        y = y * gain
    return np.clip(y, -1.0, 1.0).astype(np.float32)


# ---------------------------------------------------------------- audio io
def _decode_pyav(path):
    import av
    resampler = av.audio.resampler.AudioResampler(format="s16", layout="mono", rate=SR)
    chunks = []
    with av.open(path, mode="r") as container:
        for frame in container.decode(audio=0):
            got = resampler.resample(frame)
            if got is None:
                continue
            if not isinstance(got, (list, tuple)):
                got = [got]
            for rf in got:
                chunks.append(rf.to_ndarray().reshape(-1))
        try:
            tail = resampler.resample(None)
            if tail:
                if not isinstance(tail, (list, tuple)):
                    tail = [tail]
                for rf in tail:
                    chunks.append(rf.to_ndarray().reshape(-1))
        except Exception:
            pass
    if not chunks:
        raise RuntimeError("오디오 프레임이 없습니다")
    pcm = np.concatenate(chunks).astype(np.int16)
    return (pcm.astype(np.float32) / 32768.0).astype(np.float32)


def _decode_ffmpeg(path):
    import shutil
    import subprocess
    exe = shutil.which("ffmpeg")
    if not exe:
        raise RuntimeError("ffmpeg 없음")
    res = subprocess.run([exe, "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
    return (np.frombuffer(res.stdout, dtype=np.int16).astype(np.float32) / 32768.0).astype(np.float32)


def decode(path):
    """어떤 형식이든 16 kHz 모노 float32로 디코딩. PyAV(av) → ffmpeg → faster-whisper 순서로 시도."""
    errors = []
    for fn in (_decode_pyav, _decode_ffmpeg):
        try:
            return fn(path)
        except Exception as e:
            errors.append("%s: %s" % (fn.__name__, e))
    try:
        from faster_whisper.audio import decode_audio
        return np.asarray(decode_audio(path, sampling_rate=SR), dtype=np.float32)
    except Exception as e:
        errors.append("faster_whisper: %s" % e)
    raise RuntimeError("오디오를 열지 못했습니다. (pip install faster-whisper numpy 필요) " + " / ".join(errors))


def write_wav(path, x, sr=SR):
    x = np.clip(np.asarray(x, dtype=np.float32), -1.0, 1.0)
    pcm = np.where(x < 0, np.round(x * 32768.0), np.round(x * 32767.0)).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def srt_time(sec):
    ms = max(0, int(round(sec * 1000)))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def to_srt(segments):
    lines = []
    for i, (start, end, text) in enumerate(segments, 1):
        lines.append(f"{i}\n{srt_time(start)} --> {srt_time(end)}\n{text}\n")
    return "\n".join(lines)


def measure(x):
    rms = _frame_rms(x)
    rms = np.sort(rms)
    n = len(rms)
    noise = float(np.sqrt(np.mean(rms[: max(1, int(n * 0.12))] ** 2)) + 1e-12)
    speech = float(np.sqrt(np.mean(rms[max(0, n - max(1, int(n * 0.2))):] ** 2)) + 1e-12)
    return 20 * np.log10(noise), 20 * np.log10(speech)


_model_cache = {}


def load_model(name, device="auto"):
    key = (name, device)
    if key in _model_cache:
        return _model_cache[key]
    from faster_whisper import WhisperModel
    dev = device
    if dev == "auto":
        try:
            import ctranslate2
            dev = "cuda" if ctranslate2.get_cuda_device_count() > 0 else "cpu"
        except Exception:
            dev = "cpu"
    compute = "float16" if dev == "cuda" else "int8"
    print(f"[모델] {name} 불러오는 중… (처음이면 내려받습니다 · {dev}/{compute})", flush=True)
    model = WhisperModel(name, device=dev, compute_type=compute)
    _model_cache[key] = model
    return model


def transcribe_file(path, args):
    base = os.path.splitext(os.path.basename(path))[0]
    out_dir = args.out or os.path.dirname(os.path.abspath(path))
    os.makedirs(out_dir, exist_ok=True)
    t0 = time.time()
    print(f"\n▶ {os.path.basename(path)}")
    audio = decode(path)
    dur = len(audio) / SR
    print(f"  오디오 {dur:.1f}초 · 16 kHz 모노")

    work_audio = audio
    clean_path = None
    if not args.no_clean:
        b = measure(audio)
        cleaned = denoise(audio, strength=args.strength, hp=args.hp, lp=args.lp, hum=not args.no_hum, presence=not args.no_presence, compress=not args.no_compress)
        a = measure(cleaned)
        clean_path = os.path.join(out_dir, base + "_clean.wav")
        write_wav(clean_path, cleaned)
        print(f"  잡음 정리: 소음 {b[0]:.1f} → {a[0]:.1f} dB, 말소리 대비 소음 {b[1]-b[0]:+.1f} → {a[1]-a[0]:+.1f} dB  → {os.path.basename(clean_path)}")
        work_audio = cleaned

    if args.clean_only:
        print(f"  완료 ({time.time()-t0:.1f}초)")
        return True

    model = load_model(args.model, args.device)
    lang = None if args.lang in ("auto", "") else args.lang
    segments_iter, info = model.transcribe(
        work_audio, language=lang, beam_size=args.beam_size, vad_filter=not args.no_vad,
        condition_on_previous_text=False, task=args.task,
    )
    segs = []
    for s in segments_iter:
        text = " ".join(s.text.split())
        if text:
            segs.append((max(0.0, float(s.start)), min(dur, float(s.end)), text))

    txt_path = os.path.join(out_dir, base + ".txt")
    srt_path = os.path.join(out_dir, base + ".srt")
    with open(txt_path, "w", encoding="utf-8") as f:
        f.write("\n".join(t for _, _, t in segs) + ("\n" if segs else ""))
    with open(srt_path, "w", encoding="utf-8") as f:
        f.write(to_srt(segs))
    total_chars = sum(len(t) for _, _, t in segs)
    print(f"  받아쓰기: {len(segs)}구간 · {total_chars}자 · 언어 {info.language} (확률 {info.language_probability:.2f})")
    print(f"  저장: {os.path.basename(txt_path)}, {os.path.basename(srt_path)}")
    print(f"  완료 ({time.time()-t0:.1f}초)")
    return True


def build_parser():
    p = argparse.ArgumentParser(
        description="고요STT 로컬 스크립트 — 잡음 정리 + Whisper 받아쓰기 (토큰 0원, 서버 전송 없음)",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="예:\n  python local-transcribe.py 녹음.m4a --lang ko --model small\n  python local-transcribe.py *.wav --lang ko --out 결과폴더",
    )
    p.add_argument("files", nargs="*", help="오디오 파일 경로 (여러 개 가능)")
    p.add_argument("--lang", default="ko", help="언어 코드: ko, en, ja, zh, auto … (기본 ko)")
    p.add_argument("--model", default="small", help="Whisper 모델: tiny, base, small, medium, large-v3 (기본 small)")
    p.add_argument("--out", default=None, help="결과물을 저장할 폴더 (기본: 원본과 같은 폴더)")
    p.add_argument("--device", default="auto", choices=["auto", "cpu", "cuda"], help="연산 장치 (기본 auto)")
    p.add_argument("--task", default="transcribe", choices=["transcribe", "translate"], help="받아쓰기 또는 영어 번역")
    p.add_argument("--beam-size", type=int, default=5, help="빔 크기 (기본 5)")
    p.add_argument("--strength", type=float, default=55.0, help="잡음 억제 강도 0~100 (기본 55)")
    p.add_argument("--hp", type=float, default=90.0, help="저역 컷 주파수 Hz (기본 90)")
    p.add_argument("--lp", type=float, default=8000.0, help="고역 컷 주파수 Hz (기본 8000)")
    p.add_argument("--no-clean", action="store_true", help="잡음 정리 없이 원본으로 받아쓰기")
    p.add_argument("--clean-only", action="store_true", help="잡음 정리 WAV만 만들고 받아쓰기는 하지 않음")
    p.add_argument("--no-hum", action="store_true", help="60·120 Hz 웅웅거림 제거 끄기")
    p.add_argument("--no-presence", action="store_true", help="명료도 EQ 끄기")
    p.add_argument("--no-compress", action="store_true", help="다이내믹 압축 끄기")
    p.add_argument("--no-vad", action="store_true", help="무음 구간 건너뛰기(VAD) 끄기")
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    if not args.files:
        build_parser().print_help()
        return 0
    if args.lang in ("auto", "") and args.model in ("tiny", "base"):
        print("참고: 언어를 auto로 두면 작은 모델은 언어를 잘못 잡을 수 있습니다. --lang ko 처럼 지정하는 편이 정확합니다.")
    ok_all = True
    for path in args.files:
        if not os.path.isfile(path):
            print(f"파일이 없습니다: {path}")
            ok_all = False
            continue
        try:
            transcribe_file(path, args)
        except KeyboardInterrupt:
            print("\n중단했습니다.")
            return 130
        except Exception as e:
            print(f"실패({os.path.basename(path)}): {e}")
            ok_all = False
    return 0 if ok_all else 1


if __name__ == "__main__":
    sys.exit(main())
