#!/usr/bin/env python3
"""
공개 레시피 파일(public-recipes.json)에 추가 출처를 합친다. prepare_public_recipes.py 다음에 돌린다.
    python -I tools/import/add_extra_sources.py
입력(tools/import/extra/, 원본에서 뽑아 저장소에 둔 사실 정보):
- kfi_rice.json            한식진흥원 「한식 정밀레시피(밥류)」 30건(HWPX → 표 추출) — 공공누리 제1유형(출처표시)
- eat_school_meals.csv     aT 학교급식전자조달시스템 「공공급식 요리별 요리방법 및 1인당 제공량」 64건 — 이용허락범위 제한 없음
                           (재료·순서가 없는 팁 자료라 레시피로 만들지 않고, 같은 이름의 레시피에 '급식 팁'·1인 제공량·급식 메뉴 테마를 붙인다)
- maff_ko.json             일본 농림수산성 「うちの郷土料理」 한국어 정리본 — 公共データ利用規約 第1.0版(PDL1.0), 출처·가공 표시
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


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    doc = json.load(open(OUT, encoding="utf-8"), object_pairs_hook=OrderedDict)
    keep = [r for r in doc["recipes"] if r["sourceKey"] not in ("KFI", "MAFF", "SOTDAM_SCHOOL", "WIKIM", "RDA")]
    kfi, maff = kfi_records(), maff_records()
    school = authored_records("sotdam_school.json", SOTDAM_SCHOOL, "KR-SOTDAM-SCHOOL-", ["SCHOOL"])
    wikim_src = {str(x["seq"]): x for x in json.load(open(os.path.join(EXTRA, "wikim_kimchi_facts.json"), encoding="utf-8"))}         if os.path.isfile(os.path.join(EXTRA, "wikim_kimchi_facts.json")) else {}
    kimchi = authored_records("wikim_kimchi.json", WIKIM, "KR-WIKIM-", [],
                              url_of=lambda d: (wikim_src.get(str(d["key"])) or {}).get("url"),
                              region_of=lambda d: kr_region((wikim_src.get(str(d["key"])) or {}).get("region")))
    titles = {norm(r["title"]) for r in keep + kfi + school + kimchi if r.get("country") == "KR"}
    rda, rda_dup = rda_records(titles)
    recipes = keep + kfi + maff + school + kimchi + rda
    matched, missing = apply_school(recipes)
    for r in recipes:  # 급식 팁이 바뀐 레시피의 해시 다시
        r.pop("hash", None)
        r["hash"] = P.content_hash(r)
    recipes.sort(key=lambda r: r["originalId"])
    doc["sources"] = [s for s in doc["sources"] if s["key"] not in ("KFI", "MAFF", "EAT", "SOTDAM_SCHOOL", "WIKIM", "RDA")] + [KFI, MAFF, EAT, SOTDAM_SCHOOL, WIKIM, RDA]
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
    doc["recipes"] = recipes
    head = {k: v for k, v in doc.items() if k != "recipes"}
    body = json.dumps(head, ensure_ascii=False, indent=1)[:-2]
    text = body + ',\n "recipes": [\n' + ",\n".join("  " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in recipes) + "\n ]\n}\n"
    json.loads(text)
    open(OUT, "w", encoding="utf-8", newline="\n").write(text)
    print(f"KFI {len(kfi)} · MAFF {len(maff)} · 솥담 급식 {len(school)} · 김치 {len(kimchi)} · 급식 팁 붙임 {matched} · 맞는 레시피 없음 {len(missing)}: {', '.join(missing)}")
    print(f"농진청 이달의 식재료 {len(rda)} (같은 이름이라 뺌 {rda_dup})")
    print(f"합계 {len(recipes)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
