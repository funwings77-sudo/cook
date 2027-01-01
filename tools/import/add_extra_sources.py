#!/usr/bin/env python3
"""
공개 레시피 파일(public-recipes.json)에 추가 출처를 합친다. prepare_public_recipes.py 다음에 돌린다.
    python -I tools/import/add_extra_sources.py
입력(tools/import/extra/, 원본에서 뽑아 저장소에 둔 사실 정보):
- kfi_rice.json            한식진흥원 「한식 정밀레시피(밥류)」 30건(HWPX → 표 추출) — 공공누리 제1유형(출처표시)
- eat_school_meals.csv     aT 학교급식전자조달시스템 「공공급식 요리별 요리방법 및 1인당 제공량」 64건 — 이용허락범위 제한 없음
                           (재료·순서가 없는 팁 자료라 레시피로 만들지 않고, 같은 이름의 레시피에 '급식 팁'·1인 제공량·급식 메뉴 테마를 붙인다)
- maff_ko.json             일본 농림수산성 「うちの郷土料理」 한국어 정리본 — 公共データ利用規約 第1.0版(PDL1.0), 출처·가공 표시
- mafra_recipe.json        농림수산식품교육문화정보원 레시피 기본·재료·과정정보(fetch_mafra_recipe.py) — 이용허락범위 제한 없음.
                           이미 있는 레시피와 이름이 같으면 뺀다.
결과: public-recipes.json 의 sources·summary·recipes 에 KFI·MAFF 를 넣고(다시 돌려도 같은 결과), 급식 팁을 붙인다.
사진은 쓰지 않는다(일본 자료 사진은 제3자 권리가 섞여 있음).
"""
from __future__ import annotations
import csv
import html as H
import json
import os
import re
import sys
from collections import OrderedDict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import prepare_public_recipes as P  # noqa: E402
import rights  # noqa: E402

EXTRA = os.path.join(HERE, "extra")
OUT = P.OUT_JSON
EAT_TIP = "급식 팁(aT): "
EAT_SERVE = "급식 1인 제공량(aT): "

KFI = OrderedDict([("key", "KFI"), ("kind", "PUBLIC_DATA"), ("name", "한식진흥원 한식 정밀레시피(밥류)"),
                   ("url", "https://www.data.go.kr/data/15142529/fileData.do"), ("license", "공공누리 제1유형(출처표시)"),
                   ("attribution", "한식진흥원 「한식 정밀레시피(밥류)」, 공공데이터포털(data.go.kr/data/15142529) — 공공누리 제1유형")])
EAT = OrderedDict([("key", "EAT"), ("kind", "PUBLIC_DATA"), ("name", "aT 공공급식 요리별 요리방법 및 1인당 제공량"),
                   ("url", "https://www.data.go.kr/data/15117929/fileData.do"), ("license", "공공데이터 이용허락범위 제한 없음(출처 표시)"),
                   ("attribution", "한국농수산식품유통공사 학교급식전자조달시스템(eaT) 「공공급식 요리별 요리방법 및 1인당 제공량」, 공공데이터포털(data.go.kr/data/15117929)")])
MAFF = OrderedDict([("key", "MAFF"), ("kind", "PUBLIC_DATA"), ("name", "農林水産省 うちの郷土料理"),
                    ("url", "https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/index.html"),
                    ("license", "公共データ利用規約 第1.0版(PDL1.0) · 출처표시 · 가공 표시"),
                    ("attribution", "출처: 農林水産省「うちの郷土料理」(https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/)를 솥담이 한국어로 옮기고 정리(가공)함")])
RDA = OrderedDict([("key", "RDA"), ("kind", "PUBLIC_DATA"), ("name", "농촌진흥청 국립식량과학원 농식품 이달의 식재료"),
                   ("url", "https://www.data.go.kr/data/15168024/openapi.do"), ("license", "공공데이터 이용허락범위 제한 없음(출처 표시)"),
                   ("attribution", "농촌진흥청 국립식량과학원 「농식품 이달의 식재료」 오픈API(레시피·사진), 공공데이터포털(data.go.kr/data/15168024)")])
MAFRA = OrderedDict([("key", "MAFRA"), ("kind", "PUBLIC_DATA"), ("name", "농림수산식품교육문화정보원 레시피 기본·재료·과정정보"),
                     ("url", "https://www.data.go.kr/data/15057205/openapi.do"), ("license", "공공데이터 이용허락범위 제한 없음(출처 표시)"),
                     ("attribution", "농림수산식품교육문화정보원 「레시피 기본정보·재료정보·과정정보」 오픈API, 농식품 공공데이터 포털(data.mafra.go.kr) / 공공데이터포털(data.go.kr/data/15057205·15058981·15056535)")])
WIKIBOOKS = OrderedDict([("key", "WIKIBOOKS"), ("kind", "OPEN_LICENSE"), ("name", "Wikibooks Cookbook"),
                         ("url", "https://en.wikibooks.org/wiki/Cookbook:Table_of_Contents"),
                         ("license", "CC BY-SA 4.0 — 솥담이 옮긴 이 레시피도 CC BY-SA 4.0으로 누구나 쓸 수 있어요"),
                         ("attribution", "Wikibooks Cookbook 기여자(en.wikibooks.org), CC BY-SA 4.0 — 솥담이 한국어로 옮기고 정리함(가공)")])
USDA = OrderedDict([("key", "USDA"), ("kind", "PUBLIC_DOMAIN"), ("name", "USDA MyPlate Kitchen"),
                    ("url", "https://www.myplate.gov/myplate-kitchen/recipes"),
                    ("license", "미국 연방정부 저작물 — 퍼블릭 도메인(17 U.S.C. §105)"),
                    ("attribution", "미국 농무부(USDA) MyPlate Kitchen 레시피(myplate.gov, 2026-01 폐쇄 — Internet Archive 보관본)를 솥담이 한국어로 옮김. USDA가 솥담을 보증하지 않아요.")])
MAFF_TRAD = OrderedDict([("key", "MAFF_TRAD"), ("kind", "PUBLIC_DATA"), ("name", "農林水産省 にっぽん伝統食図鑑"),
                         ("url", "https://www.maff.go.jp/j/keikaku/syokubunka/traditional-foods/"),
                         ("license", "公共データ利用規約 第1.0版(PDL1.0) · 출처표시 · 가공 표시"),
                         ("attribution", "출처: 農林水産省「にっぽん伝統食図鑑」(https://www.maff.go.jp/j/keikaku/syokubunka/traditional-foods/)를 솥담이 한국어로 옮기고 정리(가공)함. 농림수산성이 만든 것이 아니에요.")])
CJCB = OrderedDict([("key", "CJCB"), ("kind", "PUBLIC_DOMAIN"), ("name", "Chinese-Japanese Cook Book (1914)"),
                    ("url", "https://archive.org/details/chinesejapanesec00boss_1"),
                    ("license", "퍼블릭 도메인(1914년 미국 출판, 저자 사망 후 보호기간 만료)"),
                    ("attribution", "Sara Bosse · Onoto Watanna 『Chinese-Japanese Cook Book』(Rand McNally, 1914) 일본 요리편, Internet Archive(University of Alberta Library 스캔)를 솥담이 한국어로 옮기고 정리함")])
NHLBI = OrderedDict([("key", "NHLBI"), ("kind", "PUBLIC_DOMAIN"), ("name", "NHLBI Healthy Eating Recipes (Keep the Beat™)"),
                     ("url", "https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes"),
                     ("license", "미국 연방정부 저작물 — 퍼블릭 도메인(17 U.S.C. §105) · 지정 출처 문구 표기"),
                     ("attribution", "Recipe courtesy of Keep the Beat™, National Heart, Lung, and Blood Institute. — 미 국립심장폐혈액연구소(NHLBI) 레시피를 솥담이 한국어로 옮김. NHLBI가 솥담을 보증하지 않아요.")])
BOSTON = OrderedDict([("key", "BOSTON1910"), ("kind", "PUBLIC_DOMAIN"), ("name", "The Boston Cooking-School Cook Book (1910)"),
                      ("url", "https://www.gutenberg.org/ebooks/65061"),
                      ("license", "퍼블릭 도메인(1910년 미국 출판, 저자 1915년 사망 — 보호기간 만료)"),
                      ("attribution", "Fannie Merritt Farmer 『The Boston Cooking-School Cook Book』(Little, Brown, 1910년판)을 솥담이 한국어로 옮기고 오늘의 계량·오븐 온도로 정리함")])
MAFF_PREF_KO = {
    "hokkaido": "홋카이도", "aomori": "아오모리현", "iwate": "이와테현", "miyagi": "미야기현", "akita": "아키타현", "yamagata": "야마가타현",
    "fukushima": "후쿠시마현", "ibaraki": "이바라키현", "tochigi": "도치기현", "gunma": "군마현", "saitama": "사이타마현", "chiba": "지바현",
    "tokyo": "도쿄도", "kanagawa": "가나가와현", "niigata": "니가타현", "toyama": "도야마현", "ishikawa": "이시카와현", "fukui": "후쿠이현",
    "yamanasi": "야마나시현", "nagano": "나가노현", "gifu": "기후현", "shizuoka": "시즈오카현", "aichi": "아이치현", "mie": "미에현",
    "shiga": "시가현", "kyoto": "교토부", "osaka": "오사카부", "hyogo": "효고현", "nara": "나라현", "wakayama": "와카야마현",
    "tottori": "돗토리현", "shimane": "시마네현", "okayama": "오카야마현", "hiroshima": "히로시마현", "yamaguchi": "야마구치현",
    "tokushima": "도쿠시마현", "kagawa": "가가와현", "ehime": "에히메현", "kochi": "고치현", "fukuoka": "후쿠오카현", "saga": "사가현",
    "nagasaki": "나가사키현", "kumamoto": "구마모토현", "oita": "오이타현", "miyazaki": "미야자키현", "kagoshima": "가고시마현", "okinawa": "오키나와현",
}
SAUCE_LINE = re.compile(r"^\s*([가-힣A-Za-z ()·/]{1,24}?)\s*:\s*(.+)$")
AMOUNT_TAIL = re.compile(r"^(.*?[가-힣A-Za-z)])\s*((?:약\s*)?[\d./½⅓⅔¼¾]+.*|약간|적당량|조금)$")


def finish(rec: dict, meta: dict, original_language: str = "ko", original_id: str | None = None, url: str | None = None) -> dict:
    rec["source"] = OrderedDict([("kind", meta["kind"]), ("name", meta["name"]), ("url", url or meta["url"]), ("license", meta["license"]),
                                 ("attribution", meta["attribution"]), ("originalId", original_id or rec["originalId"]),
                                 ("originalLanguage", original_language)])
    rec.pop("hash", None)
    rec["hash"] = P.content_hash(rec)
    return rec


def sauce_items(line: str, group: str) -> list[dict]:
    out = []
    for part in P.split_depth0(line, ","):
        part = part.strip().rstrip(".")
        if not part:
            continue
        m = AMOUNT_TAIL.match(part)
        name, amt = (m.group(1).strip(), m.group(2).strip()) if m else (part, "")
        if not re.search(r"[가-힣A-Za-z]", name) or len(name) > 40 or name.count("(") != name.count(")"):
            continue
        g = P.grams_of(name, amt) if amt else None
        out.append({"name": name, "amount": amt or None, "grams": g, "note": None, "group": group})
    return out


