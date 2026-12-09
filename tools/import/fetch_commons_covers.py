"""사진 없는 공개 레시피에 위키백과 문서의 자유 라이선스 대표 사진(Wikimedia Commons)을 '참고 사진'으로 붙인다.

python -I tools/import/fetch_commons_covers.py            # 이어 하기(찾아 둔 결과는 캐시에서)
then: python -I tools/import/add_extra_sources.py         (cover 가 없는 레시피에 cover · coverCredit 를 넣는다)

- 레시피 자체의 사진이 아니라 '같은 요리'의 사진이다 → 화면에 '참고 사진'과 저작자·라이선스·원본 주소를 함께 보여 준다.
- 찾는 순서: ① 위키백과 문서 제목이 요리 이름과 같을 때(ko 이름 · 괄호 뺀 이름 · 원래 이름 en/ja) 그 문서의 대표 사진
  ② (넓게) 위키백과 검색 첫 결과 — 결과 제목이 요리 이름과 겹칠 때만
- 위키백과의 pilicense=free(자유 라이선스 사진만)로 받고, Commons 에서 라이선스를 다시 확인해
  CC0 · 퍼블릭 도메인 · CC BY · CC BY-SA 만 쓴다(GFDL 만 있는 것, 그 밖의 것은 버린다).
- 사진은 가로 640px 썸네일을 받아 webp(가로 480 이하)로 apps/api/.../static/seed/public/commons/ 에 사본으로 둔다.
- 위키미디어에 부담이 없게 요청 사이 2초 이상 쉬고, 429 면 기다렸다 다시. 결과: tools/import/extra/commons_covers.json
  캐시: tools/import/extra/commons_cache.json (조회 결과) · 원본 썸네일: tools/import/extra/commons_raw/ (git 제외)
"""
from __future__ import annotations

import hashlib
import html as H
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
PUBLIC = os.path.join(REPO, "apps", "api", "src", "main", "resources", "import", "public-recipes.json")
EXTRA = os.path.join(HERE, "extra")
CACHE = os.path.join(EXTRA, "commons_cache.json")
OUT = os.path.join(EXTRA, "commons_covers.json")
RAW = os.path.join(EXTRA, "commons_raw")
IMG = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public", "commons")
UA = {"User-Agent": "sotdam-import/1.0 (recipe app; reference photos with attribution)"}
GAP = 2.2
OK_LICENSE = re.compile(r"(?i)^(cc0|cc[- ]?zero|public domain|pd\b|pd-|cc[- ]by(-sa)?[- ]?\d(\.\d)?)")
GENERIC = {"recipe", "recipes", "sauce", "salad", "soup", "cake", "bread", "food", "dish", "cuisine", "style", "the", "and", "with",
           "요리", "음식", "볶음", "구이", "조림", "무침", "국", "탕", "찌개", "샐러드", "소스", "빵", "케이크", "料理"}

_last = [0.0]


def get_json(url: str) -> dict:
    for attempt in range(8):
        wait = GAP - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                ra = e.headers.get("Retry-After")
                time.sleep(int(ra) if ra and ra.isdigit() else 30 + attempt * 30)
                continue
            raise
        except Exception:  # noqa
            time.sleep(10 + attempt * 10)
    raise RuntimeError("too many retries: " + url[:120])


def api(lang: str, **params) -> dict:
    host = "commons.wikimedia.org" if lang == "commons" else f"{lang}.wikipedia.org"
    q = urllib.parse.urlencode(dict(params, action="query", format="json", formatversion=2))
    return get_json(f"https://{host}/w/api.php?{q}")


def strip(t: str) -> str:
    t = re.sub(r"[（(][^）)]*[）)]", "", t or "")
    t = re.sub(r"[「」『』\"“”]", "", t)
    return re.sub(r"\s+", " ", t).strip()


def norm(t: str) -> str:
    return re.sub(r"[\s·,./_\-()（）&'\"!?~:;「」]+", "", (t or "").lower())


def tokens(t: str) -> set[str]:
    return {w for w in re.findall(r"[a-zà-ÿ]{3,}|[가-힣]{2,}|[぀-ヿ一-鿿]{2,}", (t or "").lower()) if w not in GENERIC}


def related(query: str, found: str) -> bool:
    """검색 결과 제목이 요리 이름과 겹치는지(넓게 찾기에서 엉뚱한 문서를 거른다)"""
    q, f = norm(strip(query)), norm(strip(found))
    if not q or not f:
        return False
    if q in f or f in q:
        return True
    qt, ft = tokens(strip(query)), tokens(strip(found))
    return bool(ft) and len(qt & ft) / len(ft) >= 0.5


