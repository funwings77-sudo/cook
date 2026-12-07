"""Open Food Facts — 한국에서 파는 가공식품(성분·영양·알레르기) 수집 → 재료 사전과 연결.

python -I tools/import/fetch_openfoodfacts.py

라이선스: 데이터베이스 ODbL 1.0, 개별 항목 DbCL 1.0, 사진 CC BY-SA(사진은 받지 않는다).
- ODbL: 이 표(food_products)를 남에게 데이터베이스로 내보내거나 공개하면 ODbL로 공개해야 한다. 화면에 보여 줄 때는
  "Open Food Facts(ODbL)" 출처를 표시한다. 그래서 레시피와 섞지 않고 따로 된 표에 둔다.
- 공개 검색 API 이용 규칙(분당 10회 이하)을 지키려고 요청 사이 7초를 쉰다. 앱 이름만 User-Agent 로 보낸다.
- 결과: apps/api/src/main/resources/import/food-products.json (서버가 시작할 때 바뀐 것만 넣는다)
"""
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, "..", "..", "apps", "api", "src", "main", "resources")
OUT = os.path.join(RES, "import", "food-products.json")
SEEDS = [os.path.join(RES, "seed", f"ingredients-{i}.txt") for i in (1, 2)]
UA = {"User-Agent": "sotdam-import/1.0"}
FIELDS = ("code,product_name,product_name_ko,product_name_en,generic_name_ko,brands,quantity,product_quantity,categories_tags,"
          "ingredients_text_ko,ingredients_text,ingredients_text_en,allergens_tags,traces_tags,nutriments,nutriscore_grade,nova_group,last_modified_t")
# 공식 검색 서버(search-a-licious). 예전 /api/v2/search 는 익명이면 10쪽 뒤로 401을 돌려준다.
URL = "https://search.openfoodfacts.org/search?q=countries:%22en:south-korea%22&page_size=100&page={p}&sort_by=code"


def normalize(h: dict) -> dict:
    """검색 서버 응답 → 예전 API 모양(이름이 다른 필드만 맞춘다)"""
    p = dict(h)
    p["categories_tags"] = h.get("categories") or h.get("categories_tags") or []
    p["allergens_tags"] = h.get("allergens") or h.get("allergens_tags") or []
    p["traces_tags"] = h.get("traces") or h.get("traces_tags") or []
    b = h.get("brands")
    if isinstance(b, list):
        p["brands"] = ", ".join(re.sub(r"^[a-z]{2}:", "", x) for x in b)
    return p
NUTR = {"kcal": "energy-kcal_100g", "carbs": "carbohydrates_100g", "sugars": "sugars_100g", "protein": "proteins_100g", "fat": "fat_100g",
        "saturatedFat": "saturated-fat_100g", "fiber": "fiber_100g", "sodiumMg": "sodium_100g", "salt": "salt_100g"}
# Open Food Facts 알레르기 태그 → 식약처 표시 대상(cook 재료 사전의 알레르기 코드와 같은 이름)
# 하나로 정해지지 않는 태그(생선·견과·갑각류 전체, 참깨 등)는 넣지 않고 allergenTags 원문으로만 남긴다.
ALLERGEN = {"en:milk": "MILK", "en:eggs": "EGG", "en:gluten": "WHEAT", "en:soybeans": "SOY", "en:peanuts": "PEANUT",
            "en:molluscs": "SHELLFISH", "en:sulphur-dioxide-and-sulphites": "SULFITE", "en:buckwheat": "BUCKWHEAT",
            "en:peach": "PEACH", "en:tomato": "TOMATO", "en:pork": "PORK", "en:beef": "BEEF", "en:chicken": "CHICKEN"}


NOT_PLAIN = ["맛", "초코", "초콜", "딸기", "바나나", "커피", "아이스", "바", "밥", "카레", "소스", "스낵", "과자", "쿠키", "칩", "젤리", "사탕", "음료",
             "라면", "면", "땅콩", "소시지", "볶음", "도시락", "케이크", "빵", "붐", "스무디", "드링크"]


