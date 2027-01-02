"""packages/shared/src/iconPaths.ts 의 그림으로 앱용 아이콘 글꼴을 만든다.
쓰기: python tools/icons/build_font.py  (pip install fonttools)
결과: apps/mobile/assets/fonts/SotdamIcons.ttf · apps/mobile/src/ui/iconGlyphs.json"""
import json, pathlib, re
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

root = pathlib.Path(__file__).resolve().parents[2]
src = (root / "packages/shared/src/iconPaths.ts").read_text(encoding="utf-8")
paths = re.findall(r'^  (\w+): "([^"]+)",$', src, re.M)
UPM = 1200  # 24칸 × 50
glyphs, cmap, metrics, codes = {}, {}, {}, {}
empty = TTGlyphPen(None).glyph()
glyphs[".notdef"], metrics[".notdef"] = empty, (UPM, 0)
for i, (name, d) in enumerate(paths):
    pen = TTGlyphPen(None)
    parse_path(d, TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=True), (50, 0, 0, -50, 0, UPM)))
    g = pen.glyph()
    glyphs[name], cmap[0xE000 + i], codes[name] = g, name, 0xE000 + i
    metrics[name] = (UPM, 0)
fb = FontBuilder(UPM, isTTF=True)
fb.setupGlyphOrder([".notdef"] + [n for n, _ in paths])
fb.setupCharacterMap(cmap)
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({n: (w, glyphs[n].xMin if hasattr(glyphs[n], "xMin") and glyphs[n].numberOfContours else 0) for n, (w, _) in metrics.items()})
fb.setupHorizontalHeader(ascent=UPM, descent=0)
fb.setupNameTable({"familyName": "SotdamIcons", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=UPM, sTypoDescender=0, usWinAscent=UPM, usWinDescent=0)
fb.setupPost()
out = root / "apps/mobile/assets/fonts"
out.mkdir(parents=True, exist_ok=True)
fb.save(out / "SotdamIcons.ttf")
(root / "apps/mobile/src/ui/iconGlyphs.json").write_text(json.dumps(codes, indent=1) + "\n", encoding="utf-8", newline="\n")
print(len(paths), "icons")