ROMAN = re.compile(r"\s+(i{1,3}|iv|v|vi{1,3})$", re.I)


def close(query: str, page: str) -> bool:
    """문서 이름이 요리 이름을 거의 그대로 담을 때만 — '참치찌개'에 '찌개', '곤드레나물밥'에 '밥' 같은 상위 개념 사진은 쓰지 않는다"""
    q0, f0 = ROMAN.sub("", strip(query)), ROMAN.sub("", strip(page))
    q, f = norm(q0), norm(f0)
    if not q or not f:
        return False
    if q == f:
        return True
    if q in f:
        return len(q) / len(f) >= 0.8
    if f in q:
        return len(f) / len(q) >= 0.75
    qt, ft = tokens(q0), tokens(f0)
    inter = len(qt & ft)
    return bool(qt) and bool(ft) and inter / len(qt) >= 0.75 and inter / len(ft) >= 0.6


# 비슷한 요리로 쓰기엔 너무 넓은 문서(재료·음식 종류 이름) — 이런 문서의 사진은 다른 요리처럼 보인다
TOO_BROAD = {norm(x) for x in (
    "떡 밥 국 찌개 죽 나물 김치 장아찌 전 볶음 조림 구이 찜 탕 면 국수 빵 케이크 쿠키 파스타 소스 수프 샐러드 반찬 한식 요리 음식 쌀 콩 두부 "
    "餅 豆 飯 ご飯 汁 鍋 寿司 漬物 麺 菓子 和菓子 パン 料理 郷土料理 米 味噌 豆腐 野菜 "
    "pasta pudding soup sauce bread cake rice noodle noodles salad stew pie cookie biscuit curry tea coffee sandwich pizza porridge "
    "dumpling dumplings omelette casserole pancake dessert snack meat fish chicken beef pork egg cheese vegetable fruit "
    "tomato potato beans bean cuisine food dish drink cocktail smoothie juice sausage burger hamburger steak muffin pastry candy jam").split()}
DISH_CAT = {
    "ko": re.compile(r"요리|음식|떡|과자|빵|김치|반찬|소스|디저트|후식|국수|죽|수프|샐러드|케이크|찌개|전골|탕|만두|간식|음료"),
    "ja": re.compile(r"料理|菓子|麺|寿司|鍋|汁物|漬物|郷土食|餅|丼|粥|スープ|デザート|惣菜|飲料"),
    "en": re.compile(r"(?i)cuisine|dishes|soups|sauces|desserts|breads|cakes|cookies|biscuits|pastries|condiments|beverages|\bdrinks|salads|"
                     r"snacks|stews|noodles|pasta|confectioner|porridge|dumplings|\bpies\b|sandwiches|puddings|curries|street food|baked goods"),
}


INGREDIENT_CAT = re.compile(r"(?i)vegetables|legumes|crops|plants|fruits|nuts|edible|cultivars|species|genus|flora|채소|식물|과일|작물|野菜|植物|果物|作物")


def similar_ok(lang: str, name: str, hit: dict, cache: dict) -> bool:
    """요리 이름과 겹치는 '요리' 문서(재료·넓은 종류 이름이 아닌)일 때만 비슷한 요리로 쓴다"""
    page = hit["page"]
    p = norm(strip(page))
    if len(p) < 2 or p in TOO_BROAD or BAD_FILE.search(hit["image"]):
        return False
    # 문서 이름이 요리 이름의 '끝'과 같을 때만(열무비빔밥 → 비빔밥, Chicken Fajita → Fajita) — 콩나물잡채 → 콩나물 같은 재료 문서는 뺀다
    if re.search(r"(?i)cuisine|料理$|요리$", page):
        return False
    q = re.sub(r"\d+$", "", norm(ROMAN.sub("", strip(name))))
    p = norm(ROMAN.sub("", strip(page)))
    q, p = re.sub(r"(?<=[a-z])e?s$", "", q), re.sub(r"(?<=[a-z])e?s$", "", p)
    if not q.endswith(p) or q == p:
        return False
    cats = cache.get(f"c:{lang}:{page}") or []
    if any(INGREDIENT_CAT.search(c) for c in cats):  # 재료(채소·콩·작물) 문서
        return False
    return any(DISH_CAT.get(lang, FOOD_CAT[lang]).search(c) for c in cats)