def kfi_records() -> list[dict]:
    data = json.load(open(os.path.join(EXTRA, "kfi_rice.json"), encoding="utf-8"))
    recs = []
    for d in data:
        ings = []
        for i in d["ingredients"]:
            try:
                g = float(i["g"])
            except (TypeError, ValueError):
                g = None
            note = "; ".join(x for x in [i.get("prep"), ("원산지 " + i["origin"]) if i.get("origin") not in (None, "", "-") else None,
                                         ("등급 " + i["grade"]) if i.get("grade") not in (None, "", "-") else None,
                                         ("부위 " + i["part"]) if i.get("part") not in (None, "", "-") else None] if x and x != "-")
            ings.append({"name": i["name"].replace("\n", " ").strip(), "amount": f"{i['g']}g" if g else None, "grams": g,
                         "note": note[:120] or None, "group": i.get("group") or "주재료"})
        steps = []
        for st in d["stages"]:
            label = re.sub(r"\s+", " ", (st["stage"] or "").replace("(1인 기준)", "(1인분)")).strip()
            sentences = []
            for s in st["steps"]:
                for ln in s["text"].split("\n"):
                    m = SAUCE_LINE.match(ln)
                    if m and re.search(r"\d", m.group(2)) and "," in m.group(2) or (m and re.search(r"\d\s*(g|큰술|작은술|컵|ml)", m.group(2))):
                        group = m.group(1).strip()
                        # 표에 없는 양념 묶음만 단계 글에서 재료로 꺼낸다(표에 있으면 표의 g 값이 정확)
                        if not any(norm(x["group"]) == norm(group) for x in ings):
                            ings.extend(sauce_items(m.group(2), group))
                        sentences.append(f"({group}: {m.group(2).strip().rstrip(',')})")
                        continue
                    t = re.sub(r"^\s*\d+\s*[.)]\s*", "", ln).strip()
                    if t:
                        sentences.append(t)
            if not sentences:
                continue
            text = (label + " — " if label else "") + " ".join(sentences)
            step = {"text": P.clean_step(text)[:1800]}
            tm = P.step_timer(text)
            if tm:
                step["timerSeconds"] = tm
            steps.append(step)
        alltext = " ".join(s["text"] for s in steps)
        method = P.method_from_text(" ".join(s["text"] for s in steps if "담기" not in s["text"][:6]))
        minutes = P.estimate_minutes(method, steps, len(ings))
        title = d["title"]
        tips = ["인덕션 불 세기: 1단계 미약불 · 2 약불 · 3 약강불 · 4 중약불 · 5 중불 · 6 중강불 · 7 강약불 · 8 강불 · 9 최강불(원문 기준)"] if "단계" in alltext else []
        vessel = d.get("vessel")
        if vessel and len(vessel) >= 5:
            tips.append(f"원문 담음 그릇: {vessel[2]} {vessel[3]} {vessel[4]}, 높이 {vessel[0]}cm · 지름 {vessel[1]}cm")
        rec = OrderedDict([
            ("originalId", f"KR-KFI-RICE-{d['no']:02d}"), ("sourceKey", "KFI"), ("title", title),
            ("summary", f"한식진흥원이 재료를 g 단위로 계량해 만든 {title} 표준 레시피예요(4인분)."),
            ("country", "KR"), ("category", "COOKING"), ("course", "SOUP" if "국밥" in title else "RICE"), ("cookingMethod", method),
            ("level", P.level_of(len(ings), len(steps), minutes, method)), ("minutes", minutes), ("minutesEstimated", True),
            ("servings", 4), ("officialKcal", None), ("adultOnly", False), ("cover", None), ("ingredients", ings), ("steps", steps),
            ("tips", tips), ("region", None), ("themes", ["PRECISION"]),
        ])
        recs.append(finish(rec, KFI))
    return recs


def maff_records() -> list[dict]:
    path = os.path.join(EXTRA, "maff_ko.json")
    if not os.path.isfile(path):
        return []
    data = json.load(open(path, encoding="utf-8"))
    recs = []
    for d in data:
        if d.get("skip"):
            continue
        ings = []
        for i in d.get("ingredients") or []:
            name = (i.get("name") or "").strip()
            if not name:
                continue
            amt = (i.get("amount") or "").strip() or None
            ings.append({"name": name[:80], "amount": amt, "grams": P.grams_of(name, amt) if amt else None,
                         "note": (i.get("note") or None), "group": i.get("group") or None})
        steps = []
        for s in d.get("steps") or []:
            s = P.clean_step(s)
            if s:
                st = {"text": s}
                tm = P.step_timer(s)
                if tm:
                    st["timerSeconds"] = tm
                steps.append(st)
        if not ings or not steps:
            continue
        method = d.get("cookingMethod") if d.get("cookingMethod") in P.METHODS else P.method_from_text(" ".join(x["text"] for x in steps))
        minutes = P.estimate_minutes(method, steps, len(ings))
        course = d.get("course") if d.get("course") in P.COURSES else "MAIN"
        category = d.get("category") if d.get("category") in P.CATEGORIES else "COOKING"
        themes = ["LOCAL"] + (["FESTIVE"] if d.get("festive") else [])
        tips = [x for x in (d.get("tips") or []) if x][:6]
        rec = OrderedDict([
            ("originalId", "JP-MAFF-" + d["slug"]), ("sourceKey", "MAFF"), ("title", d["title_ko"][:160]),
            ("summary", (d.get("summary_ko") or "").strip()[:400] or None),
            ("country", "JP"), ("category", category), ("course", course), ("cookingMethod", method),
            ("level", P.level_of(len(ings), len(steps), minutes, method)), ("minutes", minutes), ("minutesEstimated", True),
            ("servings", d.get("servings") if isinstance(d.get("servings"), int) and 0 < d["servings"] <= 50 else 4),
            ("officialKcal", None), ("adultOnly", bool(d.get("adultOnly"))), ("cover", None), ("ingredients", ings), ("steps", steps),
            ("tips", tips), ("region", MAFF_PREF_KO.get(d.get("pref"), None)), ("themes", themes),
            ("original", OrderedDict([("language", "ja"), ("title", d.get("name_ja") or ""),
                                      ("ingredients", [((i.get("name") or "") + " " + (i.get("amount") or "")).strip() for i in d.get("ingredients_ja") or []]),
                                      ("steps", d.get("steps_ja") or [])])),
        ])
        provider = (d.get("recipeProvider") or "").strip()
        meta = dict(MAFF)
        if provider:
            meta["attribution"] = MAFF["attribution"] + f" · 원문 레시피 제공: {provider}"
        recs.append(finish(rec, meta, "ja", url=d.get("url")))
    return recs


SOTDAM_SCHOOL = OrderedDict([("key", "SOTDAM_SCHOOL"), ("kind", "SOTDAM"), ("name", "솥담 작성 레시피(급식 메뉴)"),
                             ("url", "https://www.data.go.kr/data/15117929/fileData.do"), ("license", "레시피 본문: 솥담 작성 · 급식 팁: 공공데이터 이용허락범위 제한 없음"),
                             ("attribution", "레시피: 솥담 작성. 급식 팁·1인 제공량·열량: " + EAT["attribution"])])
WIKIM = OrderedDict([("key", "WIKIM"), ("kind", "SOTDAM"), ("name", "세계김치연구소 김치 레시피(사실 정보를 솥담이 다시 씀)"),
                     ("url", "https://www.data.go.kr/data/15035943/fileData.do"),
                     ("license", "목록: 공공데이터 이용허락범위 제한 없음 · 재료·분량·순서(사실)를 바탕으로 솥담이 문장을 새로 씀"),
                     ("attribution", "참고: 한국식품연구원 부설 세계김치연구소 「김치콘텐츠통합플랫폼 레시피 목록」(data.go.kr/data/15035943), wikim.re.kr — 사진·원문 문장은 쓰지 않음")])
KR_REGION = [("전라", "전라도"), ("광주", "전라도"), ("경상", "경상도"), ("부산", "경상도"), ("대구", "경상도"), ("울산", "경상도"),
             ("강원", "강원도"), ("충청", "충청도"), ("대전", "충청도"), ("세종", "충청도"), ("경기", "경기도"), ("인천", "경기도"),
             ("서울", "서울"), ("제주", "제주도"), ("평안", "평안도"), ("평양", "평안도"), ("함경", "함경도"), ("황해", "황해도"), ("개성", "황해도")]


def kr_region(text: str | None) -> str | None:
    for k, v in KR_REGION:
        if text and k in text:
            return v
    return None


def authored_records(fname: str, meta: dict, prefix: str, themes: list[str], url_of=None, region_of=None) -> list[dict]:
    path = os.path.join(EXTRA, fname)
    if not os.path.isfile(path):
        return []
    recs = []
    for idx, d in enumerate(json.load(open(path, encoding="utf-8"))):
        ings = []
        for i in d.get("ingredients") or []:
            name = (i.get("name") or "").strip()
            if not name or name.count("(") != name.count(")"):
                continue
            amt = (i.get("amount") or "").strip() or None
            g = P.grams_of(name, amt) if amt else None
            if g is not None and g >= 20000:  # 원문 오타(예: 찹쌀풀 500L)는 g으로 바꾸지 않는다
                g = None
            ings.append({"name": name[:80], "amount": amt, "grams": g, "note": None, "group": i.get("group") or None})
        steps = []
        for t in d.get("steps") or []:
            t = P.clean_step(t)
            if t:
                st = {"text": t}
                tm = P.step_timer(t)
                if tm:
                    st["timerSeconds"] = tm
                steps.append(st)
        if not ings or not steps:
            continue
        method = d.get("cookingMethod") if d.get("cookingMethod") in P.METHODS else P.method_from_text(" ".join(x["text"] for x in steps))
        minutes = P.estimate_minutes(method, steps, len(ings))
        key = str(d["key"])
        # 주소(slug)는 영문·숫자만 쓰므로 한글 열쇠는 차례 번호로
        rid = prefix + (key if re.fullmatch(r"[0-9A-Za-z-]+", key) else f"{idx + 1:03d}")
        rec = OrderedDict([
            ("originalId", rid), ("sourceKey", meta["key"]), ("title", d["title"][:160]), ("summary", (d.get("summary") or "").strip()[:400] or None),
            ("country", "KR"), ("category", d.get("category") if d.get("category") in P.CATEGORIES else "COOKING"),
            ("course", d.get("course") if d.get("course") in P.COURSES else "MAIN"), ("cookingMethod", method),
            ("level", P.level_of(len(ings), len(steps), minutes, method)), ("minutes", minutes), ("minutesEstimated", True),
            ("servings", d.get("servings") if isinstance(d.get("servings"), int) and 0 < d["servings"] <= 50 else 4),
            ("officialKcal", None), ("adultOnly", False), ("cover", None), ("ingredients", ings), ("steps", steps),
            ("tips", [x for x in (d.get("tips") or []) if x][:4]), ("region", region_of(d) if region_of else None), ("themes", list(themes)),
        ])
        recs.append(finish(rec, meta, "ko", url=url_of(d) if url_of else None))
    return recs


def norm(t: str) -> str:
    return re.sub(r"[\s·()]", "", t or "")


def apply_school(recipes: list[dict]) -> tuple[int, list[str]]:
    rows = list(csv.DictReader(open(os.path.join(EXTRA, "eat_school_meals.csv"), encoding="utf-8")))
    alias = {"순대국": "순댓국", "닭개장": "닭개장"}
    by_title: dict[str, list[dict]] = {}
    for r in recipes:
        by_title.setdefault(norm(r["title"]), []).append(r)
    # 다시 돌릴 때 예전 급식 팁·테마 지우기
    for r in recipes:
        r["tips"] = [x for x in (r.get("tips") or []) if not (x.startswith(EAT_TIP) or x.startswith(EAT_SERVE))]
        if r.get("themes"):
            r["themes"] = [x for x in r["themes"] if x != "SCHOOL"] or None
            if r["themes"] is None:
                r.pop("themes")
    matched, missing = 0, []
    for row in rows:
        name = row["요리명"].strip()
        targets = by_title.get(norm(name)) or by_title.get(norm(alias.get(name, name))) or []
        if not targets:  # 같은 요리의 변형(예: '돼지고기김치찌개'는 '김치찌개')에 — 이름이 그 요리 이름으로 끝나는 것 3개까지
            key = norm(alias.get(name, name))
            targets = sorted((r for r in recipes if norm(r["title"]).endswith(key) and r["country"] == "KR"),
                             key=lambda r: (len(r["title"]), r["originalId"]))[:3]
        if not targets:
            missing.append(name)
            continue
        matched += 1
        tip = re.sub(r"\s+", " ", row["요리방법"]).strip()
        for t in targets:
            t["tips"] = (t.get("tips") or []) + [EAT_TIP + tip, f"{EAT_SERVE}{row['1인량']}{row['1인단위']} · 약 {round(float(row['열량']))}kcal"]
            t["themes"] = sorted(set((t.get("themes") or []) + ["SCHOOL"]))
            if not t["source"]["attribution"].endswith(EAT["attribution"]):
                pass
    return matched, missing


def rda_split_steps(text: str) -> list[str]:
    t = re.sub(r"\s+", " ", text or "").strip()
    parts = re.split(r"(?:^|(?<=[.!?다요]))\s*\d{1,2}\s*\.\s+", " " + t)
    return [x.strip() for x in parts if x and x.strip()]


