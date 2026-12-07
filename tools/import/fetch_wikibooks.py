"""Wikibooks Cookbook 레시피 수집·선별 (CC BY-SA 4.0 — 번역·가공한 결과도 CC BY-SA 4.0으로 공개해야 한다).

python -I tools/import/fetch_wikibooks.py [--limit=1300]
python -I tools/import/fetch_wikibooks.py --more     # 이미 고른 것은 그대로 두고, 기준에 맞는 나머지 전부를 뒤에 덧붙인다(분류 상한 없음)
then: 번역(tools/import/extra/wikibooks_ko.json) → python -I tools/import/add_extra_sources.py

- 원본: Hugging Face gossminn/wikibooks-cookbook (2024-07-31 덤프, CC BY-SA 4.0). 그 안의 recipes_parsed.json 은 분수(½ 등)가
  깨져 있어 목록·선별에만 쓰고, 고른 레시피는 같은 데이터셋의 원본 HTML을 받아 다시 읽는다.
- 선별: 재료 3줄·과정 2줄 이상, 술 만들기·술 음료 제외, 이미 있는 영어 원문 제목(based.cooking 등)과 같은 것 제외,
  분류마다 상한을 두어 고르게, 정보(인분·시간·난이도·분량 숫자)가 많은 것 먼저.
- 사진은 받지 않는다(파일마다 라이선스가 다름).
- 결과: tools/import/extra/wikibooks.json  {recipes:[...]}  · 받은 HTML 캐시: tools/import/extra/wikibooks_raw/ (git 에 넣지 않음)
"""
import html as H
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "extra", "wikibooks_raw")
OUT = os.path.join(HERE, "extra", "wikibooks.json")
PUBLIC = os.path.join(HERE, "..", "..", "apps", "api", "src", "main", "resources", "import", "public-recipes.json")
HF = "https://huggingface.co/datasets/gossminn/wikibooks-cookbook/resolve/main/"
UA = {"User-Agent": "sotdam-import/1.0"}
ING = re.compile(r"(?i)^ingredients?:?$")
PROC = re.compile(r"(?i)^(procedures?|method|directions|preparation|instructions|steps|visual procedure)$")
NOTE = re.compile(r"(?i)notes|tips|variations|serving|warnings")
ALCOHOL = re.compile(r"(?i)\b(wine|beer|ale|mead|cider|liqueur|liquor|vodka|rum|whisk(e)?y|brandy|gin|cocktail|punch|sangria|schnapps|"
                     r"tequila|sake|soju|makgeolli|grog|eggnog|mulled|toddy|martini|margarita|mojito|kvass|moonshine|distill)")
ALCOHOL_OK = re.compile(r"(?i)\b(batter|braised|sauce|glaze|marinade|vinegar|risotto|chicken|beef|pork|fish|shrimp|tilapia|mussels|stew|bread|cake|butter|apples|pears|porridge|cheese|ginger)\b")
CAT_CAP = 70


def get(url: str) -> bytes:
    err = ""
    for attempt in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()
        except Exception as e:  # noqa
            err = str(e)
            time.sleep(3 + attempt * 5)
    raise RuntimeError(f"{url}: {err}")


def cached(name: str, url: str) -> str:
    path = os.path.join(RAW, name.replace("/", "_"))
    if not os.path.isfile(path):
        b = get(url)
        open(path, "wb").write(b)
        time.sleep(0.2)
    return open(path, encoding="utf-8", errors="replace").read()


def text(fragment: str) -> str:
    t = re.sub(r"<sup[^>]*class=\"reference\".*?</sup>", "", fragment or "", flags=re.S)
    t = re.sub(r"<style.*?</style>", "", t, flags=re.S)
    t = re.sub(r"<[^>]+>", "", t)
    return re.sub(r"\s+", " ", H.unescape(t).replace("\xa0", " ")).strip()


def sections(page: str) -> tuple[dict, dict]:
    m = re.search(r'<div class="mw-content-ltr mw-parser-output"[^>]*>(.*?)<div class="printfooter"', page, re.S)
    body = m.group(1) if m else page
    body = re.sub(r'<table class="infobox".*?</table>', "", body, flags=re.S)
    nutr = {}
    nm = re.search(r'<table class="mw-collapsible[^"]*"[^>]*>(.*?NUTRITION FACTS.*?)</table>', body, re.S)
    if nm:
        for a, b in re.findall(r"<tr>\s*<td>(.*?)</td>\s*<td>(.*?)</td></tr>", nm.group(1), re.S):
            if text(a) and text(b):
                nutr[text(a).rstrip(":")] = text(b)
    body = re.sub(r'<table class="mw-collapsible.*?</table>', "", body, flags=re.S)
    out, cur = defaultdict(list), "-"
    for tag, inner in re.findall(r"<(h[2-4]|li|p|dd)\b[^>]*>(.*?)</\1>", body, re.S):
        if tag.startswith("h"):
            cur = text(re.sub(r'<span class="mw-editsection.*?</span>\s*</span>', "", inner, flags=re.S)) or cur
            continue
        if tag == "li" and re.search(r"<(ul|ol)\b", inner):
            inner = re.split(r"<(?:ul|ol)\b", inner, 1)[0]  # 중첩 목록은 바깥 줄만(안쪽은 따로 잡힌다)
        t = text(inner)
        if t:
            out[cur].append(t)
    return dict(out), nutr