def commons_category(query: str, cache: dict):
    """위키미디어 공용에서 요리 이름과 거의 같은 분류(Category:…)를 찾아 그 안의 첫 사진"""
    key = f"k:{query}"
    if key not in cache:
        hit = None
        j = api("commons", list="search", srsearch=query, srnamespace=14, srlimit=5)
        for r in j.get("query", {}).get("search", []):
            cat = r["title"]
            if not close(query, cat.split(":", 1)[-1]):
                continue
            m = api("commons", list="categorymembers", cmtitle=cat, cmtype="file", cmlimit=30)
            files = [x["title"].split(":", 1)[-1] for x in m.get("query", {}).get("categorymembers", [])]
            files = [f for f in files if re.search(r"(?i)\.(jpe?g|png|webp)$", f) and not BAD_FILE.search(f)]
            files.sort(key=lambda f: 0 if re.search(r"(?i)\.jpe?g$", f) else 1)
            if files:
                hit = {"page": cat, "image": files[0]}
            break
        cache[key] = hit
        save_cache(cache)
    return cache[key]


def exact(lang: str, titles: list[str], cache: dict) -> dict:
    todo = sorted({t for t in titles if t and f"x:{lang}:{t}" not in cache})
    for i in range(0, len(todo), 50):
        chunk = todo[i:i + 50]
        j = api(lang, redirects=1, prop="pageimages", piprop="name", pilicense="free", titles="|".join(chunk))
        q = j.get("query", {})
        nm = {x["from"]: x["to"] for x in q.get("normalized", [])}
        rd = {x["from"]: x["to"] for x in q.get("redirects", [])}
        pages = {p["title"]: p for p in q.get("pages", [])}
        for t in chunk:
            k = nm.get(t, t)
            k = rd.get(k, k)
            p = pages.get(k) or {}
            cache[f"x:{lang}:{t}"] = {"page": k, "image": p.get("pageimage")} if p.get("pageimage") and not p.get("missing") else None
        save_cache(cache)
    return {t: cache.get(f"x:{lang}:{t}") for t in titles if t}


def search(lang: str, query: str, cache: dict):
    key = f"s:{lang}:{query}"
    if key not in cache:
        j = api(lang, generator="search", gsrsearch=query, gsrlimit=3, gsrnamespace=0, prop="pageimages", piprop="name", pilicense="free")
        pages = sorted(j.get("query", {}).get("pages", []), key=lambda p: p.get("index", 99))
        hit = None
        for p in pages:
            if p.get("pageimage") and related(query, p["title"]):
                hit = {"page": p["title"], "image": p["pageimage"]}
                break
        cache[key] = hit
        save_cache(cache)
    return cache[key]


FOOD_CAT = {
    "ko": re.compile(r"요리|음식|떡|과자|빵|김치|반찬|소스|음료|식품|디저트|후식|국수|면 요리|죽|수프|샐러드|케이크|조미료|향신료|양념|채소|과일|해산물|발효|젓갈|장아찌|찌개|전골|탕|부침|만두|간식|쌀|술안주"),
    "ja": re.compile(r"料理|食品|菓子|食べ物|飲料|調味料|麺|寿司|鍋|汁物|漬物|郷土食|餅|パン|野菜|果物|魚介|丼|粥|ソース|スープ|デザート|食材|惣菜"),
    "en": re.compile(r"(?i)cuisine|dishes|\bfoods?\b|soups|sauces|desserts|breads|cakes|cookies|biscuits|pastries|condiments|beverages|\bdrinks|salads|snacks|stews|noodles|pasta|confectioner|spice|vegetable|fruit|seafood|\bmeat|cheese|appetizers|porridge|dumplings|\bpies\b|sandwiches|culinary|herbs|\bcooking|fried|baked goods|puddings|curries|rice dishes|street food"),
}
# 나라별 출처 문서에서 들여온 레시피(중국어·튀르키예어·러시아어 … 원문) — 그 말 위키백과에서도 찾는다(2026-12-09)
FOOD_CAT.update({
    "zh": re.compile(r"菜|料理|食品|小吃|點心|点心|麵|面食|湯|汤|粥|甜品|糕|餅|饼|飲品|饮品|醬|酱|飯|饭|飲食|饮食"),
    "tr": re.compile(r"(?i)mutfa|yemek|çorba|tatlı|ekmek|börek|kebap|pilav|meze|içecek|hamur"),
    "ru": re.compile(r"(?i)кухня|блюда|супы|выпечка|десерты|напитки|закуски|каши|пироги|соусы|хлеб|кулинар"),
    "de": re.compile(r"(?i)küche|speise|gericht|suppe|backware|kuchen|dessert|getränk|soße|sauce|brot|eintopf|lebensmittel"),
    "es": re.compile(r"(?i)gastronom|platos|sopas|postres|panes|bebidas|salsas|comida|cocina|dulces|tapas|guisos"),
    "fr": re.compile(r"(?i)cuisine|plat|soupe|dessert|pâtisserie|boisson|sauce|pain|gastronomie|spécialité"),
    "pt": re.compile(r"(?i)culinária|pratos|sopas|doces|sobremesas|pães|bebidas|molhos|comida|gastronomia"),
    "th": re.compile(r"อาหาร|ขนม|เครื่องดื่ม|แกง|ก๋วยเตี๋ยว"),
    "tl": re.compile(r"(?i)pagkain|lutuin|ulam|kakanin|panghimagas|inumin|cuisine|dishes"),
})
ORIG_LANGS = ("en", "ja") + tuple(k for k in FOOD_CAT if k not in ("ko", "ja", "en"))
WIKI_LANGS = ("ko",) + ORIG_LANGS

