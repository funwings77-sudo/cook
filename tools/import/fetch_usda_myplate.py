"""USDA MyPlate Kitchen 레시피 수집 — 원래 정부 사이트(myplate.gov, 2026-01 폐쇄)의 Internet Archive 보관본에서.

python -I tools/import/fetch_usda_myplate.py            # 이어 받기(받은 것은 건너뜀)
then: 번역(tools/import/extra/usda_myplate_ko.json) → python -I tools/import/add_extra_sources.py

- 미국 연방정부 저작물(17 U.S.C. §105)이라 퍼블릭 도메인. 다만 주 정부·대학·민간 파트너가 만든 레시피가 섞여 있어
  'Source:' 줄을 그대로 저장하고, 연방 출처인지는 add_extra_sources.py 가 판정한다.
- myplate.food(민간 미러)는 쓰지 않는다: 그 사이트 약관이 목록을 자기 DB로 복제하는 것을 계약 없이 허용하지 않는다.
- 사진은 받지 않는다(사진 권리는 레시피마다 다를 수 있음).
- 보관본에 부담을 주지 않게 1.5초에 1건. 결과: tools/import/extra/usda_myplate.json  {recipes:[...]}
"""
import gzip
import html as H
import json
import os
import re
import sys
import time
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "extra", "usda_myplate.json")
UA = {"User-Agent": "sotdam-import/1.0"}
CDX = "https://web.archive.org/cdx/search/cdx?url=myplate.gov/recipes/*&output=json&fl=original&collapse=urlkey&limit=20000&filter=statuscode:200"
SNAP = "https://web.archive.org/web/{ts}id_/https://www.myplate.gov/recipes/{slug}"
# 2026년 보관본은 폐쇄 안내 페이지라 폐쇄 전 시점부터 차례로 본다(그 시점에 가장 가까운 보관본이 열린다)
STAMPS = ("20251201", "20250601", "20241201", "2026")


def get(url: str, timeout: int = 90) -> str:
    err = ""
    for attempt in range(4):
        try:
            # curl 로 전체 시간을 못 박는다(urllib 의 timeout 은 읽기 한 번마다라서 느리게 흘러오는 응답에 몇 시간씩 멈춘다)
            import subprocess
            p = subprocess.run(["curl", "-sS", "-L", "--compressed", "--max-time", str(min(timeout, 60)), "-A", UA["User-Agent"],
                                "-w", "\n%{http_code}", url], capture_output=True, timeout=min(timeout, 60) + 15)
            b, _, code = p.stdout.rpartition(b"\n")
            if p.returncode != 0 or code.strip() != b"200":
                raise RuntimeError(f"HTTP {code.decode(errors='replace').strip()} curl {p.returncode} {p.stderr[:80]!r}")
            if b[:2] == b"\x1f\x8b":
                b = gzip.decompress(b)
            return b.decode("utf-8", "replace")
        except Exception as e:  # noqa
            err = str(e)
            if "404" in err:
                break
            time.sleep(5 + attempt * 10)
    raise RuntimeError(f"{url}: {err}")


def text(fragment: str) -> str:
    t = re.sub(r"<br\s*/?>", "\n", fragment or "")
    t = re.sub(r"<[^>]+>", " ", t)
    t = H.unescape(t).replace("\xa0", " ")
    return re.sub(r"[ \t\r\f\v]+", " ", re.sub(r"\s*\n\s*", "\n", t)).strip()


def field(page: str, name: str) -> str | None:
    m = re.search(r'field--name-field-' + name + r'\b.*?(?:<div|<span) class="field__item">(.*?)</(?:div|span)>\s*</(?:div|span)>', page, re.S)
    return m.group(1) if m else None


def slugs() -> list[str]:
    rows = json.loads(get(CDX, timeout=180))[1:]
    out = set()
    for (u,) in rows:
        if "/recipes/" not in u:
            continue
        s = re.sub(r"[?#].*", "", u).split("/recipes/", 1)[1].strip("/")
        if s and "/" not in s and re.fullmatch(r"[a-z0-9-]+", s):
            out.add(s)
    return sorted(out)