RDA_IMG = os.path.join(HERE, "..", "..", "apps", "api", "src", "main", "resources", "static", "seed", "public", "rda")


def rda_cover(sn: int) -> str | None:
    """농진청 공식 사진(fetch_rda_photos.py → webp_rda_photos.mjs 로 만든 WebP)이 있으면 그 주소"""
    name = f"{sn:04d}.webp"
    return f"/seed/public/rda/{name}" if os.path.isfile(os.path.join(RDA_IMG, name)) else None


RDA_STEP_DIR = os.path.join(P.OUT_IMG, "kr-rda-steps")  # fetch_rda_step_images.py 가 만든 조리 과정 사진 사본
_RDA_STEPS: dict | None = None
_RDA_PAIRS: dict = {}


def rda_step_images(sn: str, steps: list[dict]) -> int:
    """농진청 조리 과정 사진: 0번은 재료 사진, k번이 k단계. 눈으로 보고 정한 짝(rda_step_pairs.json: {recipeSn: {단계: 사진 번호}})이 먼저.
    짝이 없으면 사진 수(재료 사진 뺀)가 단계 수와 같을 때만 차례대로 붙인다(어긋나면 엉뚱한 단계에 붙는다)."""
    global _RDA_STEPS, _RDA_PAIRS
    if _RDA_STEPS is None:
        path = os.path.join(EXTRA, "rda_steps.json")
        _RDA_STEPS = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
        path = os.path.join(EXTRA, "rda_step_pairs.json")
        _RDA_PAIRS = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    total = _RDA_STEPS.get(sn)
    if not total:
        return 0
    pairs = _RDA_PAIRS.get(sn)
    if pairs is None:
        pairs = {str(k): k for k in range(1, len(steps) + 1)} if total - 1 == len(steps) else {}
    n = 0
    for k, st in enumerate(steps, 1):
        name = f"{sn}-{pairs.get(str(k))}.webp"
        if os.path.isfile(os.path.join(RDA_STEP_DIR, name)):
            st["image"] = "/seed/public/kr-rda-steps/" + name
            n += 1
    return n


def rda_records(existing_titles: set[str]) -> tuple[list[dict], int]:
    path = os.path.join(EXTRA, "rda_month.json")
    if not os.path.isfile(path):
        return [], 0
    data = json.load(open(path, encoding="utf-8"))["recipes"]
    recs, dup = [], 0
    for d in data:
        info = (d.get("detail") or {}).get("stdInfo") or {}
        title = re.sub(r"\s+", " ", info.get("recipeNm") or d["name"]).strip()
        if norm(title) in existing_titles:
            dup += 1
            continue
        ings, tip_extra = [], []
        matrl = re.sub(r"\s+", " ", H.unescape(info.get("matrlInfo") or "")).replace('"', "")
        sv = re.search(r"<\s*(\d+)\s*인분\s*기준\s*>", matrl)
        servings = int(sv.group(1)) if sv and 0 < int(sv.group(1)) <= 50 else None
        matrl = re.sub(r"<[^<>]{0,20}기준\s*>", " ", matrl)
        for block in re.split(r"▶", matrl):
            if not block.strip():
                continue
            m = re.match(r"\s*([^:：]{1,20}?)\s*[:：]\s*(.*)$", block)
            group, body = ((re.sub(r"\s+", "", m.group(1)) or "재료"), m.group(2)) if m else ("재료", block)
            for tipm in re.findall(r"\*?\s*TIP!?\s*([^,▶]+)", body):
                tip_extra.append("팁(농진청): " + tipm.strip().rstrip("."))
            body = re.sub(r"\*?\s*TIP!?\s*[^,▶]+", "", body)
            body = re.sub(r"\.\s+(?=[가-힣])", ", ", body)
            body = re.sub(r"\)\s*(?=[가-힣])", "), ", body)  # 쉼표가 빠진 '재료(양) 재료' 나누기
            for part in P.split_depth0(body, ","):
                part = part.strip().rstrip(".")
                if not part or not re.search(r"[가-힣A-Za-z]", part):
                    continue
                mm = re.match(r"^(.*?)\s*\(([^()]*[\d½⅓⅔¼¾⅛⅙⅕⅜⅝⅞⅖⅗⅘⅚][^()]*|약간|적당량|조금|적당히)\)(?:\s*\(\*?([^()]*)\))?\s*$", part)
                if mm:
                    name, amt = mm.group(1).strip(), mm.group(2).strip()
                else:
                    mt = AMOUNT_TAIL.match(part)
                    name, amt = (mt.group(1).strip(), mt.group(2).strip()) if mt else (part, "")
                if len(name) > 40 or not name:
                    continue
                g = P.grams_of(name, amt) if amt else None
                ings.append({"name": name, "amount": amt or None, "grams": g if g is None or g < 20000 else None, "note": None, "group": group})
        steps = []
        for st in rda_split_steps(info.get("ckngMthInfo")):
            step = {"text": P.clean_step(st)[:1800]}
            tm = P.step_timer(st)
            if tm:
                step["timerSeconds"] = tm
            steps.append(step)
        if not ings or not steps:
            continue
        rda_step_images(str(d["recipeSn"]), steps)
        tips = [re.sub(r"\s+", " ", x).strip() for x in re.split(r"(?:^|\s|(?<=[.다요]))-\s*(?=[가-힣A-Za-z0-9(])", info.get("grpMlsvApplc") or "") if x.strip()]
        tips = tip_extra[:2] + [("단체급식·응용(농진청): " + x)[:300] for x in tips][:5]
        months = d.get("months") or []
        if months:
            tips.append("농진청 추천 달: " + ", ".join(f"{m}월" for m in months))
        if servings is None:
            tips.append("원문에 몇 인분인지 적혀 있지 않아 2인분으로 두었어요.")
        method = P.method_from_text(" ".join(s["text"] for s in steps))
        minutes = P.estimate_minutes(method, steps, len(ings))
        rec = OrderedDict([
            ("originalId", f"KR-RDA-MONTH-{int(d['recipeSn']):04d}"), ("sourceKey", "RDA"), ("title", title),
            ("summary", f"농촌진흥청이 {', '.join(f'{m}월' for m in months)} 제철 식재료로 소개한 레시피예요." if months else "농촌진흥청이 소개한 제철 식재료 레시피예요."),
            ("country", "KR"), ("category", "COOKING"), ("course", P.course_other(title)), ("cookingMethod", method),
            ("level", P.level_of(len(ings), len(steps), minutes, method)), ("minutes", minutes), ("minutesEstimated", True),
            ("servings", servings or 2), ("officialKcal", None), ("adultOnly", False), ("cover", rda_cover(int(d["recipeSn"]))), ("ingredients", ings), ("steps", steps),
            ("tips", tips), ("region", None), ("themes", []),
        ])
        recs.append(finish(rec, RDA, url="https://www.data.go.kr/data/15168024/openapi.do"))
    return recs, dup


MAFRA_COUNTRY = {"한식": "KR", "중국": "CN", "일본": "JP", "이탈리아": "IT"}  # 서양·퓨전·동남아시아는 나라를 정할 수 없어 ZZ(기타)
MAFRA_COURSE = {"밥": "RICE", "국": "SOUP", "찌개/전골/스튜": "SOUP", "떡/한과": "DESSERT", "양념장": "SAUCE", "빵/과자": "BREAD", "음료": "DRINK"}
MAFRA_MAIN = {"만두/면류", "도시락/간식", "양식", "그라탕/리조또", "샌드위치/햄버거", "피자"}  # 제목으로 못 정하면 MAIN
MAFRA_LEVEL = {"초보환영": "EASY", "보통": "MEDIUM", "어려움": "CHALLENGE"}


def mafra_records(existing_titles: set[str]) -> tuple[list[dict], int, int]:
    """농식품 공공데이터 포털 레시피 3종(fetch_mafra_recipe.py → extra/mafra_recipe.json). 같은 이름이 이미 있으면 뺀다."""
    path = os.path.join(EXTRA, "mafra_recipe.json")
    if not os.path.isfile(path):
        return [], 0, 0
    data = json.load(open(path, encoding="utf-8"))["recipes"]
    recs, dup, skip = [], 0, 0
    for d in data:
        b = d["basic"]
        rid = int(b["RECIPE_ID"])
        title = re.sub(r"\s+", " ", b.get("RECIPE_NM_KO") or "").strip()
        if not title:
            skip += 1
            continue
        if norm(title) in existing_titles:
            dup += 1
            continue
        existing_titles.add(norm(title))
        ings = []
        for i in d["ingredients"]:
            name = re.sub(r"\s+", " ", i.get("IRDNT_NM") or "").strip()
            if not name or len(name) > 40 or name.count("(") != name.count(")"):
                continue
            amt = re.sub(r"\s+", " ", i.get("IRDNT_CPCTY") or "").strip()
            g = P.grams_of(name, amt) if amt else None
            ings.append({"name": name, "amount": amt or None, "grams": g if g is None or g < 20000 else None, "note": None,
                         "group": (i.get("IRDNT_TY_NM") or "").strip() or None})
        steps, tips = [], []
        for s in d["steps"]:
            text = P.clean_step(s.get("COOKING_DC"))
            if not text:
                continue
            step = {"text": text[:1800]}
            tm = P.step_timer(text)
            if tm:
                step["timerSeconds"] = tm
            steps.append(step)
            tip = P.clean_step(s.get("STEP_TIP"))
            if tip:
                tips.append(("팁: " + tip)[:300])
        if not ings or not steps:
            skip += 1
            continue
        ty = (b.get("TY_NM") or "").strip()
        guess = P.course_other(title)
        course = MAFRA_COURSE.get(ty) or ("MAIN" if ty in MAFRA_MAIN and guess == "SIDE" else guess)
        method = P.method_from_text(" ".join(s["text"] for s in steps))
        tm = re.fullmatch(r"\s*(\d+)\s*분\s*", b.get("COOKING_TIME") or "")
        minutes = int(tm.group(1)) if tm and 0 < int(tm.group(1)) <= 24 * 60 else None
        sv = re.fullmatch(r"\s*(\d+)\s*인분\s*", b.get("QNT") or "")
        servings = int(sv.group(1)) if sv and 0 < int(sv.group(1)) <= 50 else None
        kc = re.fullmatch(r"\s*(\d+)\s*kcal\s*", (b.get("CALORIE") or "").lower())
        kcal = int(kc.group(1)) if kc and 0 < int(kc.group(1)) < 5000 else None
        if b.get("PC_NM"):
            tips.append(f"원문 예상 재료비: {b['PC_NM'].strip()}")
        if servings is None:
            tips.append("원문에 몇 인분인지 적혀 있지 않아 2인분으로 두었어요.")
        est = minutes is None
        if est:
            minutes = P.estimate_minutes(method, steps, len(ings))
        summary = re.sub(r"\s+", " ", b.get("SUMRY") or "").strip() or None
        rec = OrderedDict([
            ("originalId", f"KR-MAFRA-{rid:04d}"), ("sourceKey", "MAFRA"), ("title", title), ("summary", summary),
            ("country", MAFRA_COUNTRY.get((b.get("NATION_NM") or "").strip(), "ZZ")), ("category", P.category_of(title)), ("course", course),
            ("cookingMethod", method), ("level", MAFRA_LEVEL.get((b.get("LEVEL_NM") or "").strip()) or P.level_of(len(ings), len(steps), minutes, method)),
            ("minutes", minutes), ("minutesEstimated", est), ("servings", servings or 2), ("officialKcal", kcal), ("adultOnly", False), ("cover", None),
            ("ingredients", ings), ("steps", steps), ("tips", tips[:8]), ("region", None), ("themes", []),
        ])
        recs.append(finish(rec, MAFRA, url="https://www.data.go.kr/data/15057205/openapi.do"))
    return recs, dup, skip


def load_ko(folder: str) -> dict:
    """번역 결과 폴더(out-*.json, TRANSLATION_SPEC.md 모양) → id별"""
    out = {}
    path = os.path.join(EXTRA, folder)
    if not os.path.isdir(path):
        return out
    for f in sorted(os.listdir(path)):
        if f.startswith("out-") and f.endswith(".json"):
            for t in json.load(open(os.path.join(path, f), encoding="utf-8")):
                if isinstance(t, dict) and t.get("id"):
                    out[str(t["id"])] = t
    return out


