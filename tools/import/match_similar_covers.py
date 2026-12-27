"""요리 종류 사진(fill_covers.json 의 how=type · type-hold) 대신, 이미 저장소에 있는 '같은 요리' 참고 사진 가운데 가장 비슷한 요리의 사진을 고른다.

종류 사진은 위키미디어 분류에서 그냥 골라 와서 가게 간판 · 빈 냄비 · 진열대처럼 음식이 아닌 것이 섞인다.
고르는 기준: 이름 · 주재료 · 첫 재료 · 요리 종류(dish_type) · 코스 · 나라가 가까운 순. 한 사진에 몰리지 않게 이미 많이 쓴 사진은 조금 낮춘다.
네트워크를 쓰지 않는다. 결과: extra/similar_covers.json {originalId: 사진을 빌려 올 레시피의 originalId}. add_extra_sources.py 의 apply_similar 가 사진과 저작자 · 라이선스를 함께 옮긴다.
눈으로 보고 뺀 사진(간판 · 사람 · 포장 · 밭 …)은 extra/similar_block.json(파일 이름 목록)에 적는다. 그 사진을 대표 사진으로 쓰던 레시피도 비슷한 요리 사진으로 바뀐다.
사용: python tools/import/match_similar_covers.py [--new]  → 이어서 add_extra_sources.py
"""
import collections
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_fill_covers as F  # noqa: E402

OUT = os.path.join(F.EXTRA, "similar_covers.json")
BLOCK = os.path.join(F.EXTRA, "similar_block.json")
COMMON = re.compile(r"소금|설탕|후추|후춧|^물$|식용유|기름|오일|간장|식초|전분|밀가루|마늘|생강|참깨|이스트|베이킹|바닐라|버터|맛술|향신료|육수")

# 셈으로는 어색한 짝만 직접 고른다: 레시피 이름 → 사진을 빌려 올 레시피 이름(괄호 앞)
PICK = {"파기름 쏘가리찜": "탕추리위", "호피 돼지 앞다리찜": "돼지족 생강 식초 조림", "두반장 게찜": "해물탕", "홈메이드 치즈": "코티지 치즈 달걀 스크램블"}


def bare(title: str) -> str:
    return re.sub(r"\([^)]*\)|\s\d+$", "", title or "").strip() or title


def grams2(t: str) -> set[str]:
    t = re.sub(r"[\s·,]", "", t)
    return {t[i:i + 2] for i in range(len(t) - 1)}


def main_foods(r: dict) -> set[str]:
    out = set()
    for i in r["ingredients"]:
        n = re.sub(r"\([^)]*\)", "", i["name"]).strip()
        if n and not COMMON.search(n):
            out.add(n.split()[-1])
    return out


def features(r: dict) -> tuple:
    b = bare(r["title"])
    foods = main_foods(r)
    first = next((w for w in (re.sub(r"\([^)]*\)", "", i["name"]).strip().split()[-1:] for i in r["ingredients"]) if w and w[0] in foods), [""])[0]
    return grams2(b), b.split()[-1], foods, r.get("country"), r.get("course"), F.dish_type(r), first


def score(a: tuple, b: tuple) -> float:
    jac = lambda x, y: len(x & y) / len(x | y) if x | y else 0.0  # noqa: E731
    s = 3 * jac(a[0], b[0]) + 2 * jac(a[2], b[2])
    return s + (0.8 if a[1] == b[1] else 0) + (0.35 if a[3] == b[3] else 0) + (0.9 if a[4] == b[4] else 0) \
        + (1.2 if a[5] == b[5] else 0) + (0.5 if a[6] and a[6] in b[2] else 0)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    rs = json.load(open(F.PUBLIC, encoding="utf-8"))["recipes"]
    fill = json.load(open(os.path.join(F.EXTRA, "fill_covers.json"), encoding="utf-8"))
    block = set(json.load(open(BLOCK, encoding="utf-8"))) if os.path.isfile(BLOCK) else set()
    pool, feats = [], {}
    for r in rs:
        c = r.get("coverCredit") or {}
        if c.get("match") != "SAME" or c.get("site") != "Wikimedia Commons" or r["cover"].split("/")[-1] in block:
            continue
        feats[r["originalId"]] = features(r)
        pool.append((r["originalId"], r["cover"]))
    by_name = {bare(r["title"]): (r["originalId"], r["cover"]) for r in rs if r["originalId"] in feats}
    before = json.load(open(OUT, encoding="utf-8")) if os.path.isfile(OUT) else {}
    used, out = collections.Counter(), {}
    if "--new" in sys.argv:  # 새 레시피만 고르고, 전에 고른 짝은 그대로 둔다
        out = dict(before)  # 빌려 온 레시피가 공개 목록에서 빠졌어도 사진은 그대로 쓸 수 있다
        cover = dict(pool)
        used.update(cover[v] for v in out.values() if v in cover)
    for r in sorted(rs, key=lambda r: r["originalId"]):
        # 종류 사진을 쓰던 것 · 뺀 사진을 쓰던 것(apply_commons 가 뗀다) · 전에 여기서 고른 것
        if not ((fill.get(r["originalId"]) or {}).get("how") in ("type", "type-hold") or r["originalId"] in before
                or not r.get("cover") or r["cover"].split("/")[-1] in block):
            continue
        if r["originalId"] in out:
            continue
        a = features(r)
        best = by_name.get(PICK.get(r["title"])) or max(pool, key=lambda x: (score(a, feats[x[0]]) - 0.03 * used[x[1]], x[0]))
        used[best[1]] += 1
        out[r["originalId"]] = best[0]
    json.dump(out, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("비슷한 요리 사진", len(out), "· 쓴 사진", len(used), "· 가장 많이 쓴 횟수", max(used.values(), default=0))


if __name__ == "__main__":
    main()
