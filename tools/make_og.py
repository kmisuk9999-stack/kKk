#!/usr/bin/env python3
"""Render the 1200x630 social cards that belong to each app.

One look for the whole studio: warm paper, a serif headline, a mono label.
Run after changing a headline:  python3 tools/make_og.py
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"
SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
SANS_B = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"
# The Korean faces are not installed in every build image; fall back to any face
# that carries Hangul so a re-render never fails on a font that is simply absent.
_KO_SANS_CANDIDATES = ["/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf",
                       os.path.join(os.path.dirname(ROOT), "NotoSansKR-sub.ttf"),
                       "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]
_KO_SERIF_CANDIDATES = ["/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf",
                        os.path.join(os.path.dirname(ROOT), "NotoSansKR-sub.ttf"),
                        "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"]
KO_SANS = next((p for p in _KO_SANS_CANDIDATES if os.path.exists(p)), _KO_SANS_CANDIDATES[0])
KO_SERIF = next((p for p in _KO_SERIF_CANDIDATES if os.path.exists(p)), _KO_SERIF_CANDIDATES[0])

PAPER = (247, 245, 240)
INK = (26, 26, 24)
DIM = (110, 108, 100)
LINE = (222, 219, 210)
ACCENT = (28, 92, 58)


def wrap(draw, text, font, width):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=font) <= width:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def card(path, label, headline, lede, pills, *, ko=False, serif_size=74,
         caption="NO UPLOAD  ·  NO ACCOUNT  ·  NO TRACKERS", accent=ACCENT):
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    head_font = ImageFont.truetype(KO_SERIF if ko else SERIF, serif_size)
    lede_font = ImageFont.truetype(KO_SANS if ko else SANS, 25)
    label_font = ImageFont.truetype(SANS_B, 15)
    pill_font = ImageFont.truetype(KO_SANS if ko else SANS, 17)
    cap_font = ImageFont.truetype(MONO, 13)

    # mark
    d.rounded_rectangle([72, 62, 108, 98], radius=10, fill=INK)
    d.line([(84, 88), (90, 72), (96, 88)], fill=PAPER, width=2)
    d.line([(86, 93), (94, 93)], fill=PAPER, width=2)
    d.text((120, 70), label.upper(), font=label_font, fill=DIM)

    # headline
    y = 156
    for line in wrap(d, headline, head_font, W - 144)[:3]:
        d.text((68, y), line, font=head_font, fill=INK)
        y += int(serif_size * 1.12)

    # lede
    y += 34
    for line in wrap(d, lede, lede_font, W - 200)[:3]:
        d.text((72, y), line, font=lede_font, fill=DIM)
        y += 36

    # pills
    x = 72
    py = H - 132
    for text in pills:
        w = int(d.textlength(text, font=pill_font)) + 40
        d.rounded_rectangle([x, py, x + w, py + 44], radius=22, outline=LINE, width=2)
        d.text((x + 20, py + 13), text, font=pill_font, fill=INK)
        x += w + 14

    d.text((W - 72 - int(d.textlength(caption, font=cap_font)), H - 72),
           caption, font=cap_font, fill=DIM)
    d.line([(72, H - 96), (W - 72, H - 96)], fill=LINE, width=1)

    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)
    print("wrote", path, os.path.getsize(path) // 1024, "KB")


def main():
    card(f"{ROOT}/assets/og.png", "Sieve",
         "SQL for the files on your desk.",
         "Open a CSV or JSON file and query it with real SQL — joins, aggregates, "
         "charts and clean exports. Nothing is uploaded.",
         ["Sieve — CSV + SQL", "Free · offline"])
    card(f"{ROOT}/blog/assets/og.png", "Offprint",
         "Notes on files that don't leave your desk.",
         "Practical guides to photo metadata, CSV and SQL, PDF pages and QR "
         "campaigns — for the files people actually have to send.",
         ["Offprint — 5 guides", "Free"])
    card(f"{ROOT}/ai-cost/assets/og.png", "TokenCalc",
         "Know your token bill before you build.",
         "Compare Claude, GPT, Gemini and DeepSeek API costs with prompt caching, "
         "then check the gross margin of the AI product you are pricing.",
         ["TokenCalc — LLM cost", "Free · 8 models"])
    card(f"{ROOT}/netto/assets/og.png", "Netto",
         "3.3% 떼고 나면 얼마가 남을까.",
         "프리랜서·부업 소득의 실수령액과 5월 종합소득세, 지역가입자 건강보험료를 "
         "한 화면에서 계산합니다. 입력값은 브라우저 밖으로 나가지 않습니다.",
         ["Netto — 실수령·세금", "무료 · 업로드 없음"],
         ko=True, serif_size=64,
         caption="NO UPLOAD  ·  NO ACCOUNT  ·  NO COOKIES")
    card(f"{ROOT}/rushes/assets/og.png", "Rushes",
         "영상에서 필요한 6초만 남깁니다.",
         "MP4·MOV·WebM 클립을 잘라 GIF·WebM·포스터 PNG로. 9:16 크롭까지, "
         "업로드 없이 브라우저 안에서만 처리합니다.",
         ["Rushes — 영상 → GIF", "무료 · 업로드 없음"],
         ko=True, serif_size=64,
         caption="NO UPLOAD  ·  NO ACCOUNT  ·  NO COOKIES")
    card(f"{ROOT}/store/img/og.png", "Halftone Studio",
         "Working documents for one-person teams.",
         "A SQL and CSV playbook, a silent short-form system and a creator "
         "revenue ledger — finished files, not courses.",
         ["3 playbooks", "PDF · XLSX · Notion"], accent=(120, 74, 24))

    card(f"{ROOT}/apps/panel/assets/og.png", "Panel",
         "Every blood test you have, on one sheet.",
         "Newest value first, the test before beside it, the change between them, "
         "and the range your own lab printed. Plus the five questions the visit is for.",
         ["Panel — lab results", "Free · no upload"], accent=(31, 107, 94))
    card(f"{ROOT}/apps/docket/assets/og.png", "Docket",
         "The year, written down before the review asks.",
         "File each entry while it is still checkable. The desk grades whether a claim survives a follow-up, "
         "drafts the eight review answers, and prints three claims, one number and what to ask back.",
         ["Docket — the year, filed", "Free · nothing leaves the tab"], accent=(44, 58, 102))
    card(f"{ROOT}/apps/unsent/assets/og.png", "Unsent",
         "Say the hard thing without starting the fight.",
         "Write what you actually want to say. Unsent marks the lines that will land "
         "as an accusation, rebuilds the message, and predicts the three replies.",
         ["Unsent — before you send", "Free · nothing leaves the tab"], accent=(150, 74, 52))


if __name__ == "__main__":
    main()