BAD_FILE = re.compile(r"(?i)\.svg$|\bmap\b|location|locator|logo|flag|coat[_ ]of[_ ]arms|signature|portrait|_cropped_\d")


def categories(lang: str, pages: list[str], cache: dict) -> None:
    """위키백과 문서의 (숨기지 않은) 분류 — 음식 문서인지 본다"""
    todo = sorted({t for t in pages if f"c:{lang}:{t}" not in cache})
    for i in range(0, len(todo), 20):
        chunk = todo[i:i + 20]
        got = {t: [] for t in chunk}
        cont = {}
        while True:
            j = api(lang, prop="categories", clshow="!hidden", cllimit="max", titles="|".join(chunk), **cont)
            for p in j.get("query", {}).get("pages", []):
                if p["title"] in got:
                    got[p["title"]] += [c["title"].split(":", 1)[-1] for c in p.get("categories", [])]
            if "continue" not in j:
                break
            cont = {k: v for k, v in j["continue"].items()}
        for t in chunk:
            cache[f"c:{lang}:{t}"] = got[t]
        save_cache(cache)


def is_food(lang: str, page: str, cache: dict) -> bool:
    cats = cache.get(f"c:{lang}:{page}") or []
    return any(FOOD_CAT[lang].search(c) for c in cats)