def parse(slug: str, page: str) -> dict | None:
    if "page-node-type-mp-recipe" not in page:
        return None
    title = text((re.search(r'field--name-title[^>]*>(.*?)</span>', page, re.S) or [None, ""])[1])
    desc = text((re.search(r'mp-recipe-full__description">(.*?)</div>', page, re.S) or [None, ""])[1])
    ings = []
    m = re.search(r'<ul class="field__items ingredients[^"]*">(.*?)</ul>', page, re.S)
    for li in re.findall(r'<li class="field__item">(.*?)</li>', m.group(1) if m else "", re.S):
        note = re.search(r'<span class="notes">(.*?)</span>', li, re.S)
        main = re.sub(r'<span class="notes">.*?</span>', "", li, flags=re.S)
        ings.append({"text": text(main), "note": text(note.group(1)).strip("()") if note else None})
    ins = field(page, "instructions") or ""
    steps = [text(x) for x in re.findall(r"<li>(.*?)</li>", ins, re.S)] or [x for x in text(ins).split("\n") if x]
    details = {}
    for lab, dat in re.findall(r'mp-recipe-full__detail--label[^"]*">(.*?)</.*?mp-recipe-full__detail--data[^"]*">(.*?)</', page, re.S):
        details[text(lab).rstrip(":")] = text(dat)
    serving = re.search(r"<strong>Serving Size:</strong>\s*([^<]+)", page)
    nutr = {}
    panel = page.split('class="panel panel-expanded"')[-1] if 'panel panel-expanded' in page else page
    for cls, val in re.findall(r'<tr class="np_row ([^"]+)">\s*<td>[^<]*</td>\s*<td>\s*([^<]*?)\s*</td>', panel, re.S):
        key = [c for c in cls.split() if c not in ("np_row", "bold", "odd", "even", "font-xl", "bold-underline") and not c.startswith("indent")]
        if key and val.strip():
            nutr.setdefault(key[-1], val.strip())
    groups = {text(a): text(b) for a, b in re.findall(r'mp-food-group__label">(.*?)</td>\s*<td class="mp-food-group__item">(.*?)</td>', page, re.S)}
    return {"slug": slug, "url": f"https://www.myplate.gov/recipes/{slug}", "title": title, "description": desc or None,
            "details": details, "servingSize": text(serving.group(1)) if serving else None,
            "ingredients": ings, "steps": steps, "notes": text(field(page, "notes") or "") or None,
            "source": text(field(page, "source") or "") or None, "nutrition": nutr, "foodGroups": groups}


def main() -> None:
    have = {}
    if os.path.isfile(OUT):
        have = {r["slug"]: r for r in json.load(open(OUT, encoding="utf-8"))["recipes"]}
    todo = [s for s in slugs() if s not in have]
    print("slugs to fetch", len(todo), "have", len(have), flush=True)
    bad = []

    def one(s: str):
        for ts in STAMPS:
            try:
                r = parse(s, get(SNAP.format(ts=ts, slug=s)))
            except RuntimeError as e:
                print("fail", s, ts, str(e)[:100], flush=True)
                r = None
            time.sleep(1.5)
            if r is not None:
                return s, r
        return s, None

    # 보관소에 무리가 없게 동시에 2건까지(각 요청 뒤 1.5초 쉼)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=2) as pool:
        for n, (s, r) in enumerate(pool.map(one, todo), 1):
            if r and r["title"] and r["ingredients"] and r["steps"]:
                have[s] = r
            else:
                bad.append(s)
            if n % 25 == 0 or n == len(todo):
                json.dump({"recipes": [have[k] for k in sorted(have)]}, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
                print(n, "/", len(todo), "kept", len(have), "bad", len(bad), flush=True)
    json.dump({"recipes": [have[k] for k in sorted(have)]}, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done", len(have), "bad", len(bad), bad[:30])


if __name__ == "__main__":
    main()
