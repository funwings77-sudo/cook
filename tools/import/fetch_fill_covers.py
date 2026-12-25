"""사진이 아직 없는 공개 레시피를 모두 채운다 — 2026-12-22 사용자 요청: "실제 사진이 없는 음식이 너무 많아. 전세계 데이터를 찾아서 1개도 없게 모두 채워줘"

python -I tools/import/fetch_fill_covers.py          # 이어 하기(조회 결과는 캐시에)
then: python -I tools/import/add_extra_sources.py    (참고 사진 다음, AI 이미지 전에 fill_covers.json 을 붙인다)

fetch_commons_covers.py · fetch_doc_covers.py · fetch_regional_photos.py 가 끝난 뒤에도 사진이 없는 레시피만 다룬다.
찾는 순서(앞의 것이 이긴다):
 ① Wikidata: 요리 이름(원래 말 · 한국어 · 괄호 뺀 이름)으로 항목을 찾아, 이름이 거의 같고 음식 항목(설명이 음식)이며 대표 사진(P18)이 있으면 → SAME
 ② 위키미디어 공용 파일 검색: 파일 이름이 요리 이름을 거의 그대로 담은 사진 → SAME
 ③ 요리 종류(찌개 · 조림 · 케이크 · 수프 …): 제목 낱말 → 식단 역할 순으로 종류를 정하고, 그 종류의 공용 분류 사진 가운데 하나 → SIMILAR
    (화면에 '비슷한 요리(찌개)의 사진이에요'로 보인다 — 다른 요리를 같은 요리처럼 보이지 않는다)
- 사진은 모두 공용(Commons) 파일이고 라이선스를 다시 확인한다: CC0 · 퍼블릭 도메인 · CC BY · CC BY-SA 만, 제한 표시가 있으면 버린다.
  저작자 표시가 필요한데 저작자를 모르면 쓰지 않는다(add_extra_sources.py 와 같은 기준).
- 사본: apps/api/.../static/seed/public/fill/*.webp (가로 480 이하). 결과: tools/import/extra/fill_covers.json
  캐시: tools/import/extra/fill_cache.json · 원본: tools/import/extra/fill_raw/ (git 제외)
- 위키미디어에 부담이 없게 호스트마다 요청 사이를 띄우고, 429/503 이면 기다렸다 다시 한다.
"""
from __future__ import annotations

import hashlib
import html as H
import importlib.util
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
CACHE = os.path.join(EXTRA, "fill_cache.json")
OUT = os.path.join(EXTRA, "fill_covers.json")
RAW = os.path.join(EXTRA, "fill_raw")
IMG = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public", "fill")
UA = {"User-Agent": "sotdam-import/1.0 (recipe app; reference photos with attribution)"}

# fetch_commons_covers.py 의 이름 정리 · 후보 이름 · 비교 함수를 그대로 쓴다(-I 로 돌려도 되게 파일 경로로 읽는다)
_spec = importlib.util.spec_from_file_location("fcc", os.path.join(HERE, "fetch_commons_covers.py"))
FCC = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(FCC)
strip, norm, close, candidates, BAD_FILE, OK_LICENSE = FCC.strip, FCC.norm, FCC.close, FCC.candidates, FCC.BAD_FILE, FCC.OK_LICENSE

GAP = {"www.wikidata.org": 0.8, "commons.wikimedia.org": 1.2}
_last: dict[str, float] = {}


def get_json(url: str) -> dict:
    host = urllib.parse.urlparse(url).netloc
    for attempt in range(8):
        wait = GAP.get(host, 1.5) - (time.time() - _last.get(host, 0.0))
        if wait > 0:
            time.sleep(wait)
        _last[host] = time.time()
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                ra = e.headers.get("Retry-After")
                time.sleep(int(ra) if ra and ra.isdigit() else 30 + attempt * 30)
                continue
            if e.code in (400, 404):
                return {}
            time.sleep(5 + attempt * 5)
        except Exception:  # noqa
            time.sleep(10 + attempt * 10)
    raise RuntimeError("too many retries: " + url[:120])