PLAIN = [(re.compile(r"증류\s*(?:흰\s*|백\s*)?식초"), "흰 식초"), (re.compile(r"증류수"), "정제수")]


def plain_words(rec: dict) -> None:
    """'distilled vinegar/water' 직역(증류 식초·증류수)은 우리말로 흔히 쓰는 이름으로 — 서버 안전 규칙('증류' = 집에서 술 내리기)과도 겹치지 않게"""
    def fix(s):
        if not isinstance(s, str):
            return s
        for pat, rep in PLAIN:
            s = pat.sub(rep, s)
        return s
    rec["title"], rec["summary"] = fix(rec["title"]), fix(rec.get("summary"))
    for i in rec["ingredients"]:
        i["name"], i["note"], i["amount"] = fix(i["name"]), fix(i.get("note")), fix(i.get("amount"))
    for s in rec["steps"]:
        s["text"] = fix(s["text"])
    rec["tips"] = [fix(t) for t in rec.get("tips") or []]


def translated(src: dict, tr: dict, meta: dict, original_id: str, url: str, attribution: str | None = None) -> tuple[dict | None, str | None]:
    """영어 원문 + 번역 → 공개 레시피 한 건(prepare_public_recipes.world_record 규칙 그대로)"""
    if tr.get("skip"):
        return None, "TRANSLATOR_SKIP"
    r = {"recipe_id": original_id, "title": src["title"], "servings": str(src.get("servings") or ""), "cuisine": "",
         "ingredients_raw": "\n".join(src["ingredients"]), "steps": [{"order": i, "text": s} for i, s in enumerate(src["steps"], 1)]}
    rec, why = P.world_record(r, tr, dict(meta, language="en"))
    if rec is None:
        return None, why
    rec.pop("_image", None)
    plain_words(rec)
    original = rec.pop("_original")
    rec["tips"] = rec["tips"][:6]
    rec["region"], rec["themes"] = None, []
    rec["original"] = original
    m = dict(meta)
    if attribution:
        m["attribution"] = attribution
    return finish(rec, m, original_language="en", url=url), None


WB_STEP_DIR = os.path.join(P.OUT_IMG, "wb-steps")  # fetch_wikibooks_step_images.py 가 만든 단계 사진 사본
_WB_STEPS: dict | None = None


def wb_step_images(src: dict, rec: dict) -> int:
    """Wikibooks 원문 조리 순서 항목 안에 든 사진을 같은 번호 단계에 붙인다. 원문 항목 수 · 받아 둔 단계 수 · 옮긴 단계 수가 모두 같을 때만.
    사진마다 저작자·라이선스를 출처 표기 줄에 더한다(CC BY · CC BY-SA 저작자 표시)."""
    global _WB_STEPS
    if _WB_STEPS is None:
        path = os.path.join(EXTRA, "wb_steps.json")
        _WB_STEPS = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    v = _WB_STEPS.get(src["id"])
    if not v or v["n"] != len(src["steps"]) or v["n"] != len(rec["steps"]):
        return 0
    credits = []
    for k, img in sorted(v["images"].items(), key=lambda x: int(x[0])):
        if not os.path.isfile(os.path.join(WB_STEP_DIR, img["file"])):
            continue
        rec["steps"][int(k)]["image"] = "/seed/public/wb-steps/" + img["file"]
        who = commons_author(img.get("author")) or "작자 미상"
        credits.append(f"{int(k) + 1}단계 {who}({img['license']}, {img['sourceUrl']})")
    if credits:
        rec["source"]["attribution"] += " · 단계 사진: " + "; ".join(credits)
        rec.pop("hash", None)
        rec["hash"] = P.content_hash(rec)
    return len(credits)


def wikibooks_records(existing: set[str]) -> tuple[list[dict], OrderedDict]:
    path = os.path.join(EXTRA, "wikibooks.json")
    if not os.path.isfile(path):
        return [], OrderedDict()
    src = json.load(open(path, encoding="utf-8"))["recipes"]
    ko = load_ko("wikibooks_ko")
    recs, why = [], OrderedDict()
    for s in src:
        t = ko.get(s["id"])
        if t is None:
            why["NOT_TRANSLATED"] = why.get("NOT_TRANSLATED", 0) + 1
            continue
        attribution = (f"Wikibooks Cookbook 「{s['title']}」 기여자(편집 기록: {s['history']}), CC BY-SA 4.0 — 솥담이 한국어로 옮기고 정리함(가공)")
        rec, w = translated(s, t, WIKIBOOKS, "WB-" + s["id"][3:], s["url"], attribution)
        if rec and norm(rec["title"]) in existing:
            rec, w = None, "DUPLICATE_TITLE"
        if rec is None:
            why[w] = why.get(w, 0) + 1
            continue
        existing.add(norm(rec["title"]))
        wb_step_images(s, rec)
        recs.append(rec)
    return recs, why


USDA_FEDERAL = re.compile(r"(?i)\b(usda|u\.s\. department of agriculture|food and nutrition service|fns|cnpp|myplate|snap-ed connection|"
                          r"team nutrition|what'?s cooking|mixing bowl|food distribution program|fdpir|child nutrition|"
                          r"national institutes of health|nih|nhlbi|cdc|centers for disease control|fruits? & veggies more matters|"
                          r"food and drug administration|fda|dietary guidelines|department of health and human services|hhs)\b")
USDA_NONFED = re.compile(r"(?i)\b(university|extension|college|state of|department of health(?! and human)|county|inc\.?|llc|"
                         r"association|council|foundation|commission|board|farms?|company|corporation|kitchen\b(?! myplate)|"
                         r"partners?|partnership|created by|member of|sponsored|submitted by|contributed by|network|newsletter|healthcare|hospital|goya)")


def usda_federal(source: str | None) -> bool:
    """'Source:' 줄이 연방기관만 가리킬 때만(주·대학·민간 파트너가 만든 레시피는 권리가 달라 뺀다)"""
    s = source or ""
    return bool(USDA_FEDERAL.search(s)) and not USDA_NONFED.search(s)


def serving_ko(text: str) -> str:
    """USDA 1인분 표기 → 우리말. '1/4 of recipe (467g)' → '전체의 1/4(467g)'. 다른 말이 섞이면 원문을 그대로 붙인다"""
    t = (text or "").strip()
    if not re.search(r"[A-Za-z/]", t):
        return ""  # '1'처럼 숫자만이면 알릴 것이 없다
    frac = re.search(r"(\d+/\d+)\s+(?:of\s+)?(?:the\s+)?recipe", t, re.I)
    grams = re.search(r"\((\d+(?:\.\d+)?)\s*g\)", t)
    rest = re.sub(r"\(?\d+(?:\.\d+)?\s*g\)?|(\d+/\d+)\s+(?:of\s+)?(?:the\s+)?recipe|[\s,()]", "", t, flags=re.I)
    if frac and not rest:
        return f"전체의 {frac.group(1)}" + (f"({grams.group(1)}g)" if grams else "")
    if frac:
        return f"전체의 {frac.group(1)}" + (f"({grams.group(1)}g)" if grams else "") + f" — 원문: {t}"
    return f"원문: {t}"


def usda_records(existing: set[str]) -> tuple[list[dict], OrderedDict]:
    path = os.path.join(EXTRA, "usda_myplate.json")
    if not os.path.isfile(path):
        return [], OrderedDict()
    src = json.load(open(path, encoding="utf-8"))["recipes"]
    ko = load_ko("usda_ko")
    recs, why = [], OrderedDict()
    for s in src:
        if not usda_federal(s.get("source")):
            why["NON_FEDERAL_SOURCE"] = why.get("NON_FEDERAL_SOURCE", 0) + 1
            continue
        t = ko.get("US-" + s["slug"])
        if t is None:
            why["NOT_TRANSLATED"] = why.get("NOT_TRANSLATED", 0) + 1
            continue
        serv = re.search(r"\d+", (s.get("details") or {}).get("Makes") or "")
        src2 = {"title": s["title"], "servings": serv.group(0) if serv else "", "ingredients": [i["text"] + (f" ({i['note']})" if i.get("note") else "") for i in s["ingredients"]],
                "steps": s["steps"]}
        att = USDA["attribution"] + (f" 원 출처 표기: {s['source'].replace(chr(10), ' / ')}" if s.get("source") else "")
        rec, w = translated(src2, t, USDA, "US-USDA-" + s["slug"], s["url"], att)
        if rec and norm(rec["title"]) in existing:
            rec, w = None, "DUPLICATE_TITLE"
        if rec is None:
            why[w] = why.get(w, 0) + 1
            continue
        n = s.get("nutrition") or {}
        def num(k):
            m = re.match(r"\s*([\d.]+)", n.get(k) or "")
            return float(m.group(1)) if m else None
        kcal = num("total_calories")
        if kcal and 0 < kcal < 5000:
            rec["officialKcal"] = int(round(kcal))
            rec["officialNutrition"] = OrderedDict([("kcal", int(round(kcal))), ("carbs", num("carbohydrates")), ("protein", num("protein")),
                                                     ("fat", num("total_fat")), ("sodiumMg", int(round(num("sodium"))) if num("sodium") is not None else None)])
            if s.get("servingSize"):
                if serving_ko(s["servingSize"]):
                    rec["tips"] = (rec["tips"] + [f"USDA 1인분 기준: {serving_ko(s['servingSize'])}"])[:7]
            rec.pop("hash", None)
            rec["hash"] = P.content_hash(rec)
        existing.add(norm(rec["title"]))
        recs.append(rec)
    return recs, why


MFDS_STEP_DIR = os.path.join(P.OUT_IMG, "kr-steps")  # fetch_mfds_step_images.py 가 만든 단계 사진 사본


def step_key(t: str) -> str:
    """단계 글 비교용: 앞 번호·공백·문장부호를 빼고 본다"""
    t = P.clean_step(t)
    t = re.sub(r"^\s*\d+\s*[.)](?!\d)\s*", "", t)  # '0.5cm 두께로'의 0. 은 번호가 아니다
    return re.sub(r"[\s.,·()\[\]'\"!?~:;\-]+", "", t)


_MFDS_PAIRS: dict | None = None


def mfds_pairs() -> dict:
    """원본 자료의 단계 사진이 글과 어긋난 레시피를 눈으로 보고 바로잡은 짝 {seq: {단계: 사진 번호 또는 null}}"""
    global _MFDS_PAIRS
    if _MFDS_PAIRS is None:
        path = os.path.join(EXTRA, "mfds_step_pairs.json")
        _MFDS_PAIRS = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    return _MFDS_PAIRS


def mfds_step_images(rec: dict, src: dict) -> int:
    """원본 단계 글과 맞는 cook 단계에만 사진을 붙인다(글이 안 맞는 단계는 사진 없이). 붙인 수를 돌려준다."""
    for st in rec["steps"]:
        st.pop("image", None)
    if not os.path.isdir(MFDS_STEP_DIR):
        return 0
    api = [(step_key(x.get("text") or ""), k) for k, x in enumerate(src.get("steps") or [], 1) if x.get("image")]
    by_key: dict[str, list[int]] = {}
    for key, k in api:
        if key:
            by_key.setdefault(key, []).append(k)
    n = 0
    fixed = mfds_pairs().get(str(src["seq"])) or {}
    for i, st in enumerate(rec["steps"], 1):
        left = by_key.get(step_key(st["text"]))
        k = left.pop(0) if left else None  # 같은 글이 두 번 적힌 단계도 저마다 자기 사진(앞 단계 사진을 되풀이하지 않는다)
        k = fixed.get(str(i), k)
        name = f"{src['seq']}-{k}.webp" if k else None
        if name and os.path.isfile(os.path.join(MFDS_STEP_DIR, name)):
            st["image"] = "/seed/public/kr-steps/" + name
            n += 1
    return n


MFDS_NA_TIP = "저감 조리 팁(식약처): "
MFDS_TAG = "식약처 분류 태그: "