def save_cache(cache: dict) -> None:
    tmp = CACHE + ".tmp"
    json.dump(cache, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    os.replace(tmp, CACHE)


def plain(html_text: str) -> str:
    t = re.sub(r"<[^>]+>", " ", html_text or "")
    return re.sub(r"\s+", " ", H.unescape(t)).strip()


def file_info(names: list[str], cache: dict) -> dict:
    todo = sorted({n for n in names if f"f:{n}" not in cache})
    for i in range(0, len(todo), 50):
        chunk = todo[i:i + 50]
        j = api("commons", prop="imageinfo", iiprop="url|extmetadata", iiurlwidth=640, titles="|".join("File:" + n for n in chunk))
        q = j.get("query", {})
        nm = {x["to"]: x["from"] for x in q.get("normalized", [])}
        for p in q.get("pages", []):
            n = (nm.get(p["title"], p["title"]))[5:]
            ii = (p.get("imageinfo") or [None])[0]
            if not ii:
                cache[f"f:{n}"] = None
                continue
            m = ii.get("extmetadata") or {}
            v = lambda k: plain((m.get(k) or {}).get("value") or "")  # noqa: E731
            cache[f"f:{n}"] = {"thumb": ii.get("thumburl"), "page": ii.get("descriptionurl"), "license": v("LicenseShortName"),
                               "licenseUrl": v("LicenseUrl") or None, "author": v("Artist")[:200] or v("Credit")[:200] or None,
                               "restrictions": v("Restrictions"), "usageTerms": v("UsageTerms")}
        for n in chunk:
            cache.setdefault(f"f:{n}", None)
        save_cache(cache)
    return {n: cache.get(f"f:{n}") for n in names}


def license_ok(info: dict | None) -> bool:
    if not info or not info.get("thumb"):
        return False
    lic = info.get("license") or ""
    if info.get("restrictions"):  # 초상권·상표 등 별도 제한 표시가 있으면 쓰지 않는다
        return False
    return bool(OK_LICENSE.match(lic.strip()))


def candidates(r: dict, maff_ja: dict) -> list[tuple[str, str]]:
    """(언어, 이름) 순서대로"""
    out = []
    t = r["title"]
    out += [("ko", t), ("ko", strip(t))]
    if r["sourceKey"] == "MAFF" and maff_ja.get(r["originalId"]):
        ja = maff_ja[r["originalId"]]
        out += [("ja", ja), ("ja", strip(ja))]
    ot = (r.get("original") or {}).get("title")
    ol = (r.get("source") or {}).get("originalLanguage", "en")
    ol = {"zh-Hant": "zh", "zh-TW": "zh", "fil": "tl"}.get(ol, ol)
    if ot and ol in ORIG_LANGS and ol != "ja":
        out += [(ol, ot), (ol, strip(ot))]
    seen, res = set(), []
    for lang, name in out:
        if name and (lang, name) not in seen:
            seen.add((lang, name))
            res.append((lang, name))
    return res


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(IMG, exist_ok=True)
    cache = json.load(open(CACHE, encoding="utf-8")) if os.path.isfile(CACHE) else {}
    doc = json.load(open(PUBLIC, encoding="utf-8"))
    maff_path = os.path.join(EXTRA, "maff_ko.json")
    maff_ja = {"JP-MAFF-" + x["slug"]: x["name_ja"] for x in json.load(open(maff_path, encoding="utf-8"))} if os.path.isfile(maff_path) else {}
    prev = json.load(open(OUT, encoding="utf-8")) if os.path.isfile(OUT) else {}
    # 사진 없는 것 + 지난번에 참고 사진을 붙인 것(다시 판단)
    targets = [r for r in doc["recipes"] if not r.get("cover") or (r.get("cover") or "").startswith("/seed/public/commons/")]
    print("targets", len(targets), flush=True)
    cand = {r["originalId"]: candidates(r, maff_ja) for r in targets}
    # ① 정확히 맞는 문서
    for lang in WIKI_LANGS:
        exact(lang, [n for cs in cand.values() for l, n in cs if l == lang], cache)
    print("exact lookups done", flush=True)
    for lang in WIKI_LANGS:  # 맞은 문서의 분류 — 음식 문서가 아니면 다음 이름으로 넘어간다
        categories(lang, sorted({cache[f"x:{l}:{n}"]["page"] for cs in cand.values() for l, n in cs if l == lang and cache.get(f"x:{l}:{n}")}), cache)
    print("categories done", flush=True)
    pick = {}
    for oid, cs in cand.items():
        for lang, name in cs:
            hit = cache.get(f"x:{lang}:{name}")
            if hit and close(name, hit["page"]) and not BAD_FILE.search(hit["image"])                     and is_food(lang, hit["page"], cache):
                pick[oid] = dict(hit, lang=lang, query=name, how="exact")
                break
    # ② 넓게: 위키백과 검색(요리 이름과 겹치는 결과만)
    miss = [oid for oid in cand if oid not in pick]
    print("exact", len(pick), "search for", len(miss), flush=True)
    for n, oid in enumerate(miss, 1):
        cs = cand[oid]
        order = [c for c in cs if c[0] != "ko"] + [c for c in cs if c[0] == "ko"]  # 원래 이름 먼저(외국 요리는 원어 문서가 정확)
        tried = set()
        for lang, name in order[:1]:
            q = strip(name)
            if not q or (lang, q) in tried or len(norm(q)) < 2:
                continue
            tried.add((lang, q))
            hit = search(lang, q, cache)
            if hit and close(q, hit["page"]) and not BAD_FILE.search(hit["image"]):
                pick[oid] = dict(hit, lang=lang, query=q, how="search")
                break
        if n % 100 == 0:
            print("search", n, "/", len(miss), "picked", len(pick), flush=True)
    # 음식 문서인지(분류) — 사람·지명·동음이의 문서의 사진을 거른다
    for lang in WIKI_LANGS:
        categories(lang, sorted({p["page"] for p in pick.values() if p["lang"] == lang}), cache)
    before = len(pick)
    pick = {oid: p for oid, p in pick.items() if is_food(p["lang"], p["page"], cache)}
    print("food pages", len(pick), "of", before, flush=True)
    for p in pick.values():
        p["match"] = "SAME"
    # ③ 비슷한 요리: 이미 찾은 문서 중 요리 이름과 겹치는(같지는 않은) 요리 문서 — 화면에 '비슷한 요리 사진'과 그 요리 이름을 함께 보인다
    sim_hits = {}
    for oid, cs in cand.items():
        if oid in pick:
            continue
        for lang, name in cs:
            h = cache.get(f"x:{lang}:{name}") or cache.get(f"s:{lang}:{strip(name)}")
            if h:
                sim_hits[oid] = (lang, name, h)
                break
    for lang in WIKI_LANGS:
        categories(lang, sorted({h["page"] for l, n, h in sim_hits.values() if l == lang}), cache)
    n_sim = 0
    for oid, (lang, name, h) in sim_hits.items():
        if similar_ok(lang, name, h, cache):
            pick[oid] = dict(h, lang=lang, query=name, how="similar", match="SIMILAR")
            n_sim += 1
    print("similar", n_sim, flush=True)
    # ④ 위키미디어 공용의 요리 분류(Category:요리 이름)에 든 사진 — --categories 일 때만(요청이 많아 오래 걸린다)
    if "--categories" in sys.argv:
        miss = [oid for oid in cand if oid not in pick]
        print("commons categories for", len(miss), flush=True)
        for n, oid in enumerate(miss, 1):
            cs = cand[oid]
            order = [c for c in cs if c[0] != "ko"] + [c for c in cs if c[0] == "ko"]
            q = strip(order[0][1]) if order else ""
            if len(norm(q)) >= 2:
                h = commons_category(q, cache)
                if h:
                    pick[oid] = dict(h, lang="commons", query=q, how="category", match="SAME")
            if n % 200 == 0:
                print("category", n, "/", len(miss), "picked", len(pick), flush=True)
    # 라이선스 확인
    infos = file_info(sorted({p["image"] for p in pick.values()}), cache)
    out, rejected = {}, {}
    for oid, p in pick.items():
        info = infos.get(p["image"])
        if not license_ok(info):
            rejected[(info or {}).get("license") or "no-info"] = rejected.get((info or {}).get("license") or "no-info", 0) + 1
            continue
        name = hashlib.sha1(p["image"].encode("utf-8")).hexdigest()[:16]
        out[oid] = {"file": name + ".webp", "commonsFile": p["image"], "wikiPage": f"{p['lang']}:{p['page']}", "how": p["how"],
                    "match": p["match"], "dish": strip(p["page"]).replace("Category:", "") if p["match"] == "SIMILAR" else None,
                    "author": info["author"], "license": info["license"], "licenseUrl": info["licenseUrl"], "sourceUrl": info["page"],
                    "thumb": info["thumb"]}
    print("license ok", len(out), "rejected", rejected, flush=True)
    # 썸네일 받기
    need = {}
    for o in out.values():
        need.setdefault(o["file"], o["thumb"])
    bad = []
    for n, (f, url) in enumerate(sorted(need.items()), 1):
        raw = os.path.join(RAW, f[:-5])
        if os.path.isfile(raw) and os.path.getsize(raw) > 0:
            continue
        p = None
        for attempt in range(4):
            time.sleep(1.0)
            try:
                p = subprocess.run(["curl", "-sS", "-L", "--max-time", "60", "-A", UA["User-Agent"], "-o", raw + ".part", "-w", "%{http_code}", url],
                                   capture_output=True, timeout=90)
            except subprocess.TimeoutExpired:
                continue
            code = p.stdout.decode().strip()
            if code == "200":
                os.replace(raw + ".part", raw)
                break
            if code == "429":
                time.sleep(30 + attempt * 30)
                continue
            break
        if not os.path.isfile(raw):
            bad.append(f)
        if n % 200 == 0:
            print("download", n, "/", len(need), flush=True)
    names = sorted(f[:-5] for f in need if os.path.isfile(os.path.join(RAW, f[:-5])))
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), RAW, IMG], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()[:300])
    final = {oid: {k: v for k, v in o.items() if k != "thumb"} for oid, o in out.items() if os.path.isfile(os.path.join(IMG, o["file"]))}
    # fetch_wikibooks_covers.py 가 붙인 레시피 문서 자체의 사진은 그대로 둔다
    final.update({oid: o for oid, o in prev.items() if o.get("how") == "wikibooks" and oid not in final and os.path.isfile(os.path.join(IMG, o["file"]))})
    keep = {o["file"] for o in final.values()}
    for f in os.listdir(IMG):
        if f not in keep:
            os.remove(os.path.join(IMG, f))
    json.dump(dict(sorted(final.items())), open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done", len(final), "covers ·", len(keep), "files · bad downloads", len(bad), "· before", len(prev))


if __name__ == "__main__":
    main()