def get(url: str) -> dict:
    err = ""
    for attempt in range(5):
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read().decode("utf-8"))
        except Exception as e:  # noqa
            err = str(e)
            time.sleep(15 + attempt * 20)
    raise RuntimeError(f"{url}: {err}")


def norm(s: str) -> str:
    return re.sub(r"[\s·,()\[\]/_-]+", "", (s or "").lower())


def dictionary() -> list[tuple[str, list[str], list[str]]]:
    """(slug, 한국어 이름·별칭, 영어 별칭)"""
    out = []
    for path in SEEDS:
        for line in open(path, encoding="utf-8"):
            if not line.strip() or line.startswith("#"):
                continue
            cols = [c.strip() for c in line.split("|")]
            slug, name, aliases = cols[0], cols[1], cols[9] if len(cols) > 9 else ""
            al = dict(part.split("=", 1) for part in aliases.split(";") if "=" in part)
            ko = [name] + [x.strip() for x in al.get("ko", "").split(",") if x.strip()]
            en = [x.strip() for x in al.get("en", "").split(",") if x.strip()]
            out.append((slug, ko, en))
    return out


def link(p: dict, dic) -> tuple[str | None, str | None]:
    """제품 → 재료 slug. 카테고리 태그(영어) 끝말이 재료 영어 별칭과 같으면 먼저, 없으면 한국어 제품명이 재료 이름으로 끝날 때."""
    cats = [c.split(":", 1)[-1].replace("-", " ") for c in (p.get("categories_tags") or []) if c.startswith("en:")]
    # 가장 구체적인 분류 하나만 본다(위 분류로 올라가면 라면·우동이 '파스타'로 묶이는 식으로 틀린다)
    for cat in cats[-1:]:
        c = norm(cat)
        for slug, _, en in dic:
            for a in en:
                a2 = norm(a)
                if len(a2) >= 3 and (c == a2 or c == a2 + "s" or c == a2 + "es"):
                    return slug, "category"
    if cats:  # 분류가 있는데 맞는 재료가 없으면 이름으로 억지로 잇지 않는다
        return None, None
    name = norm(re.sub(r"\([^)]*\)|\[[^\]]*\]", "", p.get("name") or ""))  # 괄호 속 맛·용량은 빼고
    best = None
    for slug, ko, _ in dic:
        for a in ko:
            a2 = norm(a)
            # 맛을 낸 제품·다른 음식 이름(초코우유·땅콩버터·레몬 아이스바·치킨카레밥)은 그 재료가 아니다
            if any(w in name and w not in a2 for w in NOT_PLAIN):
                continue
            if len(a2) >= 2 and re.fullmatch(r"[가-힣]+", a2) and name.endswith(a2) and (best is None or len(a2) > best[1]):
                best = (slug, len(a2))
    return (best[0], "name") if best else (None, None)