def enrich_mfds(recipes: list[dict]) -> int:
    """식약처 레시피(KR-MFDS-<RCP_SEQ>)에 COOKRCP01 의 1인분 공식 영양·저감 조리 팁·해시태그를 붙인다(fetch_mfds_cookrcp01.py 결과가 있을 때만).
    다시 돌려도 같은 결과가 되게, 예전에 붙인 팁을 먼저 지운다."""
    path = os.path.join(EXTRA, "mfds_cookrcp01.json")
    if not os.path.isfile(path):
        return 0
    by = {r["seq"]: r for r in json.load(open(path, encoding="utf-8"))["recipes"]}
    n = 0
    for rec in recipes:
        m = re.fullmatch(r"KR-MFDS-(\d+)", rec["originalId"]) if rec["sourceKey"] == "MFDS" else None
        if not m or int(m.group(1)) not in by:
            continue
        s = by[int(m.group(1))]
        rec["tips"] = [t for t in rec.get("tips") or [] if not (t.startswith(MFDS_NA_TIP) or t.startswith(MFDS_TAG))]
        if s.get("naTip"):
            rec["tips"].append(MFDS_NA_TIP + re.sub(r"\s+", " ", s["naTip"])[:300])
        if s.get("hashtag"):
            rec["tips"].append(MFDS_TAG + s["hashtag"][:60])
        mfds_step_images(rec, s)
        if s.get("kcal") and 0 < s["kcal"] < 5000:
            kcal = int(round(s["kcal"]))
            if rec.get("officialKcal") is not None and abs(rec["officialKcal"] - s["kcal"]) <= 1:
                kcal = rec["officialKcal"]  # 이미 들어간 공식 열량(소수점 버림)과 반올림 차이만 나면 그대로 둔다
            rec["officialNutrition"] = OrderedDict([("kcal", kcal), ("carbs", s.get("carbs")), ("protein", s.get("protein")),
                                                     ("fat", s.get("fat")), ("sodiumMg", int(round(s["sodiumMg"])) if s.get("sodiumMg") is not None else None)])
        n += 1
    return n


COMMONS_DIR = os.path.join(P.OUT_IMG, "commons")  # fetch_commons_covers.py 가 만든 참고 사진 사본
AI_DIR = os.path.join(P.OUT_IMG, "ai")  # gen_ai_covers.mjs 가 만든 AI 생성 이미지


def commons_author(a: str | None) -> str | None:
    """위키미디어 저작자 칸 정리: 안내문에서 이름만, 틀 찌꺼기·빈 값은 None"""
    a = (a or "").strip()
    m = re.match(r"No machine-readable author provided\.\s*(.+?)\s+assumed", a)
    if m:
        a = m.group(1)
    a = re.sub(r"~\w*wiki$", "", a).strip()
    if "{{{" in a or not a or a.lower() in ("unknown", "unknown author", "anonymous"):
        return None
    if len(a) > 40 and " from " in a:  # Flickr: '사진가 from 장소' — 이름만
        a = a.split(" from ", 1)[0].strip()
    a = a.split(" Camera location", 1)[0].strip()
    if len(a) > 40:  # 'Kolforn ( Kolforn ) 부탁 글…' · '원 업로더 (옮긴 이…)' — 앞 이름만
        a = re.split(r"\s+\(|\.\s", a)[0].strip()
    return a[:80]


PHOTOS_DIR = os.path.join(P.OUT_IMG, "photos")  # fetch_doc_covers.py 가 만든 실제 음식 사진 사본
_DOC_COVERS: dict | None = None


def apply_doc_photo(rec: dict) -> bool:
    """fetch_doc_covers.py 결과(Wikibooks 원문 사진 · 야마나시현 CC BY 사진 · 문서가 확인한 Commons 사진)를 붙인다"""
    global _DOC_COVERS
    if _DOC_COVERS is None:
        path = os.path.join(EXTRA, "doc_covers.json")
        _DOC_COVERS = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
        path = os.path.join(EXTRA, "unitools_covers.json")  # 자료에 적힌 사진을 Commons 원본과 대조해 찾은 것
        _DOC_COVERS.update(json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {})
    c = _DOC_COVERS.get(rec["originalId"])
    if c and c.get("how", "").startswith("yamanashi"):  # 야마나시 사진은 fetch_regional_photos.py(지역 공식 사진)가 같은 요리로 붙인다
        return False
    if rec.get("cover") or not c or c["file"] in blocked_photos() or not os.path.isfile(os.path.join(PHOTOS_DIR, c["file"])):
        return False
    author = commons_author(c.get("author")) if c.get("site") == "Wikimedia Commons" else (c.get("author") or "").strip()[:80] or None
    if not author and not re.match(r"(?i)public domain|cc0|pd", c.get("license") or ""):
        return False
    rec["cover"] = "/seed/public/photos/" + c["file"]
    rec["coverCredit"] = OrderedDict([("author", author or "작자 미상"), ("license", c["license"]), ("licenseUrl", c.get("licenseUrl")),
                                      ("sourceUrl", c["sourceUrl"]), ("site", c.get("site") or "Wikimedia Commons"),
                                      ("match", c.get("match") or "SAME"), ("dish", c.get("dish"))])
    return True


def blocked_photos() -> set[str]:
    """음식이 아니거나 엉뚱한 사진(눈으로 보고 뺀 파일 이름) — match_similar_covers.py"""
    path = os.path.join(EXTRA, "similar_block.json")
    return set(json.load(open(path, encoding="utf-8"))) if os.path.isfile(path) else set()


def apply_similar(recipes: list[dict]) -> int:
    """요리 종류 사진 대신 이름 · 재료가 가장 비슷한 요리의 참고 사진을 빌려 온다(match_similar_covers.py 결과).
    저작자 · 라이선스를 그대로 옮기고 '비슷한 요리(그 요리 이름)의 사진'으로 표시한다."""
    path = os.path.join(EXTRA, "similar_covers.json")
    found = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    found.update(rights.UNCLEAR_COVERS)
    by_id = {r["originalId"]: r for r in recipes}
    n = 0
    for rec in recipes:
        src = by_id.get(found.get(rec["originalId"]))
        credit = (src or {}).get("coverCredit") or {}
        if not src or credit.get("match") != "SAME" or not src.get("cover") or (rec.get("cover") and not rec["cover"].startswith("/seed/public/fill/")):
            continue
        rec["cover"] = src["cover"]
        rec["coverCredit"] = OrderedDict(credit, match="SIMILAR", dish=re.sub(r"\([^)]*\)|\s\d+$", "", src["title"]).strip() or src["title"])
        n += 1
    return n


def apply_commons(recipes: list[dict]) -> int:
    """사진 없는 레시피에 위키미디어 공용 '참고 사진'(같은 요리의 자유 라이선스 사진)과 저작자·라이선스를 붙인다.
    다시 돌려도 같은 결과가 되게, 예전에 붙인 참고 사진을 먼저 뗀다. 출처 자체 사진이 있으면 건드리지 않는다."""
    path = os.path.join(EXTRA, "commons_covers.json")
    found = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    block = blocked_photos()
    n = 0
    for rec in recipes:
        if (rec.get("cover") or "").startswith(("/seed/public/commons/", "/seed/public/ai/", "/seed/public/photos/", "/seed/public/fill/")):
            rec["cover"] = None
        rec.pop("coverCredit", None)
        if rec["originalId"] in rights.UNCLEAR_COVERS:
            rec["cover"] = None  # apply_similar 가 자유 라이선스 사진으로 채운다
        if apply_doc_photo(rec):  # 나라별 문서에서 찾은 실제 사진(레시피 원문 페이지 사진 등)이 먼저
            n += 1
            continue
        c = found.get(rec["originalId"])
        if rec.get("cover") or not c or c["file"] in block or not os.path.isfile(os.path.join(COMMONS_DIR, c["file"])):
            continue
        author = commons_author(c.get("author"))
        if not author and not re.match(r"(?i)public domain|cc0", c["license"]):  # 저작자 표시가 필요한데 저작자를 모르면 쓰지 않는다
            continue
        rec["cover"] = "/seed/public/commons/" + c["file"]
        rec["coverCredit"] = OrderedDict([("author", author or "작자 미상"), ("license", c["license"]), ("licenseUrl", c.get("licenseUrl")),
                                          ("sourceUrl", c["sourceUrl"]), ("site", "Wikimedia Commons"),
                                          ("match", c.get("match") or "SAME"), ("dish", c.get("dish"))])
        n += 1
    return n


def docs_records(taken: set[str]) -> tuple[list[dict], list[dict]]:
    """나라별 출처 문서(docs/recipe-sources)에 실린 레시피를 솥담이 옮긴 것(extra/docs_ko/*.json — {sources, recipes}).
    이미 있는 레시피와 이름이 같으면 뺀다. (레시피, 새 출처 목록)"""
    folder = os.path.join(EXTRA, "docs_ko")
    if not os.path.isdir(folder):
        return [], []
    known = {"WIKIBOOKS": WIKIBOOKS, "USDA": USDA, "BASED": None}
    metas: dict[str, dict] = OrderedDict()
    recs, seen = [], set(taken)
    for fn in sorted(os.listdir(folder)):
        if not fn.endswith(".json") or fn.startswith("_"):
            continue
        data = json.load(open(os.path.join(folder, fn), encoding="utf-8"))
        local = {}
        for s in data.get("sources") or []:
            key = re.sub(r"[^A-Z0-9_]", "_", (s.get("key") or "").upper())[:30]
            if not key or s.get("kind") not in ("PUBLIC_DOMAIN", "OPEN_LICENSE", "PUBLIC_DATA"):
                continue
            if key in known and known[key] is not None:
                local[s["key"]] = known[key]
                continue
            m = OrderedDict([("key", key), ("kind", s["kind"]), ("name", (s.get("name") or key)[:120]), ("url", s.get("url")),
                             ("license", (s.get("license") or "")[:200]), ("attribution", (s.get("attribution") or "")[:400])])
            metas.setdefault(key, m)
            local[s["key"]] = metas[key]
        for d in data.get("recipes") or []:
            meta = local.get(d.get("sourceKey"))
            if d.get("skip") or not meta or not d.get("title_ko"):
                continue
            if norm(d["title_ko"]) in seen:
                continue
            ings = []
            for i in d.get("ingredients") or []:
                name = (i.get("name") or "").strip()
                if not name:
                    continue
                amt = (i.get("amount") or "").strip() or None
                ings.append({"name": name[:80], "amount": amt, "grams": P.grams_of(name, amt) if amt else None,
                             "note": (i.get("note") or None), "group": i.get("group") or None})
            steps = []
            for st in d.get("steps") or []:
                st = P.clean_step(st)
                if st:
                    x = {"text": st}
                    tm = P.step_timer(st)
                    if tm:
                        x["timerSeconds"] = tm
                    steps.append(x)
            if not ings or not steps:
                continue
            method = d.get("cookingMethod") if d.get("cookingMethod") in P.METHODS else P.method_from_text(" ".join(x["text"] for x in steps))
            minutes = P.estimate_minutes(method, steps, len(ings))
            country = (d.get("country") or "ZZ").upper()[:2]
            o = d.get("original") or {}
            lang = (o.get("language") or d.get("language") or "en")[:8]
            rec = OrderedDict([
                ("originalId", f"DOC-{fn[:-5].upper()}-{d['id']}"[:80]), ("sourceKey", meta["key"]), ("title", d["title_ko"][:160]),
                ("summary", (d.get("summary_ko") or "").strip()[:400] or None),
                ("country", country), ("category", d.get("category") if d.get("category") in P.CATEGORIES else "COOKING"),
                ("course", d.get("course") if d.get("course") in P.COURSES else "MAIN"), ("cookingMethod", method),
                ("level", P.level_of(len(ings), len(steps), minutes, method)), ("minutes", minutes), ("minutesEstimated", True),
                ("servings", d.get("servings") if isinstance(d.get("servings"), int) and 0 < d["servings"] <= 50 else 4),
                ("officialKcal", None), ("adultOnly", bool(d.get("adultOnly"))), ("cover", None), ("ingredients", ings), ("steps", steps),
                ("tips", [x for x in (d.get("tips") or []) if x][:6]), ("region", None), ("themes", []),
                ("original", OrderedDict([("language", lang), ("title", o.get("title") or ""), ("ingredients", o.get("ingredients") or []),
                                          ("steps", o.get("steps") or [])]) if o else None),
            ])
            m = dict(meta)
            if d.get("attribution"):
                m["attribution"] = d["attribution"][:400]
            recs.append(finish(rec, m, lang, url=d.get("url") or meta.get("url")))
            seen.add(norm(d["title_ko"]))
    return recs, list(metas.values())