def wd(**params) -> dict:
    return get_json("https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode(dict(params, format="json")))


def commons(**params) -> dict:
    return get_json("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(dict(params, action="query", format="json", formatversion=2)))


_dirty = [0]


def save_cache(cache: dict, force: bool = False) -> None:
    _dirty[0] += 1
    if not force and _dirty[0] % 25:
        return
    tmp = CACHE + ".tmp"
    json.dump(cache, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    os.replace(tmp, CACHE)


# ───────── ① Wikidata ─────────
FOOD_DESC = re.compile(
    r"(?i)\b(dish|dishes|food|soup|stew|cuisine|dessert|bread|cake|sauce|drink|beverage|pastry|confection|snack|noodle|salad|delicacy|"
    r"condiment|pickle|porridge|cookie|biscuit|sweet|meal|dumpling|curry|pie|pancake|rice|pudding|casserole|sandwich|kimchi|banchan|"
    r"wagashi|tea|liquor|wine|beer|jam|preserve|fritter|omelet|omelette|appetizer|side dish|street food|spread|dip|stir[- ]fry|"
    r"braised|fried|grilled|roasted|baked|steamed|cocktail|smoothie|juice|tart|bun|flatbread|sausage|kebab|pilaf|risotto)\b|"
    r"요리|음식|料理|菓子|食品|菜|湯|汤")
WD_LANGS = {"ko", "ja", "en", "zh", "tr", "ru", "de", "es", "fr", "pt", "th", "tl", "it", "id", "vi"}


def wikidata_hit(lang: str, name: str, cache: dict):
    key = f"w:{lang}:{name}"
    if key in cache:
        return cache[key]
    hit = None
    q = strip(name)
    if lang in WD_LANGS and len(norm(q)) >= 2:
        j = wd(action="wbsearchentities", search=q, language=lang, uselang=lang, type="item", limit=6)
        ids = [x["id"] for x in j.get("search", []) if close(q, x.get("label") or x.get("match", {}).get("text") or "")]
        if ids:
            e = wd(action="wbgetentities", ids="|".join(ids[:6]), props="descriptions|claims|labels", languages=f"en|{lang}")
            for qid in ids:
                ent = (e.get("entities") or {}).get(qid) or {}
                desc = " ".join(d.get("value", "") for d in (ent.get("descriptions") or {}).values())
                p18 = ((ent.get("claims") or {}).get("P18") or [])
                img = p18[0]["mainsnak"].get("datavalue", {}).get("value") if p18 else None
                if img and FOOD_DESC.search(desc) and not BAD_FILE.search(img):
                    label = ((ent.get("labels") or {}).get(lang) or (ent.get("labels") or {}).get("en") or {}).get("value", q)
                    hit = {"page": f"wikidata:{qid}", "label": label, "image": img}
                    break
    cache[key] = hit
    save_cache(cache)
    return hit


# ───────── ② 공용 파일 검색 ─────────
def commons_file_hit(name: str, cache: dict):
    key = f"f?:{name}"
    if key in cache:
        return cache[key]
    hit = None
    q = strip(name)
    if len(norm(q)) >= 3:
        j = commons(list="search", srsearch=f'"{q}" filetype:bitmap', srnamespace=6, srlimit=10)
        for r in j.get("query", {}).get("search", []):
            f = r["title"].split(":", 1)[-1]
            stem = re.sub(r"(?i)\.(jpe?g|png|webp|tiff?)$", "", f)
            stem = re.sub(r"[_\-]+", " ", stem)
            stem = re.sub(r"\b(IMG|DSC|DSCF|P)\s?\d+\b|\d{4,}", " ", stem)
            if BAD_FILE.search(f) or not re.search(r"(?i)\.(jpe?g|png|webp)$", f):
                continue
            nq, ns = norm(q), norm(stem)
            if nq and nq in ns and len(nq) / max(len(ns), 1) >= 0.45:
                hit = {"page": "commons-search", "label": q, "image": f}
                break
    cache[key] = hit
    save_cache(cache)
    return hit


# ───────── ③ 요리 종류 ─────────
# (종류 이름(화면에 보이는 비슷한 요리 이름), 제목 정규식, 공용 분류 후보)
TYPES: list[tuple[str, str, list[str]]] = [
    ("김치", r"김치|깍두기|겉절이|섞박지|동치미", ["Kimchi", "Baechu-kimchi"]),
    ("찌개", r"찌개", ["Jjigae", "Kimchi-jjigae", "Doenjang-jjigae"]),
    ("전골", r"전골|나베|샤브|스키야키|훠궈|鍋", ["Nabemono", "Hot pot"]),
    ("국밥", r"국밥", ["Gukbap", "Dwaeji-gukbap"]),
    ("죽", r"죽$|죽\(|오카유|粥|콘지|포리지|오트밀", ["Juk (food)", "Congee", "Porridge"]),
    ("비빔밥", r"비빔밥", ["Bibimbap"]),
    ("김밥", r"김밥|마키|롤초밥", ["Gimbap", "Makizushi"]),
    ("초밥", r"초밥|스시|寿司|치라시", ["Sushi", "Nigirizushi"]),
    ("덮밥", r"덮밥|돈부리|동$|丼|라이스 볼|라이스볼|포케", ["Donburi", "Deopbap"]),
    ("볶음밥", r"볶음밥|필라프|필라우|리소토|리조또|파에야|비리야니|자바라이스|졸로프|나시고렝", ["Fried rice", "Pilaf", "Risotto", "Paella"]),
    ("주먹밥", r"주먹밥|오니기리|おにぎり", ["Onigiri"]),
    ("밥", r"밥$|밥\(|영양밥|솥밥|ご飯|御飯|炊き込み", ["Takikomi gohan", "Cooked rice"]),
    ("라면", r"라면|라멘|ラーメン", ["Ramen"]),
    ("우동·소바", r"우동|소바|うどん|そば|蕎麦", ["Udon", "Soba"]),
    ("파스타", r"파스타|스파게티|마카로니|라자냐|펜네|뇨키|라비올리|탈리아텔레|링귀니|페투치네|카르보나라|봉골레|볼로네제", ["Pasta dishes", "Spaghetti dishes", "Lasagne"]),
    ("국수", r"국수|면$|면\(|냉면|쌀국수|누들|짜장|짬뽕|칼국수|麺|面(?!包|粉|皮|糊)|파드|팟타이|미엔|라그만", ["Noodle dishes", "Guksu", "Naengmyeon"]),
    ("만두", r"만두|교자|딤섬|餃子|饺子|만티|피에로기|펠메니|힌칼리|사모사|엠파나다|모모", ["Dumplings", "Mandu (food)", "Jiaozi"]),
    ("전", r"전$|전\(|부침|지짐|파전|빈대떡|오코노미야키|팬케이크|크레페|부침개|프리터|라트케|블리니", ["Jeon (food)", "Pancakes", "Okonomiyaki"]),
    ("국·탕", r"국$|국\(|탕$|탕\(|미소시루|된장국|맑은국|汁$|湯|汤|곰국|해장", ["Guk", "Tang (food)", "Miso soup"]),
    ("수프", r"수프|스프|차우더|포타주|보르시|굴라시 수프|미네스트로네|가스파초|비스크|촐바|쇼르바|soup", ["Soups", "Vegetable soups"]),
    ("카레", r"카레|커리|カレー|마살라|코르마|빈달루|달$|달\(", ["Curry dishes", "Japanese curry", "Indian curries"]),
    ("스튜", r"스튜|굴라시|라구|타진|칠리|포토푀|에스투파도|코코뱅|부르기뇽|cassoulet|카술레|피카디요|조림탕", ["Stews", "Beef stews"]),
    ("조림", r"조림|니모노|煮物|煮付|간장조림|장조림|가쿠니|브레이즈", ["Nimono", "Jorim", "Braised dishes"]),
    ("찜", r"찜$|찜\(|찜닭|蒸し|蒸|스팀|茶碗", ["Jjim", "Steamed dishes", "Chawanmushi"]),
    ("튀김", r"튀김|튀긴|프라이드|카츠|커틀릿|가라아게|덴푸라|天ぷら|揚げ|후라이|크로켓|고로케|슈니첼|팔라펠|나겟|강정", ["Tempura", "Fried chicken", "Deep fried food", "Croquettes"]),
    ("구이", r"구이|그릴|바비큐|스테이크|꼬치|야키|焼|불고기|갈비|케밥|로스트|사테|탄두리|숯불|직화|BBQ", ["Grilled food", "Kebabs", "Yakitori", "Bulgogi"]),
    ("볶음", r"볶음|볶은|스터프라이|炒|チャンプルー|짭채|잡채|재패니즈 볶음|소테", ["Stir-fried dishes", "Japchae"]),
    ("나물·무침", r"나물|무침|겉절이|오히타시|お浸し|和え|아에모노|시라아에|나무루", ["Namul", "Ohitashi", "Aemono"]),
    ("장아찌·절임", r"장아찌|절임|피클|츠케모노|漬|초절임|오이지|사워크라우트|아차르", ["Tsukemono", "Pickles", "Jangajji"]),
    ("샐러드", r"샐러드|サラダ|슬로|코울슬로|타불레|살라트|salad", ["Salads", "Green salads"]),
    ("샌드위치", r"샌드위치|버거|토스트|핫도그|브리또|부리토|타코|케사디야|랩$|피타|파니니|bánh mì|반미", ["Sandwiches", "Hamburgers", "Tacos"]),
    ("피자", r"피자|플랫브레드|피데|라흐마준|포카치아", ["Pizza", "Flatbreads"]),
    ("오믈렛·달걀 요리", r"오믈렛|달걀|계란|에그|타마고|卵|玉子|프리타타|키시|샥슈카", ["Omelettes", "Egg dishes", "Tamagoyaki"]),
    ("두부 요리", r"두부|豆腐|토푸|유부", ["Tofu dishes"]),
    ("떡", r"떡|모찌|모치|餅|もち|당고|団子|경단|화과자|和菓子|만주|饅頭|요캉|양갱", ["Tteok", "Mochi", "Wagashi", "Dango"]),
    ("케이크", r"케이크|카스텔라|치즈케이크|롤케이크|파운드|머핀|컵케이크|브라우니|바바|가토|토르테|cake", ["Cakes", "Sponge cakes", "Muffins"]),
    ("파이·타르트", r"파이|타르트|키슈|갈레트|코블러|크럼블|스트루델|뵈렉|바클라바|pie", ["Pies", "Tarts", "Börek", "Baklava"]),
    ("쿠키", r"쿠키|비스킷|비스코티|사블레|마카롱|크래커|쇼트브레드|센베|전병|cookie", ["Cookies", "Biscuits"]),
    ("빵", r"빵|브레드|번$|롤$|스콘|바게트|베이글|브리오슈|크루아상|도넛|도너츠|난$|로티|차파티|피타|프레첼|bread", ["Breads", "Bread rolls", "Scones"]),
    ("푸딩·디저트", r"푸딩|젤리|무스|커스터드|아이스크림|셔벗|소르베|파르페|티라미수|판나코타|플랑|화채|빙수|단팥|디저트|과자|사탕|캔디|퍼지|할바|로쿰", ["Puddings", "Desserts", "Ice cream", "Custard desserts"]),
    ("소스", r"소스|드레싱|양념장|페스토|살사|마요|처트니|그레이비|딥$|후무스|소스\(|타레|아이올리|케첩|레무라드", ["Sauces", "Salsa (sauce)", "Pesto", "Dips (food)"]),
    ("잼·청", r"잼|마멀레이드|콩포트|시럽|청$|청\(|조청|꿀절임|정과", ["Jams", "Marmalade", "Fruit preserves"]),
    ("음료", r"음료|주스|에이드|스무디|라테|라씨|라시|셰이크|밀크티|차$|차\(|식혜|수정과|코코아|커피|레모네이드|펀치|사이다|콤부차|크바스|아이란|drink", ["Non-alcoholic beverages", "Smoothies", "Lemonade", "Tea beverages"]),
    ("술", r"막걸리|동동주|약주|청주|소주|와인|맥주|사케|술$|술\(|칵테일|리큐어|담금주|미드|사이더", ["Makgeolli", "Alcoholic beverages", "Cocktails"]),
    ("해산물 요리", r"생선|연어|고등어|참치|대구|새우|오징어|문어|조개|홍합|굴$|게$|게\(|꽃게|낙지|전복|멸치|명태|북어|장어|魚|海老|seafood|fish|shrimp", ["Seafood dishes", "Fish dishes", "Shrimp dishes"]),
    ("닭고기 요리", r"닭|치킨|鶏|鸡|chicken", ["Chicken dishes"]),
    ("돼지고기 요리", r"돼지|포크|삼겹|豚|猪|pork|햄|베이컨|소시지", ["Pork dishes"]),
    ("소고기 요리", r"소고기|쇠고기|비프|牛|beef|차돌|양지", ["Beef dishes"]),
    ("양고기 요리", r"양고기|램|머튼|lamb|mutton", ["Lamb dishes"]),
    ("채소 요리", r"감자|고구마|호박|가지|버섯|양배추|배추|무$|무\(|당근|브로콜리|시금치|콩|채소|야채|토마토|오이|옥수수|vegetable|bean", ["Vegetable dishes", "Potato dishes", "Bean dishes"]),
]
COURSE_TYPE = {"SOUP": "국·탕", "SIDE": "나물·무침", "RICE": "밥", "NOODLE": "국수", "SALAD": "샐러드", "DESSERT": "푸딩·디저트",
               "BREAD": "빵", "DRINK": "음료", "SAUCE": "소스", "PRESERVE": "장아찌·절임"}
METHOD_TYPE = {"BOIL": "스튜", "STIR_FRY": "볶음", "STEAM": "찜", "GRILL": "구이", "FRY": "튀김"}
DEFAULT_TYPE = ("가정식 요리", ["Home cooking", "Food on plates", "Meals"])
TYPE_CATS = {name: cats for name, _, cats in TYPES} | {DEFAULT_TYPE[0]: DEFAULT_TYPE[1]}
TYPE_RE = [(name, re.compile(rx, re.I)) for name, rx, _ in TYPES]


def dish_type(r: dict) -> str:
    texts = [r.get("title") or "", (r.get("original") or {}).get("title") or ""]
    texts = [re.sub(r"반죽", "", t) for t in texts]  # 반죽 → 죽 이 아니다
    course = r.get("course")
    for name, rx in TYPE_RE:
        if name == "술" and course != "DRINK":  # 맥주 · 와인으로 조리한 음식은 술이 아니다
            continue
        if name == "쿠키" and course not in ("DESSERT", "BREAD") and any("전병" in t for t in texts):  # 채소전병 · 고기전병
            return "전"
        if any(rx.search(t) for t in texts):
            return name
    if r.get("course") in COURSE_TYPE:
        return COURSE_TYPE[r["course"]]
    if r.get("cookingMethod") in METHOD_TYPE:
        return METHOD_TYPE[r["cookingMethod"]]
    if r.get("category") == "BAKING":
        return "빵"
    return DEFAULT_TYPE[0]


def category_files(cat: str, cache: dict) -> list[str]:
    key = f"cat:{cat}"
    if key not in cache:
        m = commons(list="categorymembers", cmtitle="Category:" + cat, cmtype="file", cmlimit=60)
        files = [x["title"].split(":", 1)[-1] for x in m.get("query", {}).get("categorymembers", [])]
        cache[key] = [f for f in files if re.search(r"(?i)\.jpe?g$", f) and not BAD_FILE.search(f)]
        save_cache(cache)
    return cache[key]


# ───────── 라이선스 ─────────
def plain(html_text: str) -> str:
    t = re.sub(r"<[^>]+>", " ", html_text or "")
    return re.sub(r"\s+", " ", H.unescape(t)).strip()


def file_info(names: list[str], cache: dict) -> dict:
    todo = sorted({n for n in names if f"i:{n}" not in cache})
    for i in range(0, len(todo), 50):
        chunk = todo[i:i + 50]
        j = commons(prop="imageinfo", iiprop="url|extmetadata|size", iiurlwidth=640, titles="|".join("File:" + n for n in chunk))
        q = j.get("query", {})
        nm = {x["to"]: x["from"] for x in q.get("normalized", [])}
        for p in q.get("pages", []):
            n = (nm.get(p["title"], p["title"]))[5:]
            ii = (p.get("imageinfo") or [None])[0]
            if not ii:
                cache[f"i:{n}"] = None
                continue
            m = ii.get("extmetadata") or {}
            v = lambda k: plain((m.get(k) or {}).get("value") or "")  # noqa: E731
            cache[f"i:{n}"] = {"thumb": ii.get("thumburl"), "page": ii.get("descriptionurl"), "license": v("LicenseShortName"),
                               "licenseUrl": v("LicenseUrl") or None, "author": v("Artist")[:200] or v("Credit")[:200] or None,
                               "restrictions": v("Restrictions"), "w": ii.get("width") or 0, "h": ii.get("height") or 0}
        for n in chunk:
            cache.setdefault(f"i:{n}", None)
        save_cache(cache)
    return {n: cache.get(f"i:{n}") for n in names}


def author_name(a: str | None) -> str | None:
    a = (a or "").strip()
    m = re.match(r"No machine-readable author provided\.\s*(.+?)\s+assumed", a)
    if m:
        a = m.group(1)
    if "{{{" in a or not a or a.lower() in ("unknown", "unknown author", "anonymous"):
        return None
    return a


def license_ok(info: dict | None) -> bool:
    if not info or not info.get("thumb") or info.get("restrictions"):
        return False
    lic = (info.get("license") or "").strip()
    if not OK_LICENSE.match(lic):
        return False
    if not author_name(info.get("author")) and not re.match(r"(?i)public domain|cc0|pd", lic):
        return False
    w, h = info.get("w") or 0, info.get("h") or 0
    return not (w and h and (w < 300 or h < 200 or w / h > 3 or h / w > 2.2))  # 너무 작거나 긴 사진은 표지로 쓰지 않는다


# ───────── ① Wikidata (한꺼번에 받은 음식 항목 — wd_dishes.json, 앞 부분은 '요리' 분류 항목) ─────────
WD_FILE = os.path.join(EXTRA, "wd_dishes.json")
WD_LANG = {"zh-hant": "zh", "zh-hans": "zh"}
N_DISH = 3910  # wd_dishes.json 의 앞 3910개는 '요리(Q746549)' 질의로 받은 항목 — 비슷한 요리는 이것만 쓴다(재료 사진을 피한다)


def wikidata_index():
    items = json.load(open(WD_FILE, encoding="utf-8"))
    idx_all: dict[str, dict] = {}
    idx_dish: dict[str, dict] = {}
    for i, (qid, it) in enumerate(items.items()):
        if BAD_FILE.search(it["img"]):
            continue
        for lang, label in it["labels"].items():
            lang = WD_LANG.get(lang, lang)
            k = norm(strip(label))
            if len(k) < 2:
                continue
            v = {"page": f"wikidata:{qid}", "label": strip(label), "image": it["img"]}
            idx_all.setdefault(lang, {}).setdefault(k, v)
            if i < N_DISH and k not in FCC.TOO_BROAD:
                idx_dish.setdefault(lang, {}).setdefault(k, v)
    return idx_all, idx_dish


def suffix_hit(idx: dict, name: str):
    """이름의 끝부분(로마자는 낱말 단위, 한중일 글자는 글자 단위)이 요리 항목 이름과 같으면 그 항목 — 긴 끝부분부터"""
    q = norm(name)
    if len(q) < 3:
        return None
    if re.search(r"[A-Za-zÀ-ÿ]", name):
        words = name.split()
        tails = [norm(" ".join(words[i:])) for i in range(1, len(words))]
    else:
        tails = [q[i:] for i in range(1, len(q) - 1)]
    for tail in tails:
        it = idx.get(tail)
        # 너무 짧은 끝부분은 엉뚱한 요리가 된다(지자오바오 → 바오) — 3글자 이상이거나 이름의 절반 이상일 때만
        if it and (len(tail) >= 3 or len(tail) / len(q) >= 0.5):
            return it
    return None


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(IMG, exist_ok=True)
    cache = json.load(open(CACHE, encoding="utf-8")) if os.path.isfile(CACHE) else {}
    doc = json.load(open(PUBLIC, encoding="utf-8"))
    maff_path = os.path.join(EXTRA, "maff_ko.json")
    maff_ja = {"JP-MAFF-" + x["slug"]: x["name_ja"] for x in json.load(open(maff_path, encoding="utf-8"))} if os.path.isfile(maff_path) else {}
    # 이 도구가 붙인 사진(/seed/public/fill/)은 다시 판단한다
    targets = [r for r in doc["recipes"] if not r.get("cover") or r["cover"].startswith("/seed/public/fill/")]
    if "--limit" in sys.argv:  # 시험: 앞의 N개만
        targets = targets[: int(sys.argv[sys.argv.index("--limit") + 1])]
    print("targets", len(targets), flush=True)
    pick: dict[str, dict] = {}
    idx_all, idx_dish = wikidata_index()
    for r in targets:
        cs = candidates(r, maff_ja)
        order = [c for c in cs if c[0] != "ko"] + [c for c in cs if c[0] == "ko"]  # 원래 이름 먼저
        hit = None
        for lang, name in order:  # 이름이 같은 음식 항목 → 같은 요리
            it = idx_all.get(lang, {}).get(norm(strip(name)))
            if it:
                hit = dict(it, match="SAME", how="wikidata")
                break
        if not hit:  # 이름 끝이 요리 항목 이름과 같다(니쿠소바 → 소바, Chicken Fajita → Fajita) → 비슷한 요리
            for lang, name in order:
                it = suffix_hit(idx_dish.get(lang, {}), strip(name))
                if it:
                    hit = dict(it, match="SIMILAR", how="wikidata-similar")
                    break
        if hit:
            pick[r["originalId"]] = hit
    print("wikidata same", sum(1 for p in pick.values() if p["match"] == "SAME"), "similar", sum(1 for p in pick.values() if p["match"] == "SIMILAR"), flush=True)
    save_cache(cache, force=True)
    # 라이선스 확인(같은 요리 사진)
    infos = file_info(sorted({p["image"] for p in pick.values()}), cache)
    pick = {oid: p for oid, p in pick.items() if license_ok(infos.get(p["image"]))}
    print("same (license ok)", len(pick), flush=True)
    # ③ 나머지는 요리 종류의 사진
    pool: dict[str, list[str]] = {}
    for tname, cats in TYPE_CATS.items():
        files = []
        for c in cats:
            files += category_files(c, cache)
        infos = file_info(sorted(set(files)), cache)
        pool[tname] = [f for f in dict.fromkeys(files) if license_ok(infos.get(f))][:24]
        print("type", tname, len(pool[tname]), flush=True)
    for tname in list(pool):  # 사진이 하나도 없는 종류는 기본 종류로
        if not pool[tname]:
            pool[tname] = []
    fallback = pool.get(DEFAULT_TYPE[0]) or [f for fs in pool.values() for f in fs]
    os.makedirs(RAW, exist_ok=True)
    for r in targets:
        oid = r["originalId"]
        if oid in pick:
            continue
        tname = dish_type(r)
        files = pool.get(tname) or []
        if not files:  # 사진이 없는 종류(양고기 요리)는 코스의 종류로
            tname = COURSE_TYPE.get(r.get("course"), DEFAULT_TYPE[0])
            files = pool.get(tname) or fallback
        # 이미 받아 둔 사진이 그 종류에 있으면 그 안에서 고른다(위키미디어 요청을 줄인다 — 막히면 몇 시간씩 걸린다)
        got = [x for x in files if os.path.isfile(os.path.join(RAW, hashlib.sha1(x.encode("utf-8")).hexdigest()[:16]))]
        files = got if len(got) >= 3 else files
        f = files[int(hashlib.sha1(oid.encode()).hexdigest(), 16) % len(files)]
        pick[oid] = {"page": "type", "label": tname, "image": f, "match": "SIMILAR", "how": "type"}
    save_cache(cache, force=True)
    infos = file_info(sorted({p["image"] for p in pick.values()}), cache)
    out = {}
    for oid, p in pick.items():
        info = infos.get(p["image"])
        if not license_ok(info):
            continue
        name = hashlib.sha1(p["image"].encode("utf-8")).hexdigest()[:16]
        out[oid] = {"file": name + ".webp", "commonsFile": p["image"], "how": p["how"], "match": p["match"],
                    "dish": p["label"] if p["match"] == "SIMILAR" else None, "author": author_name(info["author"]),
                    "license": info["license"], "licenseUrl": info["licenseUrl"], "sourceUrl": info["page"], "thumb": info["thumb"]}
    print("covers", len(out), "of", len(targets), flush=True)
    need = {}
    for o in out.values():
        need.setdefault(o["file"], o["thumb"])
    print("files", len(need), "· to download", sum(1 for f in need if not os.path.isfile(os.path.join(RAW, f[:-5]))), flush=True)
    bad, blocked = [], False
    no_wait = "--no-wait" in sys.argv  # 막히면 기다리지 않고 남은 사진은 다음에(그동안은 받아 둔 요리 종류 사진으로)
    for n, (f, url) in enumerate(sorted(need.items()), 1):
        raw = os.path.join(RAW, f[:-5])
        # thumb.wikimedia.org 의 960px 는 새로 만들어야 해 심하게 막힌다 → 캐시가 잘 된 upload.wikimedia.org 500px(어차피 480 으로 줄인다)
        m = re.match(r"https://(?:thumb|upload)\.wikimedia\.org/wikipedia/commons/thumb/(.+?)/\d+px-([^?]+)", url)
        if m:
            url = f"https://upload.wikimedia.org/wikipedia/commons/{m.group(1)}"  # 원본(썸네일 서버는 자주 막힌다) — 받은 뒤 480 으로 줄인다
        if os.path.isfile(raw) and os.path.getsize(raw) > 0:
            continue
        if blocked:
            bad.append(f)
            continue
        for attempt in range(8):
            time.sleep(1.5)
            try:
                p = subprocess.run(["curl", "-sS", "-L", "--max-time", "180", "--max-filesize", "26214400", "-A", UA["User-Agent"], "-o", raw + ".part", "-w", "%{http_code}", url],
                                   capture_output=True, timeout=200)
            except subprocess.TimeoutExpired:
                continue
            code = p.stdout.decode().strip()
            if code == "200" and os.path.getsize(raw + ".part") > 1000:
                os.replace(raw + ".part", raw)
                break
            if code == "429" and no_wait:
                blocked = True
                print("429 — 남은 사진은 다음에 받는다", flush=True)
                break
            if code == "429":  # 막히면 실패로 치지 않고 풀릴 때까지 기다린다(2분 → 최대 10분)
                print("429 — wait", min(120 * (attempt + 1), 600), "s", flush=True)
                time.sleep(min(120 * (attempt + 1), 600))
                continue
            break
        if not os.path.isfile(raw):
            bad.append(f)
        if n % 50 == 0:
            print("download", n, "/", len(need), flush=True)
    names = sorted(f[:-5] for f in need if os.path.isfile(os.path.join(RAW, f[:-5])))
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), RAW, IMG], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()[:300])
    final = {oid: {k: v for k, v in o.items() if k != "thumb"} for oid, o in out.items() if os.path.isfile(os.path.join(IMG, o["file"]))}
    # 아직 못 받은 사진의 레시피는 받아 둔 요리 종류 사진으로 채운다(다음에 받으면 원래 사진으로 바뀐다)
    have = {tn: [f for f in fs if os.path.isfile(os.path.join(IMG, hashlib.sha1(f.encode("utf-8")).hexdigest()[:16] + ".webp"))] for tn, fs in pool.items()}
    anyf = [f for fs in have.values() for f in fs]
    hold = 0
    for r in targets:
        oid = r["originalId"]
        if oid in final or not anyf:
            continue
        tname = dish_type(r)
        fs = have.get(tname) or have.get(DEFAULT_TYPE[0]) or anyf
        if not have.get(tname):
            tname = DEFAULT_TYPE[0] if have.get(DEFAULT_TYPE[0]) else tname
        f = fs[int(hashlib.sha1(oid.encode()).hexdigest(), 16) % len(fs)]
        info = file_info([f], cache).get(f)
        if not license_ok(info):
            continue
        final[oid] = {"file": hashlib.sha1(f.encode("utf-8")).hexdigest()[:16] + ".webp", "commonsFile": f, "how": "type-hold", "match": "SIMILAR",
                      "dish": tname, "author": author_name(info["author"]), "license": info["license"], "licenseUrl": info["licenseUrl"], "sourceUrl": info["page"]}
        hold += 1
    print("held with type photo until downloaded:", hold, flush=True)
    keep = {o["file"] for o in final.values()}
    for f in os.listdir(IMG):
        if f not in keep:
            os.remove(os.path.join(IMG, f))
    json.dump(dict(sorted(final.items())), open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    same = sum(1 for o in final.values() if o["match"] == "SAME")
    print("done", len(final), "covers (same", same, "· similar", len(final) - same, ") ·", len(keep), "files · bad downloads", len(bad))


if __name__ == "__main__":
    main()
