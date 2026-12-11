from PIL import Image, ImageDraw, ImageFont
import os

INK = (25, 23, 19)
PAPER = (250, 247, 240)
CARD = (255, 253, 248)
SOFT = (243, 238, 227)
RED = (200, 69, 47)
GREEN = (28, 107, 82)
MUTED = (125, 119, 107)
LINE = (222, 214, 199)
BODY = (74, 70, 62)

FONT = "/workspace/work/NotoSansKR-full.otf"
def f(size):
    return ImageFont.truetype(FONT, size)

# ---------- app icons ----------
def icon(size, radius_ratio=0.22):
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * radius_ratio), fill=INK)
    w = int(s * 0.052)
    def line(x1, y1, x2, y2, color, width):
        d.line([x1, y1, x2, y2], fill=color, width=width)
        r = width / 2
        for (x, y) in ((x1, y1), (x2, y2)):
            d.ellipse([x - r, y - r, x + r, y + r], fill=color)
    line(s * .25, s * .33, s * .75, s * .33, PAPER, w)
    line(s * .25, s * .46, s * .75, s * .46, PAPER, w)
    line(s * .25, s * .59, s * .55, s * .59, PAPER, w)
    line(s * .575, s * .59, s * .75, s * .59, RED, int(w * 1.4))
    line(s * .25, s * .74, s * .75, s * .74, (250, 247, 240, 95), w)
    return img.resize((size, size), Image.LANCZOS)

for size in (192, 512, 1024):
    icon(size).save(f"assets/icon-{size}.png")

# ---------- OG card ----------
W, H = 1200, 630
base = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(base)
for y in range(H):
    t = y / H
    d.line([(0, y), (W, y)], fill=(int(250 - 7 * t), int(247 - 9 * t), int(240 - 12 * t)))
wash = Image.new("RGBA", (W, H), (0, 0, 0, 0))
wd = ImageDraw.Draw(wash)
wd.ellipse([W * .58, -H * .75, W * 1.2, H * .5], fill=(200, 69, 47, 22))
base = Image.alpha_composite(base.convert("RGBA"), wash).convert("RGB")
d = ImageDraw.Draw(base)

# brand
d.rounded_rectangle([64, 54, 96, 86], radius=9, fill=INK)
d.line([74, 65, 86, 65], fill=PAPER, width=3)
d.line([74, 72, 86, 72], fill=PAPER, width=3)
d.line([74, 79, 81, 79], fill=RED, width=4)
d.text((110, 55), "Redline", font=f(31), fill=INK)
d.text((262, 66), "개정 대비", font=f(19), fill=MUTED)

d.text((64, 148), "법령 · 계약 · 논문 개정 검토", font=f(22), fill=RED)
d.text((62, 186), "두 문서,", font=f(72), fill=INK)
d.text((62, 268), "한 장의 대비표.", font=f(72), fill=INK)
d.text((64, 372), "현행과 개정안을 넣으면 바뀐 곳만 남습니다.", font=f(25), fill=BODY)
d.text((64, 408), "표 안의 금액·날짜·조문 번호까지 따로 뽑습니다.", font=f(25), fill=BODY)
d.text((64, 556), "업로드 없음 · 계정 없음 · kmisuk9999-stack.github.io/kKk", font=f(19), fill=MUTED)

# card
cx, cy, cw, ch = 636, 118, 500, 396
shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.rounded_rectangle([cx + 6, cy + 14, cx + cw + 6, cy + ch + 14], radius=20, fill=(25, 23, 19, 26))
base = Image.alpha_composite(base.convert("RGBA"), shadow).convert("RGB")
d = ImageDraw.Draw(base)
d.rounded_rectangle([cx, cy, cx + cw, cy + ch], radius=20, fill=CARD, outline=LINE, width=2)
d.rounded_rectangle([cx, cy, cx + cw, cy + 52], radius=20, fill=SOFT)
d.rectangle([cx + 1, cy + 34, cx + cw - 1, cy + 52], fill=SOFT)
d.text((cx + 24, cy + 14), "현 행", font=f(19), fill=MUTED)
d.text((cx + 272, cy + 14), "개 정 안", font=f(19), fill=MUTED)
mid = cx + cw // 2
d.line([mid, cy + 52, mid, cy + ch], fill=(234, 228, 216), width=1)

mono = f(16)
y = cy + 78
d.text((cx + 24, y), "제3조(지원) ①", font=mono, fill=INK)
d.text((cx + 24, y + 30), "월 ", font=mono, fill=INK)
bb = d.textbbox((cx + 24 + d.textlength("월 ", font=mono), y + 30), "50만원", font=mono)
d.text((bb[0], y + 30), "50만원", font=mono, fill=RED)
d.line([bb[0], (bb[1] + bb[3]) / 2, bb[2] - 1, (bb[1] + bb[3]) / 2], fill=RED, width=2)
d.text((bb[2] + 4, y + 30), "의", font=mono, fill=INK)
d.text((cx + 24, y + 60), "구직활동수당을", font=mono, fill=INK)
d.text((cx + 24, y + 90), "지원한다.", font=mono, fill=INK)

x2 = cx + 24 + (cw // 2)
d.text((x2, y), "제3조(지원) ①", font=mono, fill=INK)
d.text((x2, y + 30), "월 ", font=mono, fill=INK)
bb2 = d.textbbox((x2 + d.textlength("월 ", font=mono), y + 30), "70만원", font=mono)
d.text((bb2[0], y + 30), "70만원", font=mono, fill=GREEN)
d.line([bb2[0], bb2[3] + 3, bb2[2], bb2[3] + 3], fill=GREEN, width=2)
d.text((bb2[2] + 4, y + 30), "의", font=mono, fill=INK)
d.text((x2, y + 60), "구직활동수당을", font=mono, fill=INK)
d.text((x2, y + 90), "지원한다.", font=mono, fill=INK)

# table strip
sy = y + 132
d.rounded_rectangle([cx + 14, sy, cx + cw - 14, sy + 38], radius=9, fill=SOFT)
d.text((cx + 28, sy + 8), "표 1 · 3행 2열", font=f(16), fill=MUTED)
d.text((cx + cw - 118, sy + 8), "금액", font=f(16), fill=MUTED)
b3 = d.textbbox((cx + 24, sy + 56), "500,000원", font=mono)
d.text((cx + 24, sy + 56), "500,000원", font=mono, fill=RED)
d.line([b3[0], (b3[1] + b3[3]) / 2, b3[2], (b3[1] + b3[3]) / 2], fill=RED, width=2)
d.text((x2, sy + 56), "700,000원", font=mono, fill=GREEN)
b4 = d.textbbox((x2, sy + 56), "700,000원", font=mono)
d.line([b4[0], b4[3] + 3, b4[2], b4[3] + 3], fill=GREEN, width=2)

# counts
cy2 = sy + 108
for i, (num, label, col) in enumerate([("9", "수정", (43, 75, 125)), ("1", "신설", GREEN), ("2", "숫자", RED)]):
    x = cx + 26 + i * 122
    d.text((x, cy2), num, font=f(32), fill=col)
    d.text((x + 26, cy2 + 11), label, font=f(16), fill=MUTED)

base.save("assets/og.png")
print("og", os.path.getsize("assets/og.png"))