def infobox(page: str) -> dict:
    m = re.search(r'<table class="infobox".*?</table>', page, re.S)
    box = {}
    for a, b in re.findall(r'<th scope="row"[^>]*>(.*?)</th><td class="infobox-data">(.*?)</td>', m.group(0) if m else "", re.S):
        box[text(a).lower()] = text(b)
    diff = re.search(r"Difficulty.*?(\d)_?(?:\d)?\.svg|alt=\"(\d)\"", m.group(0) if m else "", re.S)
    if diff:
        box["difficulty"] = int(diff.group(1) or diff.group(2))
    return box


def existing_english_titles() -> set[str]:
    try:
        doc = json.load(open(PUBLIC, encoding="utf-8"))
    except OSError:
        return set()
    return {norm((r.get("original") or {}).get("title") or "") for r in doc["recipes"] if r.get("original")}


def norm(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (t or "").lower())


def score(r: dict) -> float:
    lines = r["text_lines"]
    ing = [l["text"] for l in lines if l["section"] and ING.match(l["section"].strip())]
    proc = [l["text"] for l in lines if l["section"] and PROC.match(l["section"].strip())]
    box = r.get("infobox") or {}
    s = sum(bool(re.search(r"\d", x)) for x in ing) / max(1, len(ing)) * 3
    s += bool(box.get("servings")) + bool(box.get("time")) + bool(box.get("difficulty"))
    s += 1 if 3 <= len(proc) <= 15 else 0
    s += 1 if 4 <= len(ing) <= 18 else 0
    return s


def select(index: list, limit: int) -> list:
    have = existing_english_titles()
    cand = []
    for x in index:
        r = x["recipe_data"]
        lines = r["text_lines"]
        ing = [l for l in lines if l["section"] and ING.match(l["section"].strip()) and l["line_type"] in ("ul", "ol")]
        proc = [l for l in lines if l["section"] and PROC.match(l["section"].strip()) and l["line_type"] in ("ul", "ol", "p")]
        title = r["title"]
        cat = ((r.get("infobox") or {}).get("category") or "")
        if len(ing) < 3 or len(proc) < 2 or len(title) > 80:
            continue
        if ALCOHOL.search(title + " " + cat) and not ALCOHOL_OK.search(title):
            continue
        if "Beverage" in cat and ALCOHOL.search(" ".join(l["text"] for l in ing)):
            continue
        if norm(title) in have:
            continue
        cand.append((score(r), x))
    cand.sort(key=lambda t: (-t[0], t[1]["recipe_data"]["title"]))
    per, picked = Counter(), []
    for s, x in cand:
        cat = (x["recipe_data"].get("infobox") or {}).get("category") or "-"
        if per[cat] >= CAT_CAP:
            continue
        per[cat] += 1
        picked.append(x)
        if len(picked) >= limit:
            break
    print("candidates", len(cand), "picked", len(picked), "categories", len(per))
    return picked


def main() -> None:
    limit = int(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--limit=")), "1300"))
    os.makedirs(RAW, exist_ok=True)
    index = json.loads(cached("recipes_parsed.json", HF + "recipes_parsed.json"))
    more = "--more" in sys.argv[1:]
    prev = json.load(open(OUT, encoding="utf-8"))["recipes"] if more and os.path.isfile(OUT) else []
    if more:
        global CAT_CAP
        CAT_CAP = 10 ** 9
        have = {r["id"] for r in prev}
        picked = [x for x in select(index, 10 ** 9) if "WB-" + norm(x["recipe_data"]["title"])[:60] not in have]
        print("more", len(picked), "kept", len(prev), flush=True)
    else:
        picked = select(index, limit)
    out, bad = [], []
    for n, x in enumerate(picked, 1):
        r = x["recipe_data"]
        try:
            page = cached(x["filename"], HF + urllib.parse.quote(x["filename"]))
        except RuntimeError as e:
            bad.append((r["title"], str(e)[:80]))
            continue
        secs, nutr = sections(page)
        box = infobox(page)
        ing = [l for k, v in secs.items() if ING.match(k) for l in v]
        proc = [l for k, v in secs.items() if PROC.match(k) for l in v]
        notes = [l for k, v in secs.items() if NOTE.search(k) and not ING.match(k) and not PROC.match(k) for l in v]
        equip = [l for k, v in secs.items() if re.search(r"(?i)equipment", k) for l in v]
        intro = secs.get("-", [])[:3]
        edited = re.search(r"This page was last edited on ([^,]+, at [0-9:]+)", page)
        if len(ing) < 3 or len(proc) < 2:
            bad.append((r["title"], "html sections"))
            continue
        out.append({"id": "WB-" + norm(r["title"])[:60], "title": r["title"], "url": r["url"],
                    "history": r["url"].replace("/wiki/", "/w/index.php?title=") + "&action=history",
                    "lastEdited": edited.group(1) if edited else None, "category": (box.get("category") or "").strip() or None,
                    "servings": box.get("servings"), "time": box.get("time"), "difficulty": box.get("difficulty") or (r.get("infobox") or {}).get("difficulty"),
                    "intro": [t for t in intro if not t.startswith("Cookbook |")][:2], "equipment": equip[:12],
                    "ingredients": ing[:40], "steps": proc[:30], "notes": notes[:10], "nutrition": nutr})
        if n % 100 == 0:
            print(n, "/", len(picked), flush=True)
    ids = Counter(r["id"] for r in out)
    out = [r for r in out if ids[r["id"]] == 1]
    if more:
        seen = {r["id"] for r in prev}
        out = prev + [r for r in out if r["id"] not in seen]
    json.dump({"source": "https://huggingface.co/datasets/gossminn/wikibooks-cookbook (2024-07-31, CC BY-SA 4.0)", "recipes": out},
              open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done", len(out), "bad", len(bad), bad[:10])


if __name__ == "__main__":
    main()