UNITOOLS = OrderedDict([("key", "UNITOOLS"), ("kind", "OPEN_LICENSE"), ("name", "UniTools World Recipes"),
                        ("url", "https://theunitools.com/en/data"),
                        ("license", "CC BY-SA 4.0 — 솥담이 옮긴 이 레시피도 CC BY-SA 4.0으로 누구나 쓸 수 있어요"),
                        ("attribution", "UniTools(theunitools.com) 「World Recipes」 2.0.0, CC BY-SA 4.0 (https://zenodo.org/records/22969098) — 솥담이 한국어로 옮기고 정리함(가공)")])
UT_LEVEL = {"easy": "EASY", "medium": "MEDIUM", "hard": "CHALLENGE"}
UT_FRACTION = {0.25: "1/4", 0.33: "1/3", 0.5: "1/2", 0.67: "2/3", 0.75: "3/4"}


def ut_amount(qty, unit: str, counter: str | None) -> str | None:
    """원본의 수와 단위를 그대로 우리말 단위로(번역하지 않고 셈한다)"""
    if unit == "toTaste" or qty is None:
        return "적당량" if unit == "toTaste" else None
    if unit in ("g", "ml", "kg", "l"):
        return f"{qty:g}{'L' if unit == 'l' else unit}"
    whole, part = int(qty), round(qty - int(qty), 2)
    n = f"{qty:g}" if part and part not in UT_FRACTION else (f"{whole}과 {UT_FRACTION[part]}" if whole else UT_FRACTION[part]) if part else str(whole)
    return n + ({"tbsp": "큰술", "tsp": "작은술", "pinch": "꼬집"}.get(unit) or counter or {"slice": "장", "sprig": "줄기", "clove": "쪽"}.get(unit, "개"))


def unitools_records(existing: set[str]) -> tuple[list[dict], OrderedDict]:
    """UniTools World Recipes(extra/unitools.json: 원문 · 옮긴 글 · 재료 이름). 고른 기준과 뺀 것은 docs/RIGHTS.md"""
    path = os.path.join(EXTRA, "unitools.json")
    if not os.path.isfile(path):
        return [], OrderedDict()
    data = json.load(open(path, encoding="utf-8"))
    names, recs, why = data["names"], [], OrderedDict(data["dropped"])
    for d in data["recipes"]:
        s, k = d["source"], d["ko"]
        if norm(k["title_ko"]) in existing:
            why["DUPLICATE_TITLE"] = why.get("DUPLICATE_TITLE", 0) + 1
            continue
        ings = []
        for i, note in zip(s["ingredients"], k["notes_ko"], strict=True):
            nm = names[i["name"]]
            amt = ut_amount(i["quantity"], i["unit"], nm.get("count"))
            ings.append({"name": nm["name"][:80], "amount": amt, "grams": P.grams_of(nm["name"], amt) if amt else None, "note": note or None, "group": None})
        steps = []
        for st in k["steps"]:
            x = {"text": P.clean_step(st)}
            tm = P.step_timer(x["text"])
            if tm:
                x["timerSeconds"] = tm
            steps.append(x)
        rec = OrderedDict([
            ("originalId", "UT-" + s["slug"]), ("sourceKey", "UNITOOLS"), ("title", k["title_ko"][:160]), ("summary", k["summary_ko"][:400]),
            ("country", s["country"]), ("category", k["category"]), ("course", k["course"]), ("cookingMethod", k["method"]),
            ("level", UT_LEVEL[s["difficulty"]]), ("minutes", s["prepMinutes"] + s["cookMinutes"]), ("minutesEstimated", False), ("servings", s["baseServings"]),
            ("officialKcal", None), ("adultOnly", bool(k["adultOnly"])), ("cover", None), ("ingredients", ings), ("steps", steps),
            ("tips", d.get("tips") or []), ("region", None), ("themes", []),
            ("original", OrderedDict([("language", "en"), ("title", s["name"]),
                                      ("ingredients", [" ".join(str(x) for x in (i["quantity"], None if i["unit"] in ("toTaste", "piece") else i["unit"], i["name"]) if x is not None)
                                                       + (f", {i['note']}" if i["note"] else "") for i in s["ingredients"]]), ("steps", s["steps"])])),
        ])
        plain_words(rec)
        recs.append(finish(rec, UNITOOLS, "en"))
        existing.add(norm(rec["title"]))
    return recs, why


def _om(key: str, kind: str, name: str, url: str, license_: str, attribution: str) -> OrderedDict:
    return OrderedDict([("key", key), ("kind", kind), ("name", name), ("url", url), ("license", license_), ("attribution", attribution)])


SA_NOTE = "CC BY-SA 4.0 — 솥담이 옮긴 이 레시피도 CC BY-SA 4.0으로 누구나 쓸 수 있어요"
# 「솥담 추가 레시피 모음」(extra/open_more.json) 출처. 이미 있던 HOWTOCOOK · PUBLICDOMAINRECIPES 는 그 출처로 합친다
OPEN_MORE = {
    "plwb": _om("WIKIBOOKS_PL", "OPEN_LICENSE", "Wikibooks 「Książka kucharska」 (폴란드어 위키책)", "https://pl.wikibooks.org/wiki/Książka_kucharska", SA_NOTE,
                "폴란드어 위키책 「Książka kucharska」 기여자(pl.wikibooks.org), CC BY-SA 4.0 · Open Recipe Corpus(Airon)의 영어 번역본을 바탕으로 솥담이 한국어로 옮기고 정리함(가공)"),
    "fork": _om("FORKRECIPE", "OPEN_LICENSE", "ForkRecipe Open Recipe Dataset", "https://github.com/futurechef/forkrecipe-recipes", SA_NOTE,
                "ForkRecipe Open Recipe Dataset © 2026 FoodML 및 기여자, CC BY-SA 4.0 — 솥담이 한국어로 옮기고 정리함(가공)"),
    "roma": _om("ROMAINBELLANDE", "OPEN_LICENSE", "romainbellande/recipes (프랑스 가정식)", "https://github.com/romainbellande/recipes", "CC BY 4.0",
                "Recipes contributors(github.com/romainbellande/recipes), CC BY 4.0 — 솥담이 한국어로 옮기고 정리함(가공)"),
    "matt": _om("IMPORTMATTIE", "OPEN_LICENSE", "importmattie/recipes", "https://github.com/importmattie/recipes", "CC BY 4.0",
                "Mattie(github.com/importmattie/recipes), CC BY 4.0 — 솥담이 한국어로 옮기고 정리함(가공)"),
    "rda": _om("RDA_HANSIK", "PUBLIC_DATA", "농촌진흥청 한식요리정보", "https://www.data.go.kr/data/15137355/fileData.do", "공공데이터 이용허락범위 제한 없음(출처 표시)",
               "농촌진흥청 「한식요리정보」, 공공데이터포털(data.go.kr/data/15137355)"),
    "jpy": _om("JPYUDA", "PUBLIC_DOMAIN", "jpyuda/recipes", "https://github.com/jpyuda/recipes", "퍼블릭 도메인 — 출처 표기 의무는 없지만 표기해요",
               "jpyuda/recipes(GitHub) 레시피(퍼블릭 도메인)를 솥담이 한국어로 옮기고 정리함"),
    "dank": _om("DANKNEY", "PUBLIC_DOMAIN", "dankney/recipes", "https://github.com/dankney/recipes", "CC0 1.0 — 출처 표기 의무는 없지만 표기해요",
                "dankney/recipes(GitHub) 레시피(CC0)를 솥담이 한국어로 옮기고 정리함"),
}
OM_PREFIX = "OM-"


def open_more_records(existing: set[str], known: list[dict]) -> tuple[list[dict], list[dict], OrderedDict]:
    """extra/open_more.json: 원문 · 옮긴 글. 고른 기준과 뺀 것은 docs/RIGHTS.md. 재료의 수와 단위는 원문 값을 그대로 쓴다"""
    path = os.path.join(EXTRA, "open_more.json")
    if not os.path.isfile(path):
        return [], [], OrderedDict()
    data = json.load(open(path, encoding="utf-8"))
    metas = dict(OPEN_MORE)
    for k, key in (("htc", "HOWTOCOOK"), ("pdr", "PUBLICDOMAINRECIPES")):
        metas[k] = next(s for s in known if s["key"] == key)
    recs, why, used = [], OrderedDict((k, OrderedDict(v)) for k, v in data["dropped"].items()), []
    for d in data["recipes"]:
        s, k = d["source"], d["ko"]
        meta = metas[s["s"]]
        if norm(k["title"]) in existing:
            w = why.setdefault(meta["key"], OrderedDict())
            w["DUPLICATE_TITLE"] = w.get("DUPLICATE_TITLE", 0) + 1
            continue
        ings = []
        for (amount, _, _), (name, note, fixed) in zip(s["i"], k["ing"], strict=True):
            if not name:
                continue
            amt = fixed or re.sub(r"(?<=\d) (?=\S)", "", amount) or None
            g = P.grams_of(name, amt) if amt else None
            ings.append({"name": name[:80], "amount": amt, "grams": g if g is None or g < 20000 else None, "note": (note or None) and note[:160], "group": None})
        steps = []
        for st in k["steps"]:
            x = {"text": P.clean_step(st)}
            tm = P.step_timer(x["text"])
            if tm:
                x["timerSeconds"] = tm
            steps.append(x)
        given = s.get("m") or k.get("minutes")
        lines = [" ".join(x for x in i if x and not x.startswith("대체:")) for i in s["i"]]
        rec = OrderedDict([
            ("originalId", OM_PREFIX + s["id"].upper()), ("sourceKey", meta["key"]), ("title", k["title"][:160]), ("summary", k["summary"][:400]),
            ("country", k.get("country")), ("category", k["category"]), ("course", k["course"]), ("cookingMethod", k["method"]), ("level", k["level"]),
            ("minutes", given or P.estimate_minutes(k["method"], steps, len(ings))), ("minutesEstimated", not given),
            ("servings", s.get("n") or k.get("servings") or 4),
            ("officialKcal", None), ("adultOnly", bool(k["adult"])), ("cover", None), ("ingredients", ings), ("steps", steps),
            ("tips", (k.get("tips") or [])[:4]), ("region", None), ("themes", []),
            ("original", None if s["lg"] == "ko" else OrderedDict([("language", s["lg"]), ("title", s["t"]), ("ingredients", lines), ("steps", s["p"])])),
        ])
        plain_words(rec)
        recs.append(finish(rec, meta, s["lg"], url=s["u"]))
        existing.add(norm(rec["title"]))
        if meta not in used:
            used.append(meta)
    return recs, used, why


def ko_records(fname: str, meta: dict, prefix: str, themes: list[str], country: str = "JP", lang: str = "ja",
               url_of=None, region_of=None, original_of=None, extra_tips=None) -> list[dict]:
    """번역 결과(title_ko · ingredients[name, amount, note, group] · steps · tips …) → 레시피. maff_records 와 같은 규칙"""
    path = os.path.join(EXTRA, fname)
    if not os.path.isfile(path):
        return []
    recs = []
    for d in json.load(open(path, encoding="utf-8")):
        if d.get("skip"):
            continue
        ings = []
        for i in d.get("ingredients") or []:
            name = (i.get("name") or "").strip()
            if not name:
                continue
            amt = (i.get("amount") or "").strip() or None
            ings.append({"name": name[:80], "amount": amt, "grams": P.grams_of(name, amt) if amt else None,
                         "note": (i.get("note") or None), "group": i.get("group") or None})
        steps = []
        for st in d.get("steps") or []:
            st = P.clean_step(st)
            if st:
                x = {"text": st}
                tm = P.step_timer(st)
                if tm:
                    x["timerSeconds"] = tm
                steps.append(x)
        if not ings or not steps:
            continue
        method = d.get("cookingMethod") if d.get("cookingMethod") in P.METHODS else P.method_from_text(" ".join(x["text"] for x in steps))
        minutes = P.estimate_minutes(method, steps, len(ings))
        course = d.get("course") if d.get("course") in P.COURSES else "MAIN"
        category = d.get("category") if d.get("category") in P.CATEGORIES else "COOKING"
        tips = [x for x in (d.get("tips") or []) if x][:6]
        rec = OrderedDict([
            ("originalId", prefix + d["id"]), ("sourceKey", meta["key"]), ("title", d["title_ko"][:160]),
            ("summary", (d.get("summary_ko") or "").strip()[:400] or None),
            ("country", country), ("category", category), ("course", course), ("cookingMethod", method),
            ("level", P.level_of(len(ings), len(steps), minutes, method)), ("minutes", minutes), ("minutesEstimated", True),
            ("servings", d.get("servings") if isinstance(d.get("servings"), int) and 0 < d["servings"] <= 50 else 4),
            ("officialKcal", None), ("adultOnly", bool(d.get("adultOnly"))), ("cover", None), ("ingredients", ings), ("steps", steps),
            ("tips", tips), ("region", region_of(d) if region_of else None), ("themes", list(themes)),
            ("original", original_of(d) if original_of else None),
        ])
        m = dict(meta)
        if d.get("provider"):
            m["attribution"] = meta["attribution"] + f" · 원문 레시피 제공: {d['provider']}"
        recs.append(finish(rec, m, lang, url=url_of(d) if url_of else None))
    return recs


