"""농진청 '이달의 식재료' 식재료 정보 → 재료 고르는 법 안내 파일.

python -I tools/import/build_ingredient_guides.py
입력: tools/import/extra/rda_month.json (fetch_rda_month.py 결과)
출력: apps/api/src/main/resources/import/ingredient-guides.json

- 고르는 법(구입 요령)·손질과 보관·먹는 법·제철 달·짧은 소개만 쓴다.
- '영양 성분 효능'·'관련 연구'는 건강 주장이 섞여 있어 넣지 않는다.
"""
import html as H
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "extra", "rda_month.json")
OUT = os.path.join(HERE, "..", "..", "apps", "api", "src", "main", "resources", "import", "ingredient-guides.json")
# 건강·질병을 말하는 문장은 빼 둔다(손질·구입 안내에 섞여 있을 때가 있다)
CLAIM = re.compile(r"예방|치료|암\b|항암|질환|질병|효능|효과가|면역|혈압|혈당|콜레스테롤|해독|다이어트|성인병|동의보감|본초강목|함량이[^.]*배|영양이 풍부|영양 손실")
# 요리 이름이라 재료 이름과 맞추지 않을 것(정확히 같은 재료 이름일 때만 붙는다)
DISH_LIKE = {"장아찌", "만두", "동치미", "파김치", "가래떡", "건과일", "견과류", "오곡", "묵은나물", "새싹", "식용꽃"}


def bullets(text: str | None, limit: int = 6, max_len: int = 220) -> list[str]:
    if not text:
        return []
    t = re.sub(r"\s+", " ", H.unescape(text)).strip()
    out = []
    # 소제목(보관법·손질법 등)은 칸 이름이 이미 있으니 지우고, 새 항목으로 끊는다
    t = re.sub(r"\(?잘먹고 잘사는 법\)?", "", t)
    t = re.sub(r"(보관법|손질법|구입요령|구입 요령|품종특성|선택법)\s*[-:]\s*", "■", t)
    for part in re.split(r"[■◼▪●]|(?:^|\s|(?<=[.다음함됨]))-\s*(?=[가-힣A-Za-z0-9‘'(<])", t):
        s = part.strip(" .,·")
        if len(s) < 6 or CLAIM.search(s):
            continue
        # 소제목만 있는 줄(예: '보관법', '품종특성')은 다음 줄과 붙인다
        if len(s) <= 8 and not re.search(r"[다요음함]$", s):
            out.append(s + ":")
            continue
        if out and out[-1].endswith(":"):
            out[-1] = out[-1] + " " + s
        else:
            out.append(s)
    out = [x if len(x) <= max_len else x[:max_len].rsplit(" ", 1)[0] + "…" for x in out if not x.endswith(":")]
    return out[:limit]


CHOOSE_CUE = re.compile(r"고르|골라|신선|구입|구매|선택|좋다|좋은|피하|피한|확인|살펴|단단|윤기|무거운|탄력|선명")
BREED = re.compile(r"^(품종특성|재래종|도입종)|원산|품종으로|형태적 특징|사육|육성|개발한 품종|등록됨")


def choose_only(items: list[str]) -> list[str]:
    return [x for x in items if CHOOSE_CUE.search(x) and not BREED.search(x)]


def names_of(raw: str) -> tuple[str, list[str]]:
    name = raw.strip()
    base = re.sub(r"\(.*?\)", "", name).strip()
    alias = [a.strip() for a in re.split(r"[/·]", base) if a.strip()]
    if "(" in name:  # '당면(전분식품)' → 당면, '돼지고기(수제 소시지)' → 수제 소시지
        inner = re.search(r"\((.*?)\)", name).group(1).strip()
        if inner and inner not in ("전분식품",):
            alias = [inner] if "소시지" in inner else alias
    return name, alias


def main() -> int:
    raw = json.load(open(SRC, encoding="utf-8"))
    foods = raw["foods"]
    # 농진청이 달마다 추천한 레시피(공개 레시피 originalId → 달) — 제철 화면 '농진청 이달의 레시피'
    month_recipes = {f"KR-RDA-MONTH-{int(r['recipeSn']):04d}": r.get("months") or [] for r in raw.get("recipes", []) if r.get("months")}
    guides = []
    for f in foods:
        s = (f.get("detail") or {}).get("stdInfo") or {}
        n = (f.get("detail") or {}).get("ntkInfo") or {}
        name, alias = names_of(f["name"])
        g = {
            "id": int(f["fdmtSn"]),
            "name": re.sub(r"\s+", " ", name),
            "match": alias,
            "exactOnly": any(len(a) <= 1 for a in alias) or any(a in DISH_LIKE for a in alias),
            "months": f.get("months") or [],
            "choose": choose_only(bullets(s.get("prchCheatDtl"), 20))[:4],
            "prep": [x for x in bullets(s.get("cstdyMthDtl"), 12) if not BREED.search(x)][:4],
            "eat": bullets(n.get("ntkMthDtl"), 3),
        }
        if g["choose"] or g["prep"] or g["eat"]:
            guides.append(g)
    doc = {
        "source": {
            "name": "농촌진흥청 국립식량과학원 농식품 이달의 식재료",
            "url": "https://www.data.go.kr/data/15168024/openapi.do",
            "license": "공공데이터 이용허락범위 제한 없음(출처 표시)",
            "attribution": "농촌진흥청 국립식량과학원 「농식품 이달의 식재료」 오픈API, 공공데이터포털(data.go.kr/data/15168024)을 솥담이 줄여 정리함",
        },
        "guides": sorted(guides, key=lambda g: g["id"]),
        "monthRecipes": month_recipes,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(doc, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("guides", len(guides), "of", len(foods), "exactOnly", sum(g["exactOnly"] for g in guides))
    return 0


if __name__ == "__main__":
    sys.exit(main())
