"""세계 레시피 지도의 그림 자료 만들기.
입력: Natural Earth(퍼블릭 도메인) 나라 모양이 들어 있는 SVG path 글(가로 1000 · Natural Earth 도법). 출력: 나라 코드별 path + 핀 자리.
  python -I tools/map/build_world.py <원본 html> <web public 폴더> <shared src 폴더>"""
import json, math, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from places import COUNTRIES, EXTRA, REGIONS, parse

def project(la, lo):
    p, l = math.radians(la), math.radians(lo); q = p * p; r = q * q
    x = l * (0.8707 - 0.131979 * q + r * (-0.013791 + r * (0.003971 * q - 0.001529 * r)))
    y = p * (1.007226 + q * (0.015085 + r * (-0.044475 + 0.028874 * q - 0.005916 * r)))
    return 185.0395 * x + 500.0, -185.0395 * y + 268.2086

def area(r): return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) / 2
def inside(r, x, y):
    c = False
    for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c
def dist(r, x, y):
    best = 1e9
    for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
        dx, dy = x2 - x1, y2 - y1; d = dx * dx + dy * dy
        t = 0 if d == 0 else max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / d)); best = min(best, math.hypot(x - x1 - t * dx, y - y1 - t * dy))
    return best

def main(src, web, shared):
    s = open(src, encoding="utf-8").read()
    paths = re.findall(r'<path fill="(#?\w+)"[^>]*? d="([^"]+)"', s[:s.find("const P=")])
    anchors = [(c, *project(a, o)) for c, a, o in parse(COUNTRIES) + parse(EXTRA)]
    out, unsure = {}, []
    for _, d in paths[:2]:
        rings = [[tuple(map(float, p.split(","))) for p in re.sub("[ML]", " ", r).split()] for r in d.split("Z") if r.strip()]
        code = [None] * len(rings)
        for i, r in enumerate(rings):   # 1) 기준점이 들어 있는 모양(가장 작은 것이 그 나라)
            xs, ys = [p[0] for p in r], [p[1] for p in r]; bx = (min(xs), min(ys), max(xs), max(ys))
            hit = [c for c, x, y in anchors if bx[0] <= x <= bx[2] and bx[1] <= y <= bx[3] and inside(r, x, y)]
            if len(set(hit)) == 1: code[i] = hit[0]
            elif hit: code[i] = next((c for c in ("MA", "ES", "ZA", "IT", "AT") if c in hit), hit[0]); unsure.append(("여러 기준점", hit, round(area(r), 2)))
        for c, x, y in anchors:         # 기준점이 바다에 떨어진 작은 섬나라: 가장 가까운 빈 모양
            if c in code or c in out or any(c in u[1] for u in unsure): continue
            free = [i for i in range(len(rings)) if not code[i]]
            i = min(free, key=lambda i: dist(rings[i], x, y), default=None)
            if i is not None and dist(rings[i], x, y) < 2.5: code[i] = c
        # 2) 나머지 섬: 자료는 나라 차례로 이어져 있다 — 앞 나라와 뒤 나라가 갈리는 자리를 거리 합이 가장 작게 정한다
        fixed = [i for i in range(len(rings)) if code[i]]
        mid = [(sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)) for r in rings]
        home = {c: [rings[j] for j in fixed if code[j] == c] for c in set(code) if c}
        def cost(i, c): return min(dist(r, *mid[i]) for r in home[c])
        for a, b in zip([None] + fixed, fixed + [None]):
            lo, hi = (0 if a is None else a + 1), (len(rings) if b is None else b)
            A, B = code[a] if a is not None else None, code[b] if b is not None else None
            gap = range(lo, hi)
            if not gap: continue
            if A is None or B is None or A == B: cut = hi if A else lo
            else:
                ca, cb = [cost(i, A) for i in gap], [cost(i, B) for i in gap]
                cut = lo + min(range(len(ca) + 1), key=lambda m: sum(ca[:m]) + sum(cb[m:]))
            for i in gap: code[i] = A if i < cut else B
        for c, r in zip(code, rings):   # 눈으로 확인한 예외: 싱가포르 뒤의 인도네시아 섬들 · 태평양 작은 섬들(레시피 없는 곳은 XX)
            x, y = sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r)
            if c == "SG" and math.dist((x, y), project(1.35, 103.82)) > 1.2: c = "ID"
            if c in ("KZ", "ET") and not 500 < x < 900: c = "XX"
            out.setdefault(c, []).append(r)
    fmt = lambda v: f"{v:g}"
    path = {c: "".join("M" + "L".join(f"{fmt(x)},{fmt(y)}" for x, y in r) + "Z" for r in rs) for c, rs in sorted(out.items()) if c and c != "AQ"}
    json.dump(path, open(os.path.join(web, "world.json"), "w", encoding="utf-8"), separators=(",", ":"))
    pins = {c: [round(v, 2) for v in project(a, o)] for c, a, o in parse(COUNTRIES)}
    regs = {k: {n: [round(v, 2) for v in project(a, o)] for n, a, o in parse(t)} for k, t in REGIONS.items()}
    with open(os.path.join(shared, "worldPins.ts"), "w", encoding="utf-8", newline="\n") as f:
        f.write("/** 세계 레시피 지도의 핀 자리(가로 1000 · 세로 470 그림 좌표). tools/map/build_world.py 가 만든다 — 손으로 고치지 않는다 */\n")
        f.write("export const COUNTRY_PIN: Record<string, readonly [number, number]> = " + json.dumps(pins, separators=(",", ":")) + ";\n")
        f.write("/** 향토 지역 핀(레시피 region 값 그대로) */\nexport const REGION_PIN: Record<string, Record<string, readonly [number, number]>> = " + json.dumps(regs, ensure_ascii=False, separators=(",", ":")) + ";\n")
    missing = [c for c, _, _ in parse(COUNTRIES) if c not in out]
    print("나라", len(path), "모양 없음", missing); print("확인 필요", unsure)
    for c, rs in sorted(out.items(), key=lambda x: -len(x[1]))[:25]: print(c, len(rs), round(sum(map(area, rs))), end=" · ")
main(*sys.argv[1:4])
