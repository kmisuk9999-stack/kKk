#!/usr/bin/env python3
"""Draw Cull's icons and social card with PIL, matching the app's palette.

    python3 tools/make_cull_assets.py

Writes apps/cull/assets/{icon-192,icon-512,apple-touch,icon-1024,og}.png.
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "apps", "cull", "assets")

BG = (20, 19, 15)
CARD = (29, 27, 22)
LINE = (58, 55, 46)
AMBER = (231, 180, 95)
INK = (244, 238, 227)
DIM = (139, 132, 120)

SERIF = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.otf"
SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"
MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"


def icon(size):
    img = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=BG)
    bw, bh = int(size * 0.38), int(size * 0.46)
    d.rounded_rectangle(
        [int(size * 0.38), int(size * 0.22), int(size * 0.38) + bw, int(size * 0.22) + bh],
        radius=int(size * 0.055), fill=(58, 48, 28),
    )
    fw, fh = int(size * 0.38), int(size * 0.46)
    x0, y0 = int(size * 0.27), int(size * 0.31)
    d.rounded_rectangle([x0, y0, x0 + fw, y0 + fh], radius=int(size * 0.055), fill=CARD,
                        outline=LINE, width=max(2, size // 90))
    lw = max(3, int(size * 0.05))
    d.line([(x0 + fw * 0.24, y0 + fh * 0.52), (x0 + fw * 0.45, y0 + fh * 0.71)], fill=AMBER, width=lw)
    d.line([(x0 + fw * 0.45, y0 + fh * 0.71), (x0 + fw * 0.80, y0 + fh * 0.28)], fill=AMBER, width=lw)
    return img


def wrap(draw, text, font, width):
    words = text.split(" ")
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


def og():
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.ellipse([-380, -520, 520, 200], fill=(26, 23, 17))
    d.ellipse([-260, -400, 380, 90], fill=(31, 27, 20))

    title = ImageFont.truetype(SERIF, 76)
    mono = ImageFont.truetype(MONO, 19)
    mono_ko = ImageFont.truetype(SANS, 21)
    body = ImageFont.truetype(SANS, 25)
    stat_v = ImageFont.truetype(SERIF, 42)
    stat_l = ImageFont.truetype(SANS, 18)

    d.text((84, 84), "SCREENSHOTS  /  ON-DEVICE", font=mono, fill=AMBER)
    y = 130
    for line in ["3,000\uc7a5\uc744,", "200\ubc88\uc758 \uacb0\uc815\uc73c\ub85c."]:
        d.text((80, y), line, font=title, fill=INK)
        y += 96

    ty = y + 16
    for line in wrap(d, "\uac19\uc740 \ud654\uba74\uacfc \uc5f0\uc18d \uce90\ucc98\ub97c \uba3c\uc800 \ubb36\uc5b4, \ud55c \uc7a5\uc529 \ubcf4\uc9c0 \uc54a\uc544\ub3c4 \ub429\ub2c8\ub2e4.", body, 620):
        d.text((84, ty), line, font=body, fill=(198, 191, 176))
        ty += 38
    d.text((84, ty + 10), "\uc5c5\ub85c\ub4dc \uc5c6\uc74c  \u00b7  \uacc4\uc815 \uc5c6\uc74c  \u00b7  \ube0c\ub77c\uc6b0\uc800 \uc548\uc5d0\uc11c\ub9cc", font=mono_ko, fill=DIM)

    stats = [("430\uc7a5", "\ud3c9\uade0 \uc800\uc7a5\ub41c \uc2a4\ud06c\ub9b0\uc0f7"), ("5\uc7a5", "\ud558\ub8e8 \uce90\ucc98"), ("0\uc6d0", "\ubb34\ub8cc")]
    sx = 84
    for value, label in stats:
        d.text((sx, 448), value, font=stat_v, fill=AMBER)
        d.text((sx, 500), label, font=stat_l, fill=DIM)
        sx += 210

    cw, ch = 232, 296
    bx, by = 900, 122
    d.rounded_rectangle([bx + 44, by + 22, bx + 44 + cw, by + 22 + ch], radius=26, fill=(50, 42, 25))
    d.rounded_rectangle([bx, by, bx + cw, by + ch], radius=26, fill=(28, 26, 20), outline=(70, 66, 54), width=3)
    d.line([(bx + 64, by + 170), (bx + 102, by + 208)], fill=AMBER, width=10)
    d.line([(bx + 102, by + 208), (bx + 170, by + 118)], fill=AMBER, width=10)
    d.text((bx + 16, by + ch + 20), "cull", font=mono, fill=DIM)

    d.line([(84, 566), (1116, 566)], fill=(46, 43, 35), width=2)
    d.text((84, 584), "kmisuk9999-stack.github.io/kKk/apps/cull/", font=mono, fill=(120, 114, 102))
    d.text((1116, 584), "\ubb34\ub8cc", font=mono_ko, fill=DIM, anchor="ra")
    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    for size in (192, 512):
        icon(size).save(os.path.join(OUT, f"icon-{size}.png"))
    icon(180).save(os.path.join(OUT, "apple-touch.png"))
    icon(1024).save(os.path.join(OUT, "icon-1024.png"))
    og().save(os.path.join(OUT, "og.png"))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