def clean(p: dict, dic) -> dict | None:
    code = re.sub(r"\D", "", p.get("code") or "")
    name = (p.get("product_name_ko") or p.get("generic_name_ko") or p.get("product_name") or p.get("product_name_en") or "").strip()
    if len(code) < 8 or not name:
        return None
    n = p.get("nutriments") or {}
    per100 = {}
    for k, f in NUTR.items():
        v = n.get(f)
        if isinstance(v, (int, float)) and v >= 0:
            per100[k] = round(v * 1000, 1) if k == "sodiumMg" else round(float(v), 2)
    if "sodiumMg" not in per100 and "salt" in per100:
        per100["sodiumMg"] = round(per100["salt"] * 400, 1)
    per100.pop("salt", None)
    if per100.get("kcal", 0) > 950:
        per100.pop("kcal")
    q = p.get("product_quantity")
    try:
        net = float(q) if q not in (None, "") else None
    except (TypeError, ValueError):
        net = None
    rec = {"barcode": code, "name": name[:200], "nameEn": (p.get("product_name_en") or (p.get("product_name") if p.get("product_name") != name else "") or "").strip()[:200] or None,
           "brand": ((p.get("brands") or "").split(",")[0].strip() or None), "quantity": (p.get("quantity") or "").strip()[:60] or None,
           "netGrams": round(net, 1) if net and 0 < net < 100000 else None,
           "categories": [c for c in (p.get("categories_tags") or []) if c.startswith("en:")][:12],
           "ingredientsText": ((p.get("ingredients_text_ko") or p.get("ingredients_text") or "").strip()[:2000] or None),
           "allergens": sorted({ALLERGEN[a] for a in (p.get("allergens_tags") or []) if a in ALLERGEN}),
           "traces": sorted({ALLERGEN[a] for a in (p.get("traces_tags") or []) if a in ALLERGEN}),
           "allergenTags": sorted({a.split(":", 1)[-1] for a in (p.get("allergens_tags") or []) + (p.get("traces_tags") or []) if a.startswith("en:")}),
           "per100g": per100 or None, "nutriscore": (p.get("nutriscore_grade") if p.get("nutriscore_grade") in list("abcde") else None),
           "nova": p.get("nova_group") if p.get("nova_group") in (1, 2, 3, 4) else None,
           "lastModified": datetime.fromtimestamp(p["last_modified_t"], timezone.utc).strftime("%Y-%m-%d") if p.get("last_modified_t") else None}
    slug, how = link({"name": name, "categories_tags": p.get("categories_tags")}, dic)
    rec["ingredientSlug"], rec["linkedBy"] = slug, how
    return rec


def relink() -> None:
    """--relink: 받아 둔 파일의 재료 연결만 다시(내려받지 않음)"""
    dic = dictionary()
    doc = json.load(open(OUT, encoding="utf-8"))
    for r in doc["products"]:
        r["ingredientSlug"], r["linkedBy"] = link({"name": r["name"], "categories_tags": r["categories"]}, dic)
    write(doc, doc["products"])


def write(doc: dict, recs: list) -> None:
    doc["count"], doc["linked"], doc["products"] = len(recs), sum(1 for r in recs if r["ingredientSlug"]), recs
    head = json.dumps({k: v for k, v in doc.items() if k != "products"}, ensure_ascii=False, indent=1)[:-2]
    text = head + ',\n "products": [\n' + ",\n".join("  " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in recs) + "\n ]\n}\n"
    json.loads(text)
    open(OUT, "w", encoding="utf-8", newline="\n").write(text)
    print("done", len(recs), "linked", doc["linked"], "->", OUT)


def main() -> None:
    if "--relink" in sys.argv:
        return relink()
    dic = dictionary()
    first = get(URL.format(p=1))
    total = int(first.get("count") or 0)
    pages = int(first.get("page_count") or (total + 99) // 100)
    raw = [normalize(h) for h in first.get("hits") or []]
    print("products", total, "pages", pages, flush=True)
    for p in range(2, pages + 1):
        time.sleep(3)
        raw += [normalize(h) for h in get(URL.format(p=p)).get("hits") or []]
        print("page", p, "/", pages, len(raw), flush=True)
    if len(raw) < total * 0.98:
        raise RuntimeError(f"{total}개 중 {len(raw)}개만 받았어요")
    byc = {}
    for p in raw:
        r = clean(p, dic)
        if r:
            byc[r["barcode"]] = r
    recs = [byc[k] for k in sorted(byc)]
    doc = {"format": 1, "source": {"name": "Open Food Facts", "url": "https://world.openfoodfacts.org/",
                                   "license": "Open Database License(ODbL) 1.0 · 개별 항목 Database Contents License(DbCL) 1.0",
                                   "attribution": "제품 정보: Open Food Facts 기여자(openfoodfacts.org), ODbL 1.0",
                                   "fetchedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d")},
           "count": 0, "linked": 0, "products": []}
    write(doc, recs)


if __name__ == "__main__":
    main()
