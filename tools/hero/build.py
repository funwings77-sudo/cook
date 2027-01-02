"""홈 머리(DESIGN §29)의 그릇 그림과 제목 글꼴을 만든다.
사용: python tools/hero/build.py <NanumPenScript ttf> <NotoSerifKR SemiBold/Medium ttf>
 - 그릇: Simmer + Sauce, CC BY 3.0 사진에서 그릇만 오려 냄(출처 화면에 표기)
 - 글꼴: 둘 다 SIL OFL. 홈 머리의 한국어 문구에 쓰는 글자 + 라틴 · 키릴만 담는다.
   홈 머리 문구를 바꾸면 TEXT 를 고치고 다시 돌린다.
"""
import math, subprocess, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "apps/api/src/main/resources/static/seed/public/photos/e4cbe5d22c582f5b.webp"
WEB, APP = ROOT / "apps/web", ROOT / "apps/mobile"
TEXT = "맛있는 하루, 오늘 뭐 만들어 볼까요? 하던 요리, 이어서 해요 오늘의 추천"


def leaf(size, angle, c1, c2):
    """끝이 뾰족한 잎 한 장"""
    w, h = size * 4, size * 2
    m = Image.new("L", (w, h), 0)
    top = [(x, h / 2 - math.sin(math.pi * (x / w) ** 0.8) * h * 0.46) for x in range(0, w + 1, 4)]
    bot = [(x, h / 2 + math.sin(math.pi * (x / w) ** 0.8) * h * 0.40) for x in range(w, -1, -4)]
    ImageDraw.Draw(m).polygon(top + bot, fill=255)
    up = Image.linear_gradient("L").resize((w, h))
    body = Image.composite(Image.new("RGB", (w, h), c2), Image.new("RGB", (w, h), c1), up)
    d = ImageDraw.Draw(body)
    vein = tuple(min(255, v + 34) for v in c1)
    d.line([(0, h / 2), (w * 0.96, h / 2)], fill=vein, width=max(3, size // 14))
    for i in range(1, 6):
        x = w * i / 7
        for s in (-1, 1):
            d.line([(x, h / 2), (x + w * 0.11, h / 2 + s * h * 0.34)], fill=vein, width=max(2, size // 24))
    body = body.filter(ImageFilter.GaussianBlur(size / 40))
    body.putalpha(m)
    r = body.rotate(angle, expand=True, resample=Image.BICUBIC)
    return r.resize((r.width // 4, r.height // 4), Image.LANCZOS)


def bowl():
    im = Image.open(SRC).convert("RGB")
    cx, cy, rx, ry = 237, 186, 176, 175
    k = 3.0
    im = im.crop((cx - 180, cy - 180, cx + 180, cy + 180)) if cy >= 180 else im
    im = im.resize((1080, 1080), Image.LANCZOS).filter(ImageFilter.UnsharpMask(3, 60, 2))
    im = ImageEnhance.Color(im).enhance(1.10)
    im = ImageEnhance.Brightness(im).enhance(1.05)
    # 푸르스름한 테두리(채도 낮은 곳)만 크림빛 도자기 색으로
    g = im.convert("L")
    warm = Image.merge("RGB", (g.point(lambda v: min(255, int(v * 1.05 + 6))), g.point(lambda v: min(255, int(v * 1.01 + 2))), g.point(lambda v: int(v * 0.93))))
    ring = Image.new("L", im.size, 255)
    ImageDraw.Draw(ring).ellipse([78, 78, 1002, 1002], fill=0)
    ring = ring.filter(ImageFilter.GaussianBlur(16))
    grey = im.convert("HSV").split()[1].point(lambda v: 255 if v < 50 else max(0, 255 - (v - 50) * 8)).filter(ImageFilter.GaussianBlur(2))
    im = Image.composite(warm, im, ImageChops.multiply(ring, grey))
    m = Image.new("L", (2160, 2160), 0)
    ImageDraw.Draw(m).ellipse([1080 - rx * k * 2, 1080 - ry * k * 2, 1080 + rx * k * 2, 1080 + ry * k * 2], fill=255)
    m = m.resize((1080, 1080), Image.LANCZOS)
    im.putalpha(m)
    S = 1280
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    at = ((S - 1080) // 2, S - 1080 - 50)
    sh = Image.new("L", (S, S), 0)
    sh.paste(m, (at[0] - 14, at[1] + 34))
    sh = sh.filter(ImageFilter.GaussianBlur(30)).point(lambda v: int(v * 0.30))
    shade = Image.new("RGBA", (S, S), (92, 66, 40, 0))
    shade.putalpha(sh)
    out.alpha_composite(shade)
    out.alpha_composite(im, at)
    for size, ang, pos in ((118, 62, (470, 0)), (128, 140, (590, 10)), (58, -38, (900, 70)), (84, 24, (4, 760))):
        out.alpha_composite(leaf(size, ang, (78, 112, 52), (48, 82, 36)), pos)
    out = out.resize((720, 720), Image.LANCZOS)
    for p in (WEB / "public/home", APP / "assets/home"):
        p.mkdir(parents=True, exist_ok=True)
        out.save(p / "bowl.webp", quality=84, method=6)


def fonts(pen, serif):
    uni = "U+20-7E,U+A0-17F,U+2013-2026"
    for src, name, extra in ((serif, "HeroSerif", ",U+400-45F"), (pen, "HeroPen", "")):
        for out, fl in ((WEB / f"src/app/fonts/hero/{name}.woff2", ["--flavor=woff2"]), (APP / f"assets/fonts/{name}.ttf", [])):
            out.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run([sys.executable, "-m", "fontTools.subset", src, f"--unicodes={uni}{extra}", f"--text={TEXT}", f"--output-file={out}", "--layout-features=kern,liga", *fl], check=True)


bowl()
if len(sys.argv) > 2:
    fonts(sys.argv[1], sys.argv[2])