def maff_trad_records() -> list[dict]:
    src = {x["slug"]: x for x in json.load(open(os.path.join(EXTRA, "maff_trad.json"), encoding="utf-8"))} \
        if os.path.isfile(os.path.join(EXTRA, "maff_trad.json")) else {}

    def orig(d):
        r = (src.get(d["id"]) or {}).get("recipe") or {}
        return OrderedDict([("language", "ja"), ("title", r.get("name") or ""),
                            ("ingredients", [((i.get("name") or "") + " " + (i.get("amount") or "")).strip() for i in r.get("ingredients") or []]),
                            ("steps", r.get("steps") or [])])
    path = os.path.join(EXTRA, "maff_trad_ko.json")
    if os.path.isfile(path):  # 원문 레시피 제공처(提供元)를 번역 결과에 옮겨 둔다
        data = json.load(open(path, encoding="utf-8"))
        for d in data:
            d["provider"] = ((src.get(d["id"]) or {}).get("recipe") or {}).get("provider")
        json.dump(data, open(path, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    return ko_records("maff_trad_ko.json", MAFF_TRAD, "JP-MAFFTRAD-", ["LOCAL"],
                      url_of=lambda d: (src.get(d["id"]) or {}).get("url"),
                      region_of=lambda d: MAFF_PREF_KO.get({"yamanashi": "yamanasi"}.get((src.get(d["id"]) or {}).get("pref"), (src.get(d["id"]) or {}).get("pref"))),
                      original_of=orig)


def cjcb_records() -> list[dict]:
    def orig(d):
        o = d.get("original") or {}
        return OrderedDict([("language", "en"), ("title", d.get("title_en") or ""), ("ingredients", o.get("ingredients") or []),
                            ("steps", o.get("steps") or [])])
    return ko_records("cjcb_ko.json", CJCB, "JP-CJCB-", [], lang="en", original_of=orig)


def nhlbi_records() -> list[dict]:
    src = {x["slug"]: x for x in json.load(open(os.path.join(EXTRA, "nhlbi.json"), encoding="utf-8"))}         if os.path.isfile(os.path.join(EXTRA, "nhlbi.json")) else {}

    def orig(d):
        o = d.get("original") or {}
        return OrderedDict([("language", "en"), ("title", d.get("title_en") or ""), ("ingredients", o.get("ingredients") or []),
                            ("steps", o.get("steps") or [])])
    recs = ko_records("nhlbi_ko.json", NHLBI, "US-NHLBI-", [], country="US", lang="en",
                      url_of=lambda d: (src.get(d["id"]) or {}).get("url"), original_of=orig)
    for r in recs:  # NHLBI 1인분 영양(공식 값)
        f = (src.get(r["originalId"][len("US-NHLBI-"):]) or {}).get("facts") or {}

        def num(k):
            m = re.match(r"\s*([\d.]+)", f.get(k) or "")
            return float(m.group(1)) if m else None
        kcal = num("Calories")
        if kcal and 0 < kcal < 5000:
            r["officialKcal"] = int(round(kcal))
            r["officialNutrition"] = OrderedDict([("kcal", int(round(kcal))), ("carbs", num("Carbohydrates")), ("protein", num("Protein")),
                                                   ("fat", num("Total Fat")), ("sodiumMg", int(round(num("Sodium"))) if num("Sodium") is not None else None)])
        cb = (src.get(r["originalId"][len("US-NHLBI-"):]) or {}).get("cookbook")
        if cb:
            r["source"]["attribution"] = NHLBI["attribution"] + f" 원 요리책: {cb}"
        r.pop("hash", None)
        r["hash"] = P.content_hash(r)
    return recs


def boston_records() -> list[dict]:
    src = {x["id"]: x for x in json.load(open(os.path.join(EXTRA, "boston.json"), encoding="utf-8"))}         if os.path.isfile(os.path.join(EXTRA, "boston.json")) else {}

    def orig(d):
        o = d.get("original") or {}
        return OrderedDict([("language", "en"), ("title", d.get("title_en") or ""), ("ingredients", o.get("ingredients") or []),
                            ("steps", o.get("steps") or [])])
    return ko_records("boston_ko.json", BOSTON, "US-BOSTON1910-", [], country="US", lang="en",
                      url_of=lambda d: (src.get(d["id"]) or {}).get("url"), original_of=orig)


REGIONAL_SITE = {"/seed/public/yamanashi/": "山梨県「特選やまなしの食」", "/seed/public/maff-trad/": "農林水産省「にっぽん伝統食図鑑」"}


def apply_regional(recipes: list[dict]) -> int:
    """fetch_regional_photos.py 가 맞춘 일본 지역 공식 사진(같은 요리) — 위키미디어 참고 사진보다 앞선다(레시피 자체 사진은 건드리지 않는다)"""
    path = os.path.join(EXTRA, "regional_covers.json")
    found = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    n = 0
    for rec in recipes:
        c = found.get(rec["originalId"])
        if not c or rec["originalId"] in rights.UNCLEAR_COVERS or (rec.get("cover") and not rec["cover"].startswith("/seed/public/commons/")):
            continue
        if not os.path.isfile(os.path.join(P.OUT_IMG, c["cover"][len("/seed/public/"):].replace("/", os.sep))):
            continue
        site = next(v for k, v in REGIONAL_SITE.items() if c["cover"].startswith(k))
        rec["cover"] = c["cover"]
        rec["coverCredit"] = OrderedDict([("author", c["author"]), ("license", c["license"]), ("licenseUrl", c["licenseUrl"]),
                                          ("sourceUrl", c["sourceUrl"]), ("site", site), ("match", c["match"]), ("dish", c.get("dish"))])
        n += 1
    return n


FILL_DIR = os.path.join(P.OUT_IMG, "fill")  # fetch_fill_covers.py 가 만든 사진 사본(같은 요리 · 비슷한 요리 · 요리 종류)


def apply_fill(recipes: list[dict]) -> int:
    """그래도 사진이 없는 레시피에 fetch_fill_covers.py 결과를 붙인다(위키데이터 음식 항목 사진 · 요리 종류 사진).
    비슷한 요리·요리 종류 사진은 match=SIMILAR 와 그 요리 이름(dish)을 함께 넣어 화면에 '비슷한 요리(…)의 사진'으로 보인다."""
    path = os.path.join(EXTRA, "fill_covers.json")
    found = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    n = 0
    for rec in recipes:
        c = found.get(rec["originalId"])
        if rec.get("cover") or not c or not os.path.isfile(os.path.join(FILL_DIR, c["file"])):
            continue
        author = commons_author(c.get("author"))
        if not author and not re.match(r"(?i)public domain|cc0|pd", c["license"] or ""):
            continue
        rec["cover"] = "/seed/public/fill/" + c["file"]
        rec["coverCredit"] = OrderedDict([("author", author or "작자 미상"), ("license", c["license"]), ("licenseUrl", c.get("licenseUrl")),
                                          ("sourceUrl", c["sourceUrl"]), ("site", "Wikimedia Commons"),
                                          ("match", c.get("match") or "SIMILAR"), ("dish", c.get("dish"))])
        n += 1
    return n


def _name_bits(title: str) -> set[str]:
    s = re.sub(r"\([^)]*\)|\s\d+$|[\s·,]", "", title or "")
    return {s[i:i + 2] for i in range(len(s) - 1)}


def cover_key(rec: dict) -> str:
    """같은 사진인지 보는 열쇠: 같은 원본을 다른 폴더에 따로 저장한 것도 하나로 본다"""
    c = rec.get("coverCredit") or {}
    return c["sourceUrl"] if c.get("site") == "Wikimedia Commons" and c.get("sourceUrl") else rec["cover"]


# 원본 자료부터 파일이 똑같거나, 주소는 달라도 같은 그림인 사진(눈으로 대조). 사진 속 음식이 아닌 쪽에서 뗀다.
SAME_PICTURE = {
    "KR-MFDS-00750",  # 콩비지완자탕 ← 코다리 양념구이 사진
    "KR-RDA-MONTH-0053", "KR-RDA-MONTH-0054",  # 도라지 · 고사리나물 ← 세 가지 나물 사진(맨 앞은 호박오가리나물)
    "WB-minestra",  # ← 미네스트로네 사진과 같은 그림
    "WD-BASED-paella",  # ← 파에야 발렌시아나 사진과 같은 그림
}


def apply_unique(recipes: list[dict]) -> tuple[int, int]:
    """사진 하나는 요리 하나에만 쓴다(다른 요리에 같은 사진이 보이지 않게). 위키미디어 공용에서 받아 눈으로 확인한
    요리별 사진(extra/unique_covers.json)을 먼저 붙이고, 그래도 겹치면 가장 잘 맞는 요리만 남긴다.
    나머지는 사진 없이 두어 화면이 그림 표지를 그린다. (새 사진 수, 그림 표지로 둔 수)"""
    path = os.path.join(EXTRA, "unique_covers.json")
    found = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    n = 0
    for rec in recipes:
        c = found.get(rec["originalId"])
        if not c or not os.path.isfile(os.path.join(PHOTOS_DIR, c["file"])):
            continue
        author = commons_author(c.get("author"))
        if not author and not re.match(r"(?i)public domain|cc0|pd", c["license"]):
            continue
        rec["cover"] = "/seed/public/photos/" + c["file"]
        rec["coverCredit"] = OrderedDict([("author", author or "작자 미상"), ("license", c["license"]), ("licenseUrl", c.get("licenseUrl")),
                                          ("sourceUrl", c["sourceUrl"]), ("site", "Wikimedia Commons"), ("match", c["match"]), ("dish", c.get("dish"))])
        n += 1
    drawn = 0
    groups: dict[str, list[dict]] = {}
    for rec in recipes:
        if rec["originalId"] in SAME_PICTURE and rec.get("cover"):
            rec["cover"] = None
            rec.pop("coverCredit", None)
            drawn += 1
        if rec.get("cover"):
            groups.setdefault(cover_key(rec), []).append(rec)

    def fit(rec: dict):
        c, a = rec.get("coverCredit") or {}, _name_bits(rec["title"])
        b = _name_bits(c.get("dish") or rec["title"])
        return c.get("match") != "SIMILAR", len(a & b) / len(a | b) if a | b else 0, -len(rec["title"]), rec["originalId"]

    for same in groups.values():
        best = max(same, key=fit)
        for rec in same:
            if rec is not best:
                rec["cover"] = None
                rec.pop("coverCredit", None)
                drawn += 1
    return n, drawn


def apply_ai(recipes: list[dict]) -> int:
    """참고 사진도 없는 레시피에 AI 생성 이미지(gen_ai_covers.mjs 결과)를 붙인다. 화면에는 'AI 생성 이미지'로 표시된다.
    apply_commons 다음에 부른다(예전 AI 이미지는 apply_commons 가 먼저 뗀다)."""
    path = os.path.join(EXTRA, "ai_covers.json")
    found = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    n = 0
    for rec in recipes:
        c = found.get(rec["originalId"])
        if rec.get("cover") or not c or not os.path.isfile(os.path.join(AI_DIR, c["file"])):
            continue
        rec["cover"] = "/seed/public/ai/" + c["file"]
        rec["coverCredit"] = OrderedDict([("author", c.get("model") or "AI"), ("license", "AI"), ("licenseUrl", None),
                                          ("sourceUrl", None), ("site", "OpenAI"), ("match", "AI"), ("dish", None)])
        n += 1
    return n


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    doc = json.load(open(OUT, encoding="utf-8"), object_pairs_hook=OrderedDict)
    keep = [r for r in doc["recipes"] if not r["originalId"].startswith(("DOC-", OM_PREFIX)) and r["sourceKey"] not in ("KFI", "MAFF", "SOTDAM_SCHOOL", "WIKIM", "RDA", "MAFRA", "USDA", "WIKIBOOKS", "MAFF_TRAD", "CJCB", "NHLBI", "BOSTON1910", "UNITOOLS")]
    kfi, maff = kfi_records(), maff_records()
    school = authored_records("sotdam_school.json", SOTDAM_SCHOOL, "KR-SOTDAM-SCHOOL-", ["SCHOOL"])
    wikim_src = {str(x["seq"]): x for x in json.load(open(os.path.join(EXTRA, "wikim_kimchi_facts.json"), encoding="utf-8"))}         if os.path.isfile(os.path.join(EXTRA, "wikim_kimchi_facts.json")) else {}
    kimchi = authored_records("wikim_kimchi.json", WIKIM, "KR-WIKIM-", [],
                              url_of=lambda d: (wikim_src.get(str(d["key"])) or {}).get("url"),
                              region_of=lambda d: kr_region((wikim_src.get(str(d["key"])) or {}).get("region")))
    titles = {norm(r["title"]) for r in keep + kfi + school + kimchi if r.get("country") == "KR"}
    rda, rda_dup = rda_records(titles)
    # 농식품 포털 레시피는 한식이 아닌 것도 있어 모든 기존 레시피 이름과 겹치는지 본다
    all_titles = {norm(r["title"]) for r in keep + kfi + maff + school + kimchi + rda}
    mafra, mafra_dup, mafra_skip = mafra_records(all_titles)
    # 급식 팁은 농식품 포털 레시피를 넣기 전 목록에만 붙인다(이름이 같은 새 레시피로 기존 팁이 옮겨 가지 않게)
    matched, missing = apply_school(keep + kfi + maff + school + kimchi + rda)
    # 영어 원문을 옮긴 레시피(USDA 먼저 — 퍼블릭 도메인이라 같은 이름이면 USDA를 남긴다). 이름 겹침은 모든 레시피 기준
    taken = {norm(r["title"]) for r in keep + kfi + maff + school + kimchi + rda + mafra}
    usda, usda_why = usda_records(taken)
    wiki, wiki_why = wikibooks_records(taken)
    jp_titles = taken | {norm(r["title"]) for r in usda + wiki}
    trad = [r for r in maff_trad_records() if norm(r["title"]) not in jp_titles]
    cjcb = [r for r in cjcb_records() if norm(r["title"]) not in jp_titles | {norm(x["title"]) for x in trad}]
    us_titles = jp_titles | {norm(r["title"]) for r in trad + cjcb}
    nhlbi = [r for r in nhlbi_records() if norm(r["title"]) not in us_titles]
    boston = [r for r in boston_records() if norm(r["title"]) not in us_titles | {norm(x["title"]) for x in nhlbi}]
    docs, doc_sources = docs_records(us_titles | {norm(r["title"]) for r in nhlbi + boston})
    unitools, unitools_why = unitools_records(us_titles | {norm(r["title"]) for r in nhlbi + boston + docs})
    more, more_sources, more_why = open_more_records({norm(r["title"]) for r in keep + kfi + maff + school + kimchi + rda + mafra + usda + wiki + trad + cjcb + nhlbi + boston + docs + unitools},
                                                     list(doc["sources"]) + doc_sources)
    recipes = keep + kfi + maff + school + kimchi + rda + mafra + usda + wiki + trad + cjcb + nhlbi + boston + docs + unitools + more
    rights.generic_titles(recipes)  # 사진을 빌려 올 때 요리 이름으로도 쓰이므로 먼저
    mfds_enriched = enrich_mfds(recipes)
    commons_covers = apply_commons(recipes)
    regional_covers = apply_regional(recipes)
    fill_covers = apply_fill(recipes)
    print("비슷한 요리 사진", apply_similar(recipes))
    ai_covers = apply_ai(recipes)
    # 사진을 다 붙인 뒤에 뺀다(빠지는 레시피의 자유 라이선스 사진을 빌려 쓴 레시피가 있다)
    recipes, no_rights, originals_hidden = rights.apply_rights(recipes)
    recipes, not_ok, photos_removed = rights.gate(recipes)
    print("요리마다 다른 사진: 새로 붙임 %d · 겹쳐서 그림 표지로 %d" % apply_unique(recipes))
    no_rights += not_ok
    for r in recipes:  # 급식 팁이 바뀐 레시피의 해시 다시
        r.pop("hash", None)
        r["hash"] = P.content_hash(r)
    recipes.sort(key=lambda r: r["originalId"])
    doc["sources"] = [s for s in doc["sources"] if s["key"] not in ("KFI", "MAFF", "EAT", "SOTDAM_SCHOOL", "WIKIM", "RDA", "MAFRA", "USDA", "WIKIBOOKS", "MAFF_TRAD", "CJCB", "NHLBI", "BOSTON1910")] + [KFI, MAFF, EAT, SOTDAM_SCHOOL, WIKIM, RDA] \
        + ([MAFRA] if mafra else []) + ([USDA] if usda else []) + ([WIKIBOOKS] if wiki else []) + ([MAFF_TRAD] if trad else []) + ([CJCB] if cjcb else []) + ([NHLBI] if nhlbi else []) + ([BOSTON] if boston else [])
    doc["sources"] = [s for s in doc["sources"] if s["key"] not in {m["key"] for m in doc_sources} | {"UNITOOLS"}] + doc_sources + ([UNITOOLS] if unitools else [])
    have = {s["key"] for s in doc["sources"]}
    doc["sources"] = [next((m for m in more_sources if m["key"] == s["key"] and m in OPEN_MORE.values()), s) for s in doc["sources"]] + [m for m in more_sources if m["key"] not in have]
    if docs and not wiki and any(r["sourceKey"] == "WIKIBOOKS" for r in docs) and not any(s["key"] == "WIKIBOOKS" for s in doc["sources"]):
        doc["sources"].append(WIKIBOOKS)
    for key, got in (("MAFF_TRAD", trad), ("CJCB", cjcb), ("NHLBI", nhlbi), ("BOSTON1910", boston)):
        doc["summary"].pop(key, None)
        if got:
            doc["summary"][key] = OrderedDict([("input", len(got)), ("kept", len(got)), ("droppedDuplicates", 0), ("skipped", OrderedDict())])
    if school:
        doc["summary"]["SOTDAM_SCHOOL"] = OrderedDict([("input", len(school)), ("kept", len(school)), ("droppedDuplicates", 0), ("skipped", OrderedDict())])
    if kimchi:
        doc["summary"]["WIKIM"] = OrderedDict([("input", len(wikim_src) or len(kimchi)), ("kept", len(kimchi)), ("droppedDuplicates", 0),
                                               ("skipped", OrderedDict([("NO_FACTS", len(wikim_src) - len(kimchi))]) if len(wikim_src) > len(kimchi) else OrderedDict())])
    doc["summary"]["KFI"] = OrderedDict([("input", 30), ("kept", len(kfi)), ("droppedDuplicates", 0), ("skipped", OrderedDict())])
    if maff:
        doc["summary"]["MAFF"] = OrderedDict([("input", len(json.load(open(os.path.join(EXTRA, "maff_ko.json"), encoding="utf-8")))),
                                              ("kept", len(maff)), ("droppedDuplicates", 0), ("skipped", OrderedDict())])
    doc["summary"]["EAT"] = OrderedDict([("input", matched + len(missing)), ("kept", matched), ("droppedDuplicates", 0),
                                         ("skipped", OrderedDict([("NO_MATCHING_RECIPE", len(missing))]) if missing else OrderedDict())])
    if rda:
        doc["summary"]["RDA"] = OrderedDict([("input", len(rda) + rda_dup), ("kept", len(rda)), ("droppedDuplicates", rda_dup), ("skipped", OrderedDict())])
    doc["summary"].pop("MAFRA", None)
    if mafra:
        doc["summary"]["MAFRA"] = OrderedDict([("input", len(mafra) + mafra_dup + mafra_skip), ("kept", len(mafra)), ("droppedDuplicates", mafra_dup),
                                               ("skipped", OrderedDict([("NO_INGREDIENTS_OR_STEPS", mafra_skip)]) if mafra_skip else OrderedDict())])
    for key, got, why in (("USDA", usda, usda_why), ("WIKIBOOKS", wiki, wiki_why), ("UNITOOLS", unitools, unitools_why)):
        doc["summary"].pop(key, None)
        if got:
            doc["summary"][key] = OrderedDict([("input", len(got) + sum(why.values())), ("kept", len(got)),
                                               ("droppedDuplicates", why.pop("DUPLICATE_TITLE", 0)), ("skipped", why)])
    for m in OPEN_MORE.values():
        w = OrderedDict(more_why.get(m["key"], {}))
        n = sum(r["sourceKey"] == m["key"] for r in more)
        doc["summary"].pop(m["key"], None)
        if n:
            doc["summary"][m["key"]] = OrderedDict([("input", n + sum(w.values())), ("kept", n), ("droppedDuplicates", w.pop("DUPLICATE_TITLE", 0)), ("skipped", w)])
    doc["skipped"] = [x for x in doc["skipped"] if not x["reason"].startswith("THIRD_PARTY_RIGHTS")] + sorted(no_rights, key=lambda x: x["id"])
    left = {}
    for x in recipes:
        left[x["sourceKey"]] = left.get(x["sourceKey"], 0) + 1
    for key in list(doc["summary"]):
        if key in (*rights.SOURCES, "WIKIBOOKS"):
            s = doc["summary"][key]
            gone = s["kept"] - left.get(key, 0)
            s["kept"] = left.get(key, 0)
            if gone > 0:  # WIKIBOOKS 는 나라별 문서에서 온 것도 세므로 음수가 될 수 있다
                s["skipped"]["THIRD_PARTY_RIGHTS"] = gone
    import countries
    countries.apply(recipes)
    doc["recipes"] = recipes
    head = {k: v for k, v in doc.items() if k != "recipes"}
    body = json.dumps(head, ensure_ascii=False, indent=1)[:-2]
    text = body + ',\n "recipes": [\n' + ",\n".join("  " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in recipes) + "\n ]\n}\n"
    json.loads(text)
    open(OUT, "w", encoding="utf-8", newline="\n").write(text)
    print(f"KFI {len(kfi)} · MAFF {len(maff)} · 솥담 급식 {len(school)} · 김치 {len(kimchi)} · 급식 팁 붙임 {matched} · 맞는 레시피 없음 {len(missing)}: {', '.join(missing)}")
    print(f"농진청 이달의 식재료 {len(rda)} (같은 이름이라 뺌 {rda_dup})")
    print(f"농식품 포털 레시피 {len(mafra)} (같은 이름이라 뺌 {mafra_dup} · 재료·과정 없음 {mafra_skip})")
    print(f"USDA {len(usda)} {dict(usda_why)} · Wikibooks {len(wiki)} {dict(wiki_why)} · 식약처 영양·팁 보강 {mfds_enriched} · 참고 사진 {commons_covers} · 지역 사진 {regional_covers} · 채운 사진 {fill_covers} · AI 이미지 {ai_covers}")
    print(f"伝統食図鑑 {len(trad)} · 1914 요리책 {len(cjcb)} · 지역 공식 사진 {regional_covers}")
    print(f"UniTools {len(unitools)} {dict(unitools_why)}")
    print(f"추가 레시피 모음 {len(more)} {[(k, dict(v)) for k, v in more_why.items()]}")
    print(f"NHLBI {len(nhlbi)} · 1910 보스턴 요리책 {len(boston)}")
    by = {}
    for r in docs:
        by[r["country"]] = by.get(r["country"], 0) + 1
    print(f"나라별 문서 레시피 {len(docs)} {by}")
    rights.write_ledger(recipes, os.path.join(HERE, "rights-ledger.csv"))
    print(f"권리 판정에서 뺀 레시피 {len(not_ok)} · 뺀 사진 {photos_removed}")
    print(f"제3자 권리로 뺌 {len(no_rights)} · 일본어 원문 숨김 {originals_hidden}")
    print(f"합계 {len(recipes)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
