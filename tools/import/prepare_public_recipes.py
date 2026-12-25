#!/usr/bin/env python3
"""
v6 공개 레시피 가져오기 준비 스크립트.

    python -I tools/import/prepare_public_recipes.py <dataset_dir> <translations_dir> [--out=<file>]
    python -I tools/import/prepare_public_recipes.py --self-test

- <dataset_dir>: recipes_world_dataset (README.md, recipes.json, images/)
- <translations_dir>: 세계 레시피 번역 결과(out-*.json, [{id, skip, skipReason, title_ko, ...}]). 없거나 비어 있으면 세계 레시피는 건너뛴다.

결과(저장소 안, 스크립트 위치 기준):
- apps/api/src/main/resources/import/public-recipes.json  — 서버(PublicRecipeImporter)가 읽는 정규화 파일
- apps/api/src/main/resources/static/seed/public/{kr|world}/<file>  — 남긴 레시피가 쓰는 대표 사진만(쓰지 않게 된 파일은 지운다)

결정적·멱등: 같은 입력이면 같은 바이트를 쓰고, 사진은 내용이 바뀐 것만 복사한다. 입력 파일은 데이터로만 읽는다.
식약처 단계 사진은 외부 주소라 쓰지 않는다(대표 사진 사본만).
"""
from __future__ import annotations

import glob
import hashlib
import json
import os
import re
import shutil
import sys
from collections import Counter, OrderedDict

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT_JSON = os.path.join(REPO, "apps", "api", "src", "main", "resources", "import", "public-recipes.json")
OUT_IMG = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public")
FORMAT_VERSION = 1
MAX_NON_WEBP_BYTES = 1_000_000  # 변환 도구 없이 복사하는 PNG/JPG는 이 크기까지만(저장소를 가볍게)

SOURCES = OrderedDict([
    ("MFDS_COOKRCP01", {
        "key": "MFDS", "kind": "PUBLIC_DATA", "name": "식품의약품안전처 조리식품의 레시피 DB",
        "url": "https://www.data.go.kr/data/15060073/openapi.do",
        "license": "공공데이터 이용허락범위 제한 없음(출처 표시)",
        "attribution": "식품의약품안전처 「조리식품의 레시피 DB」(COOKRCP01), 식품안전나라 / 공공데이터포털(data.go.kr/data/15060073)",
        "language": "ko", "folder": "kr"}),
    ("based.cooking", {
        "key": "BASED", "kind": "PUBLIC_DOMAIN", "name": "based.cooking",
        "url": "https://based.cooking/",
        "license": "퍼블릭 도메인(Unlicense)",
        "attribution": "based.cooking contributors — github.com/lukesmithxyz/based.cooking (퍼블릭 도메인 레시피를 솥담이 번역)",
        "language": "en", "folder": "world"}),
    ("danmunz/recipes", {
        "key": "DANMUNZ", "kind": "PUBLIC_DOMAIN", "name": "danmunz/recipes",
        "url": "https://github.com/danmunz/recipes",
        "license": "퍼블릭 도메인(저작자 기증)",
        "attribution": "Dan Munz — github.com/danmunz/recipes (퍼블릭 도메인 레시피를 솥담이 번역)",
        "language": "en", "folder": "world"}),
])

COURSES = {"RICE", "NOODLE", "MAIN", "SIDE", "SOUP", "SALAD", "BREAD", "DESSERT", "DRINK", "SAUCE", "PRESERVE"}
CATEGORIES = {"COOKING", "BAKING", "FERMENTATION"}
LEVELS = {"EASY", "MEDIUM", "CHALLENGE"}
METHODS = {"BOIL", "STIR_FRY", "STEAM", "GRILL", "FRY", "OTHER"}
MFDS_COURSE = {"반찬": "SIDE", "일품": "MAIN", "후식": "DESSERT", "밥": "RICE", "국&찌개": "SOUP"}
MFDS_METHOD = {"끓이기": "BOIL", "볶기": "STIR_FRY", "찌기": "STEAM", "굽기": "GRILL", "튀기기": "FRY", "기타": "OTHER"}
METHOD_BASE_MIN = {"BOIL": 25, "STIR_FRY": 15, "STEAM": 30, "GRILL": 25, "FRY": 25, "OTHER": 15}
DISTILL = ("증류", "소줏고리", "distill", "moonshine", "蒸留", "蒸馏")

# ───────── 재료 한 줄 나누기(식약처 ingredients_raw) ─────────

GROUP_WORDS = {"재료", "주재료", "부재료", "기본재료", "추가재료", "양념", "양념장", "소스", "육수", "국물", "장식", "고명", "반죽",
               "드레싱", "토핑", "속재료", "곁들임", "시럽", "튀김옷", "밑간", "절임", "데코", "가니쉬", "소스재료", "양념재료", "필링", "크림"}
SERVINGS_RE = re.compile(r"^\[?\s*(\d+)\s*인분\s*(?:기준)?\s*\]?")
LATIN_UNIT = r"(?:kg|mg|g|ml|mL|ML|L|l|cc|Ts|ts|T|t|cm|m)(?![a-zA-Z])"
HANGUL_UNIT = r"(?:컵|큰술|작은술|숟가락|스푼|개|쪽|알|장|대|줌|모|마리|뿌리|송이|봉지|봉|통|팩|캔|토막|줄기|포기|공기|그릇|방울|꼬집|줄|조각|덩이|단)(?=씩|[^가-힣]|$)"
FRAC_CH = "½⅓⅔¼¾⅕⅛"
ONE_NUM = r"(?:\d+(?:[./]\d+)?[" + FRAC_CH + r"]?|[" + FRAC_CH + r"])"
NUM = ONE_NUM + r"(?:\s*[~\-]\s*" + ONE_NUM + r")?"
VAGUE = r"(?:약간|적당량|적당히|적당|조금|소량|한\s?꼬집|꼬집|취향껏|기호에\s?따라)"
# 단위가 있는 수(이름 속 숫자 '7곡'과 구분), 단위 없는 수(줄 끝·괄호 앞·띄어 쓴 낱말 앞 — 식약처 일부는 g을 생략), '약간' 같은 말
QTY_RE = re.compile(r"(?P<vague>" + VAGUE + r")|(?P<num>" + NUM + r")\s*(?P<unit>" + LATIN_UNIT + "|" + HANGUL_UNIT + r")"
                    r"|(?<![\d.])(?P<bare>" + NUM + r")(?=\s*$|\s*\(|\s+[가-힣])")
GRAM_RE = re.compile(r"(" + NUM + r")\s*(kg|mg|g|ml|mL|ML|L|l|cc|m)(?![a-zA-Z])")
SPOON_RE = re.compile(r"(" + NUM + r")\s*(컵|큰술|작은술|숟가락|스푼|Ts|ts|T|t)(?![a-zA-Z])")
COUNT_RE = re.compile(r"(" + NUM + r")\s*(개|쪽|알|장|대|줌|모|마리|뿌리|송이|봉지|봉|통|팩|캔|토막|줄기|포기|공기|그릇|조각|덩이|단)(?=씩|[^가-힣]|$)")
BARE_RE = re.compile(r"^(" + NUM + r")\s*(?:\(.*\))?$")
FRACTIONS = {"½": ".5", "⅓": ".33", "⅔": ".67", "¼": ".25", "¾": ".75", "⅕": ".2", "⅛": ".125"}
LEAD_MARKS = "●○■□◆◇▶▷※*\"'“”‘’•·-–+>"


def norm_text(s: str) -> str:
    return s.replace(" ", " ").replace("：", ":").replace("（", "(").replace("）", ")")


DENSITY = [  # 이름에 들어간 말 → g/ml (큰술·컵을 g으로 바꿀 때)
    (("고춧가루",), 0.45), (("밀가루", "부침가루", "튀김가루", "전분", "녹말", "가루"), 0.55), (("설탕",), 0.85), (("소금",), 1.2),
    (("깨",), 0.6), (("꿀", "올리고당", "물엿", "조청", "시럽"), 1.35), (("고추장", "된장", "쌈장", "춘장"), 1.2),
    (("간장", "액젓", "식초", "맛술", "미림", "청주"), 1.1), (("기름", "식용유", "올리브유", "카놀라유", "포도씨유", "현미유", "대두유", "해바라기유", "유채유", "오일", "버터"), 0.9), (("마요네즈",), 0.95),
]
SPOON_ML = {"컵": 200.0, "큰술": 15.0, "숟가락": 15.0, "스푼": 15.0, "Ts": 15.0, "T": 15.0, "작은술": 5.0, "ts": 5.0, "t": 5.0}
COUNT_G = [  # (이름 말, 단위 또는 None) → 한 단위 g
    (("메추리알",), None, 10), (("달걀", "계란"), None, 50), (("방울토마토",), None, 15), (("양파",), None, 200), (("감자",), None, 150),
    (("고구마",), None, 200), (("당근",), None, 150), (("토마토",), None, 150), (("레몬",), None, 100), (("사과",), None, 250),
    (("배",), "개", 400), (("오이",), None, 200), (("애호박",), None, 300), (("가지",), None, 150), (("파프리카",), None, 150),
    (("피망",), None, 100), (("청양고추", "홍고추", "풋고추", "고추"), None, 10), (("새송이",), None, 80), (("표고",), None, 20),
    (("양송이",), None, 20), (("마늘",), None, 5), (("대추",), None, 4), (("잣",), None, 0.3), (("깻잎",), None, 2), (("김",), "장", 2.5),
    (("어묵",), None, 40), (("상추",), None, 10), (("대파",), None, 100), (("쪽파",), None, 10), (("두부",), "모", 300),
    (("오징어",), None, 250), (("새우",), None, 20), (("인삼",), None, 50), (("밥",), "공기", 210), (("젤라틴",), None, 2),
]
GENERIC_COUNT_G = {"줌": 30, "모": 300, "공기": 210, "그릇": 300}


def to_number(s: str) -> float | None:
    s = s.replace(" ", "")
    for k, v in FRACTIONS.items():  # '1⅓' → 1.33, '½' → 0.5 (원문 글자는 양 표기에 그대로 남긴다)
        s = re.sub(r"(?<=\d)" + k, v, s)
        s = s.replace(k, "0" + v)
    parts = re.split(r"[~\-]", s)
    vals = []
    for p in parts:
        if not p:
            continue
        try:
            if "/" in p:
                a, b = p.split("/", 1)
                vals.append(float(a) / float(b))
            else:
                vals.append(float(p))
        except (ValueError, ZeroDivisionError):
            return None
    return sum(vals) / len(vals) if vals else None


def density(name: str) -> float:
    if name.strip() == "물" or name.startswith("물"):
        return 1.0
    for words, d in DENSITY:
        if any(w in name for w in words):
            return d
    return 1.0


def grams_of(name: str, amount: str) -> float | None:
    """원문 양 → g(모르면 None). g·ml 표기가 먼저, 다음 큰술·컵, 다음 개수."""
    if not amount:
        return None
    # "1과 1/2큰술"을 1/2큰술로 읽지 않게 하나의 수로 합친다
    amount = re.sub(r"(\d+)\s*[과와]\s*(\d+)/(\d+)", lambda k: f"{int(k[1]) + int(k[2]) / max(1, int(k[3])):.3f}", amount)
    m = GRAM_RE.search(amount)
    if m:
        v = to_number(m.group(1))
        if v is None:
            return None
        u = m.group(2)
        if u == "kg":
            v *= 1000
        elif u == "mg":
            v /= 1000
        elif u in ("ml", "mL", "ML", "cc", "m"):
            v *= density(name) if not name.startswith("물") else 1.0
        elif u in ("L", "l"):
            v *= 1000 * density(name)
        return round(v, 2)
    m = SPOON_RE.search(amount)
    if m:
        v = to_number(m.group(1))
        return None if v is None else round(v * SPOON_ML[m.group(2)] * density(name), 1)
    m = COUNT_RE.search(amount)
    if m:
        v = to_number(m.group(1))
        unit = m.group(2)
        if v is None:
            return None
        for words, u, g in COUNT_G:
            if (u is None or u == unit) and any(w in name for w in words):
                return round(v * g, 1)
        if unit in GENERIC_COUNT_G:
            return round(v * GENERIC_COUNT_G[unit], 1)
    return None


def split_depth0(s: str, seps: str = ",") -> list[str]:
    out, buf, depth = [], [], 0
    for ch in s:
        if ch in "([{（":
            depth += 1
        elif ch in ")]}）":
            depth = max(0, depth - 1)
        if ch in seps and depth == 0:
            out.append("".join(buf))
            buf = []
        else:
            buf.append(ch)
    out.append("".join(buf))
    return out


def balanced_paren_tail(s: str):
    """s 가 '이름(내용)' 꼴이면 (이름, 내용). 괄호 짝이 맞는 마지막 괄호만."""
    s = s.rstrip()
    if not s.endswith(")"):
        return None
    depth = 0
    for i in range(len(s) - 1, -1, -1):
        if s[i] == ")":
            depth += 1
        elif s[i] == "(":
            depth -= 1
            if depth == 0:
                return s[:i].rstrip(), s[i + 1:-1].strip()
    return None


def clean_name(n: str) -> tuple[str, str | None]:
    """이름 정리 + 이름 속 괄호 설명은 note로. 짝이 안 맞는 '(' 같은 잘림·앞 표식을 지운다."""
    n = n.strip().lstrip(LEAD_MARKS).strip().strip(",:").strip()
    n = re.sub(r"\s+(각|씩)$", "", n)
    note = None
    tail = balanced_paren_tail(n)
    if tail and tail[0]:
        n, note = tail
        n = re.sub(r"\s+(각|씩)$", "", n)
    m = re.match(r"^((?:\d+|두|세|네)\s*가지\s*색?)\s+(.+)$", n)  # '2가지색 파프리카'
    if m:
        n, note = m.group(2), ", ".join(x for x in [m.group(1), note] if x)
    n = re.sub(r"[(\[]+[^)\]]*$", "", n).strip() if n.count("(") > n.count(")") or n.count("[") > n.count("]") else n
    n = n.replace("[", " ").replace("]", " ")
    if n.count("(") != n.count(")"):
        n = n.replace("(", " ").replace(")", " ")
    n = re.sub(r"[①-⑳]+$", "", n)  # '설탕①'
    n = re.sub(r"\s+", " ", n).strip(" ,·:")
    return n, (note or None)


def parse_item(s: str, rest_is_group: bool = False) -> list[dict]:
    """'고구마 100g(1/2개)' · '소고기(등심, 120g)' · '마늘2g' · '소금 약간' · '계란 32.5g 후추 0.1g'(쉼표 빠짐) → 재료 줄들.
    rest_is_group: 양 뒤에 남는 말을 다음 묶음 이름으로 본다('소금 0.3g 겨자초장:' 의 '겨자초장')."""
    s = s.strip().strip(",").strip()
    if not s:
        return []
    tail = balanced_paren_tail(s)
    if tail and tail[0] and not QTY_RE.search(tail[0]):
        # 이름(내용) 꼴: 내용 안에서 양을 찾고 나머지는 설명
        name, inside = tail
        parts = [p.strip() for p in split_depth0(inside) if p.strip()]
        amount_parts, notes = [], []
        for p in parts:
            m = QTY_RE.search(p)
            if m:
                before = p[:m.start()].strip()
                if before:
                    notes.append(before)
                amount_parts.append(p[m.start():].strip())
            else:
                notes.append(p)
        prefixed = sum(1 for p in parts if (mm := QTY_RE.search(p)) and p[:mm.start()].strip())
        if prefixed >= 2:  # '멸치국물(물 300, 건멸치 2.5)' 처럼 만드는 재료 목록이면 양이 아니라 설명
            amount_parts, notes = [], [inside]
        if amount_parts:
            # '20개, 130g' → '130g(20개)' 처럼 g 표기를 앞에
            grams_first = sorted(amount_parts, key=lambda a: 0 if GRAM_RE.search(a) else 1)
            amount = grams_first[0] + ("(" + ", ".join(grams_first[1:]) + ")" if len(grams_first) > 1 else "")
        else:
            amount = ""
        nm, n2 = clean_name(name)
        note = ", ".join([x for x in [n2] + notes if x]) or None
        return [item(nm, amount, note)]
    m = QTY_RE.search(s)
    if not m:
        nm, note = clean_name(s)
        if rest_is_group:
            return [{"_groupOnly": nm}] if nm else []
        return [item(nm, "", note)]
    if m.start() == 0:
        after = s[m.end():].strip()
        if not after:  # 양만 있는 조각('12g') — 앞 줄에 붙인다
            return [{"_amountOnly": m.group(0).strip()}]
        return [item(clean_name(after)[0], m.group(0).strip(), None)]  # '1/2개 양파'
    name = s[:m.start()]
    rest = s[m.end():]
    amount = m.group(0).strip()
    r = rest.lstrip()
    if r.startswith("("):  # 바로 뒤의 괄호(가정 계량)는 양에 붙인다: '100g(1/2개)'
        depth, j = 0, 0
        for j, ch in enumerate(r):
            if ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
                if depth == 0:
                    break
        amount += r[:j + 1]
        rest = r[j + 1:]
    nm, note = clean_name(name)
    out = [item(nm, amount, note)]
    if m.group("bare"):
        out[0]["_bare"] = True
    rest = rest.strip().lstrip(")").strip()
    if rest:
        if QTY_RE.search(rest):
            out.extend(parse_item(rest, rest_is_group))
        elif rest_is_group or rest.strip(":") in GROUP_WORDS:
            out.append({"_groupOnly": clean_name(rest)[0]})
        elif rest in ("씩", "각"):
            pass
        else:
            out[0]["note"] = ", ".join([x for x in [out[0]["note"], rest] if x])
    return out


def item(name: str, amount: str, note: str | None) -> dict:
    return {"name": name, "amount": amount, "grams": grams_of(name, amount), "note": note}


GROUP_PREFIX_RE = re.compile(r"^(" + "|".join(sorted(GROUP_WORDS, key=len, reverse=True)) + r")\d*\s+(.+)$")
PAREN_GROUP_RE = re.compile(r"^\(([^()]{1,12})\)\s*(.+)$")


def parse_mfds_ingredients(raw: str) -> tuple[list[dict], int | None]:
    """식약처 ingredients_raw → [{group, name, amount, grams, note}], 원문 맨 앞에 적힌 인분(없으면 None)"""
    servings = None
    group = ""
    out: list[dict] = []

    def emit(parsed: list[dict]):
        nonlocal group
        for it in parsed:
            if "_groupOnly" in it:
                if it["_groupOnly"]:
                    group = it["_groupOnly"].replace(" ", "")
                continue
            if "_amountOnly" in it:
                if out and not out[-1]["amount"]:
                    out[-1]["amount"] = it["_amountOnly"]
                    out[-1]["grams"] = grams_of(out[-1]["name"], it["_amountOnly"])
                continue
            if it["name"] and re.search(r"[가-힣A-Za-z]", it["name"]):
                it["group"] = group
                out.append(it)

    for line in norm_text(raw or "").splitlines():
        line = line.strip().lstrip(LEAD_MARKS).strip()
        if not line:
            continue
        sm = SERVINGS_RE.search(line)
        if sm:
            servings = servings or int(sm.group(1))
            line = line[sm.end():].strip()
            if not line:
                continue
        line = re.sub(r"\[?\s*소스\s*소개\s*\]?", " ", line)
        line = re.sub(r"\(\s*\d+\s*인분\s*\)", "", line)  # 소스 묶음의 '(5인분)'은 레시피 인원이 아니다
        line = re.sub(r"\[?\s*\d+\s*인분\s*(?:기준)?\s*\]?", " ", line)
        # [묶음] 표시로 줄을 나눈다: '빵가루 4g[크루퉁]파슬리 2g'
        segments, pos = [], 0
        for bm in re.finditer(r"\[([^\]]*)\]", line):
            segments.append((None, line[pos:bm.start()]))
            segments.append((bm.group(1).strip(), None))
            pos = bm.end()
        segments.append((None, line[pos:]))
        for label, text in segments:
            if label is not None:
                if label and not re.fullmatch(r"\d+\s*인분", label):
                    group = label.replace(" ", "")
                continue
            text = text.strip().lstrip(LEAD_MARKS).strip()
            if not text:
                continue
            if "," not in text and ":" not in text and not QTY_RE.search(text):
                group = text.strip(" :").replace(" ", "")  # 묶음 제목 줄('고구마맛탕', '양념장', '주재료')
                continue
            for idx, p in enumerate(x for x in split_depth0(text) if x.strip()):
                p = p.strip().lstrip(LEAD_MARKS).strip()
                # '양념장 : 간 홍고추 10g' · '소금 0.3g 겨자초장:겨자가루 1.5g'
                parts = split_depth0(p, ":>")
                if len(parts) >= 2:
                    left, right = parts[0].strip(), ":".join(parts[1:]).strip()
                    if QTY_RE.search(left):
                        emit(parse_item(left, rest_is_group=True))
                    elif left:
                        group = clean_name(left)[0].replace(" ", "") or group
                    p = right
                    if not p:
                        continue
                gm = PAREN_GROUP_RE.match(p) or (GROUP_PREFIX_RE.match(p) if idx == 0 or len(parts) >= 2 else None)
                if gm and QTY_RE.search(gm.group(2)):
                    group = gm.group(1)
                    p = gm.group(2)
                emit(parse_item(p))
    # 단위 없는 수: 대부분이 그렇게 적힌 레시피(식약처 일부)는 g, 아니면 개수로 보고 그램은 비운다
    bare = [i for i in out if i.pop("_bare", False)]
    as_grams = len(bare) * 2 >= len(out) and len(bare) > 0
    for i in bare:
        m = BARE_RE.match(i["amount"])
        v = to_number(m.group(1)) if m else None
        if as_grams and v is not None and "/" not in m.group(1):
            i["grams"] = round(v, 2)
            i["amount"] = m.group(1) + "g" + i["amount"][len(m.group(1)):].strip()
        else:
            i["grams"] = grams_of(i["name"], (m.group(1) + "개") if m else i["amount"])
    return out, servings


# ───────── 분류·시간·난이도 ─────────

FERMENT_WORDS = ("김치", "깍두기", "장아찌", "식혜", "물김치", "동치미", "피클", "겉절이", "섞박지", "석박지", "젓갈", "막걸리", "요거트", "요구르트",
                 "매실청", "유자청", "레몬청", "식초 담그", "kimchi", "pickle", "sauerkraut", "kombucha", "kefir")
BAKING_WORDS = ("빵", "케이크", "쿠키", "머핀", "스콘", "타르트", "파이", "브라우니", "마들렌", "피낭시에", "카스텔라", "베이글", "바게트", "식빵",
                "와플", "마카롱", "브레드")
NOT_BAKING = ("빵가루", "빵부스러기", "빵 가루")


def category_of(title: str) -> str:
    t = title.replace(" ", "")
    if any(w in t for w in FERMENT_WORDS):
        return "FERMENTATION"
    if any(w in t for w in BAKING_WORDS) and not any(w.replace(" ", "") in t for w in NOT_BAKING):
        return "BAKING"
    return "COOKING"


def course_other(title: str) -> str:
    t = title.replace(" ", "")
    for words, c in ((("주스", "스무디", "라떼", "에이드", "차", "음료", "식혜", "수정과", "펀치", "셰이크"), "DRINK"),
                     (("샐러드",), "SALAD"), (("소스", "드레싱", "잼", "페스토"), "SAUCE"),
                     (("국수", "면", "파스타", "스파게티", "우동", "냉면"), "NOODLE"), (("밥", "죽", "리조또"), "RICE"),
                     (("김치", "장아찌", "피클", "절임"), "PRESERVE"), (("빵", "케이크", "쿠키"), "BREAD"),
                     (("국", "탕", "찌개", "수프", "스프"), "SOUP")):
        if any(w in t for w in words):
            return c
    return "SIDE"


TIME_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(?:~\s*(\d+(?:\.\d+)?)\s*)?(시간|분|초)(?![가-힣]*류)")


def step_timer(text: str) -> int | None:
    m = TIME_RE.search(text)
    if not m:
        return None
    pre = text[max(0, m.start() - 1):m.start()]
    if pre and pre.isdigit():
        return None
    a = float(m.group(1))
    b = float(m.group(2)) if m.group(2) else a
    v = max(a, b)
    sec = int(v * (3600 if m.group(3) == "시간" else 60 if m.group(3) == "분" else 1))
    return sec if 0 < sec <= 48 * 3600 else None


def estimate_minutes(method: str, steps: list[dict], n_ing: int) -> int:
    base = METHOD_BASE_MIN.get(method, 15) + 3 * len(steps) + max(0, n_ing - 6)
    timed = sum((s.get("timerSeconds") or 0) for s in steps) / 60.0
    m = max(base, 5 + timed + 2 * len(steps))
    m = min(m, 240)
    return int(5 * round(m / 5.0)) or 5


def level_of(n_ing: int, n_steps: int, minutes: int, method: str) -> str:
    pts = (n_ing > 8) + (n_ing > 13) + (n_steps > 6) + (n_steps > 9) + (minutes > 40) + (minutes > 80) + (method == "FRY")
    return "EASY" if pts <= 1 else "MEDIUM" if pts <= 3 else "CHALLENGE"


def method_from_text(text: str) -> str:
    t = text.lower()
    rules = [("FRY", ("deep fry", "deep-fry", "deep fried", "튀겨", "튀기")), ("STEAM", ("steam", "찜기", "쪄")),
             ("STIR_FRY", ("stir-fry", "stir fry", "sauté", "saute", "볶")),
             ("GRILL", ("bake", "roast", "grill", "broil", "oven", "구워", "굽")),
             ("BOIL", ("boil", "simmer", "끓", "삶"))]
    for code, words in rules:
        if any(w in t for w in words):
            return code
    if " fry" in t or "fry " in t or "pan-fry" in t:
        return "STIR_FRY"
    return "OTHER"


def clean_step(text: str) -> str:
    t = (text or "").replace("\r", "").replace("\n", " ")
    t = re.sub(r"(?<=[가-힣])\?(?=[가-힣])", "·", t)  # '청?홍고추' → '청·홍고추'(원본 인코딩 잘림)
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"(?<=[.다])[a-z]$", "", t)  # 원본 끝의 'a'·'b' 표식
    return t


def norm_title(t: str) -> str:
    return re.sub(r"[\s·,./_\-()&'\"!?~]+", "", (t or "").lower())


def norm_ing(n: str) -> str:
    return re.sub(r"[\s·,./_\-()]+", "", (n or "").lower())


# ───────── 레코드 만들기 ─────────

def mfds_record(r: dict, meta: dict) -> tuple[dict | None, str | None]:
    ings, servings = parse_mfds_ingredients(r.get("ingredients_raw") or "")
    if not ings:
        return None, "NO_INGREDIENTS"
    steps = []
    for s in sorted(r.get("steps") or [], key=lambda x: x.get("order") or 0):
        t = clean_step(s.get("text"))
        if t:
            st = {"text": t}
            tm = step_timer(t)
            if tm:
                st["timerSeconds"] = tm
            steps.append(st)
    if not steps:
        return None, "NO_STEPS"
    title = re.sub(r"\.{2,}", ".", (r.get("title") or "").strip())
    method = MFDS_METHOD.get((r.get("method") or "").strip(), "OTHER")
    cat_raw = (r.get("category") or "").strip()
    course = MFDS_COURSE.get(cat_raw) or course_other(title)
    minutes = estimate_minutes(method, steps, len(ings))
    out_ings = []
    for i in ings:
        g = i.get("group") or ""
        o = OrderedDict([("name", i["name"]), ("amount", i["amount"] or None), ("grams", i["grams"]), ("note", i["note"]),
                         ("group", g or None)])
        if g in ("장식", "고명", "가니쉬", "데코", "토핑"):
            o["role"] = "GARNISH"
        out_ings.append(o)
    kcal = r.get("kcal_per_serving")
    rec = OrderedDict([
        ("originalId", r["recipe_id"]), ("sourceKey", meta["key"]), ("title", title), ("summary", None),
        ("country", "KR"), ("category", category_of(title)), ("course", course), ("cookingMethod", method),
        ("level", level_of(len(ings), len(steps), minutes, method)), ("minutes", minutes), ("minutesEstimated", True),
        ("servings", servings or 1), ("officialKcal", int(round(kcal)) if isinstance(kcal, (int, float)) and kcal > 0 else None),
        ("adultOnly", False), ("cover", None), ("ingredients", out_ings), ("steps", steps), ("tips", []),
    ])
    rec["_image"] = r.get("main_image_file") or ""
    rec["_original"] = None
    return rec, None


def pick(v, allowed, default):
    if isinstance(v, str) and v.strip().upper() in allowed:
        return v.strip().upper()
    return default


KO_LEVEL = {"쉬움": "EASY", "보통": "MEDIUM", "어려움": "CHALLENGE", "초급": "EASY", "중급": "MEDIUM", "고급": "CHALLENGE"}
CUISINE_COUNTRY = {"swiss": "CH", "italian": "IT", "french": "FR", "german": "DE", "spanish": "ES", "mexican": "MX", "indian": "IN",
                   "chinese": "CN", "japanese": "JP", "korean": "KR", "thai": "TH", "vietnamese": "VN", "greek": "GR", "turkish": "TR",
                   "american": "US", "british": "GB", "english": "GB", "irish": "IE", "polish": "PL", "russian": "RU", "hungarian": "HU",
                   "romanian": "RO", "peruvian": "PE", "brazilian": "BR", "lebanese": "LB", "moroccan": "MA", "maltese": "MT",
                   "austrian": "AT", "portuguese": "PT", "swedish": "SE", "dutch": "NL", "belgian": "BE", "persian": "IR", "iranian": "IR"}


def world_record(r: dict, tr: dict, meta: dict) -> tuple[dict | None, str | None]:
    title = (tr.get("title_ko") or "").strip()
    if not title:
        return None, "TRANSLATION_INCOMPLETE"
    ings = []
    for i in tr.get("ingredients") or []:
        name = (i.get("name_ko") or "").strip()
        if not name:
            continue
        g = i.get("grams")
        o = OrderedDict([("name", name), ("amount", (i.get("amount_ko") or "").strip() or None),
                         ("grams", float(g) if isinstance(g, (int, float)) and g > 0 else None),
                         ("note", (i.get("note_ko") or "").strip() or None), ("group", None)])
        if i.get("optional"):
            o["role"] = "OPTIONAL"
        ings.append(o)
    steps = []
    for s in tr.get("steps") or []:
        t = s if isinstance(s, str) else (s.get("text") if isinstance(s, dict) else None)
        t = clean_step(t or "")
        if t:
            st = {"text": t}
            tm = step_timer(t)
            if tm:
                st["timerSeconds"] = tm
            steps.append(st)
    if not ings or not steps:
        return None, "TRANSLATION_INCOMPLETE"
    en_steps = [clean_step(s.get("text")) for s in sorted(r.get("steps") or [], key=lambda x: x.get("order") or 0) if (s.get("text") or "").strip()]
    method = method_from_text(" ".join(en_steps) + " " + (r.get("title") or ""))
    minutes = tr.get("minutes") if isinstance(tr.get("minutes"), int) and tr.get("minutes") > 0 else None
    est = minutes is None
    if est:
        minutes = estimate_minutes(method, steps, len(ings))
    servings = tr.get("servings") if isinstance(tr.get("servings"), int) and 0 < tr.get("servings") <= 50 else None
    if servings is None:
        m = re.search(r"\d+", r.get("servings") or "")
        servings = int(m.group(0)) if m and 0 < int(m.group(0)) <= 50 else 2
    country = (tr.get("country") or "").strip().upper()
    if not re.fullmatch(r"[A-Z]{2}", country):
        country = CUISINE_COUNTRY.get((r.get("cuisine") or "").strip().lower(), "ZZ")
    lvl = tr.get("level")
    level = KO_LEVEL.get(lvl.strip(), None) if isinstance(lvl, str) else None
    level = level or pick(lvl, LEVELS, level_of(len(ings), len(steps), minutes, method))
    category = pick(tr.get("category"), CATEGORIES, category_of(title))
    course = pick(tr.get("course"), COURSES, course_other(title) if category != "BAKING" else "BREAD")
    original = OrderedDict([
        ("language", meta["language"]), ("title", (r.get("title") or "").strip()),
        ("ingredients", [x.strip() for x in (r.get("ingredients_raw") or "").splitlines() if x.strip()]),
        ("steps", en_steps),
    ])
    rec = OrderedDict([
        ("originalId", r["recipe_id"]), ("sourceKey", meta["key"]), ("title", title),
        ("summary", (tr.get("summary_ko") or "").strip() or None), ("country", country), ("category", category), ("course", course),
        ("cookingMethod", method), ("level", level), ("minutes", int(minutes)), ("minutesEstimated", est), ("servings", servings),
        ("officialKcal", None), ("adultOnly", bool(tr.get("adultOnly"))), ("cover", None), ("ingredients", ings), ("steps", steps),
        ("tips", [t.strip() for t in (tr.get("tips_ko") or []) if isinstance(t, str) and t.strip()]),
    ])
    rec["_image"] = r.get("main_image_file") or ""
    rec["_original"] = original
    return rec, None


def load_translations(tdir: str) -> dict:
    out = {}
    if not tdir or not os.path.isdir(tdir):
        return out
    for path in sorted(glob.glob(os.path.join(tdir, "out-*.json"))):
        try:
            with open(path, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError) as e:
            print(f"  ! 번역 파일을 읽지 못함: {os.path.basename(path)} ({e})")
            continue
        for t in data if isinstance(data, list) else []:
            if isinstance(t, dict) and isinstance(t.get("id"), str):
                out[t["id"]] = t  # 같은 id는 뒤 파일이 이긴다(정렬된 순서라 결정적)
    return out


def has_distill(r: dict) -> bool:
    text = " ".join([r.get("title") or "", r.get("ingredients_raw") or ""] + [s.get("text") or "" for s in r.get("steps") or []]).lower()
    for ok in ("distilled vinegar", "distilled white vinegar", "distilled water", "증류수", "증류식초", "증류 식초"):  # 사서 쓰는 재료
        text = text.replace(ok, "")
    return any(w.lower() in text for w in DISTILL)


def richness(rec: dict) -> tuple:
    return (1 if rec.get("cover") else 0, len(rec["steps"]), len(rec["ingredients"]))


def dedupe(recs: list[dict]) -> tuple[list[dict], list[dict]]:
    by_title: dict[str, list[dict]] = {}
    for r in recs:
        by_title.setdefault(norm_title(r["title"]), []).append(r)
    dropped_ids, dropped = set(), []
    for key in sorted(by_title):
        group = sorted(by_title[key], key=lambda r: (tuple(-x for x in richness(r)), r["originalId"]))
        kept: list[dict] = []
        for r in group:
            names = {norm_ing(i["name"]) for i in r["ingredients"]}
            dup_of = None
            for k in kept:
                kn = {norm_ing(i["name"]) for i in k["ingredients"]}
                if names and kn and len(names & kn) / max(len(names), len(kn)) >= 0.8:
                    dup_of = k
                    break
            if dup_of:
                dropped_ids.add(r["originalId"])
                dropped.append({"id": r["originalId"], "keptId": dup_of["originalId"], "title": r["title"]})
            else:
                kept.append(r)
    return [r for r in recs if r["originalId"] not in dropped_ids], sorted(dropped, key=lambda d: d["id"])


def content_hash(rec: dict) -> str:
    return hashlib.sha256(json.dumps(rec, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()[:32]


def file_digest(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def place_image(dataset: str, rel: str, folder: str, report: Counter) -> str | None:
    """대표 사진을 static/seed/public/{folder}/ 로 복사(내용이 같으면 건너뜀). 서빙 경로를 돌려준다."""
    if not rel:
        return None
    rel = rel.replace("\\", "/")
    if rel.startswith("/") or ".." in rel.split("/"):
        report["image_bad_path"] += 1
        return None
    src = os.path.join(dataset, *rel.split("/"))
    if not os.path.isfile(src):
        report["image_missing"] += 1
        return None
    base = os.path.basename(rel)
    stem, ext = os.path.splitext(base)
    ext = ext.lower()
    if ext != ".webp" and os.path.getsize(src) > MAX_NON_WEBP_BYTES:
        report["image_skipped_large_non_webp"] += 1
        return None
    stem = re.sub(r"[^A-Za-z0-9_\-]", "_", stem)
    name = stem + ext
    dst_dir = os.path.join(OUT_IMG, folder)
    os.makedirs(dst_dir, exist_ok=True)
    dst = os.path.join(dst_dir, name)
    if not (os.path.isfile(dst) and os.path.getsize(dst) == os.path.getsize(src) and file_digest(dst) == file_digest(src)):
        shutil.copyfile(src, dst)
        report["image_copied"] += 1
    else:
        report["image_unchanged"] += 1
    return f"/seed/public/{folder}/{name}"


# ───────── 검증 ─────────

def validate(doc: dict) -> list[str]:
    errs = []
    ids = set()
    for r in doc["recipes"]:
        rid = r.get("originalId")
        p = f"[{rid}]"
        if not rid or rid in ids:
            errs.append(f"{p} originalId 비었거나 중복")
        ids.add(rid)
        if r["sourceKey"] not in {m["key"] for m in SOURCES.values()}:
            errs.append(f"{p} sourceKey")
        for k in ("title", "country", "category", "course", "cookingMethod", "level"):
            if not isinstance(r.get(k), str) or not r[k]:
                errs.append(f"{p} {k} 비었음")
        if r["category"] not in CATEGORIES: errs.append(f"{p} category {r['category']}")
        if r["course"] not in COURSES: errs.append(f"{p} course {r['course']}")
        if r["cookingMethod"] not in METHODS: errs.append(f"{p} cookingMethod {r['cookingMethod']}")
        if r["level"] not in LEVELS: errs.append(f"{p} level {r['level']}")
        if not re.fullmatch(r"[A-Z]{2}", r["country"]): errs.append(f"{p} country {r['country']}")
        if not (isinstance(r["minutes"], int) and 0 < r["minutes"] <= 90 * 24 * 60): errs.append(f"{p} minutes")
        if not (isinstance(r["servings"], int) and 0 < r["servings"] <= 50): errs.append(f"{p} servings")
        if r["officialKcal"] is not None and not (isinstance(r["officialKcal"], int) and 0 < r["officialKcal"] < 5000): errs.append(f"{p} officialKcal")
        if not r["ingredients"]: errs.append(f"{p} 재료 없음")
        for i in r["ingredients"]:
            n = i.get("name") or ""
            if not n or n.count("(") != n.count(")") or len(n) > 80: errs.append(f"{p} 재료 이름 '{n}'")
            if i.get("grams") is not None and not (0 <= i["grams"] < 100000): errs.append(f"{p} grams {i['grams']}")
        if not r["steps"] or any(not s.get("text") for s in r["steps"]): errs.append(f"{p} 단계")
        src = r.get("source") or {}
        for k in ("kind", "name", "url", "license", "attribution", "originalId", "originalLanguage"):
            if not src.get(k): errs.append(f"{p} source.{k}")
        if src.get("originalLanguage") != "ko" and not r.get("original"): errs.append(f"{p} 번역 레시피에 원문 없음")
        if r.get("cover") and not os.path.isfile(os.path.join(OUT_IMG, *r["cover"][len("/seed/public/"):].split("/"))):
            errs.append(f"{p} 사진 파일 없음 {r['cover']}")
        if r.get("hash") != content_hash({k: v for k, v in r.items() if k != "hash"}): errs.append(f"{p} hash")
    return errs


def self_test() -> None:
    def one(s):
        r = parse_item(s)
        return [(x["name"], x["amount"], x["grams"], x["note"]) for x in r]
    assert one("고구마 100g(1/2개)") == [("고구마", "100g(1/2개)", 100.0, None)], one("고구마 100g(1/2개)")
    assert one("소고기(등심, 120g)") == [("소고기", "120g", 120.0, "등심")], one("소고기(등심, 120g)")
    assert one("마늘2g") == [("마늘", "2g", 2.0, None)]
    assert one("소금 약간")[0][:2] == ("소금", "약간") and one("소금 약간")[0][2] is None
    assert one("소금적당량")[0][0] == "소금"
    assert one("후춧가루(약간)")[0][:2] == ("후춧가루", "약간")
    assert [x[0] for x in one("계란 32.5g 후추 0.1g")] == ["계란", "후추"]
    assert one("누들 떡볶이 떡(20개, 130g)")[0][:3] == ("누들 떡볶이 떡", "130g(20개)", 130.0)
    assert one("들깻가루(3Ts)")[0][2] == 24.8  # 45ml × 0.55
    assert one("달걀 2개")[0][2] == 100.0
    assert one("양파(")[0][0] == "양파"
    assert one("설탕 20g(1⅓큰술)")[0][:3] == ("설탕", "20g(1⅓큰술)", 20.0)
    assert one("두유(3⅓큰술)")[0][2] == 50.0 and one("우유 ½컵")[0][2] == 100.0
    assert one("물 300ml")[0][2] == 300.0
    assert one("7곡밥 200g")[0][0] == "7곡밥"
    assert one("쇠고기(우둔) 12g")[0][:4] == ("쇠고기", "12g", 12.0, "우둔")
    ings, sv = parse_mfds_ingredients("고구마맛탕\n고구마 100g(1/2개), 식용유 10g(2작은술)\n양념장\n설탕 20g(1⅓큰술), 소금 약간")
    assert [i["group"] for i in ings] == ["고구마맛탕", "고구마맛탕", "양념장", "양념장"], ings
    assert sv is None
    ings, sv = parse_mfds_ingredients("[ 2인분 ] 새송이버섯(1개), 방울토마토(200g)\n- 소스 : 토마토(30g), 마늘(20g)\n들기름 5g(1작은술) 장식\n베이비채소 5g")
    assert sv == 2 and ings[2]["group"] == "소스" and ings[-1]["group"] == "장식", ings
    ings, _ = parse_mfds_ingredients("재료 풋고추(1g), 붉은 고추(1g)\n빵가루 4g[크루퉁]파슬리다진것 2g")
    assert ings[0]["name"] == "풋고추" and ings[0]["group"] == "재료" and ings[-1]["group"] == "크루퉁", ings
    ings, _ = parse_mfds_ingredients("완자: 콩비지 50, 다진 돼지고기(기름기 없는 부위) 25, 다진 마늘 2 국물: 멸치다시마국물(물 300, 건멸치 2.5), 청경채 20")
    assert [(i["name"], i["grams"], i["group"]) for i in ings] == [("콩비지", 50.0, "완자"), ("다진 돼지고기", 25.0, "완자"),
        ("다진 마늘", 2.0, "완자"), ("멸치다시마국물", None, "국물"), ("청경채", 20.0, "국물")], ings
    ings, _ = parse_mfds_ingredients("감자 40g [소스소개 단촛물:물60g, 소금 0.3g 겨자초장:겨자가루 1.5g\n생강즙 1.25g, 포도씨유, 12g")
    assert [(i["name"], i["group"]) for i in ings][:4] == [("감자", ""), ("물", "단촛물"), ("소금", "단촛물"), ("겨자가루", "겨자초장")], ings
    assert ings[-1]["name"] == "포도씨유" and ings[-1]["grams"] == 12.0, ings
    ings, _ = parse_mfds_ingredients("●두유요거트 소스 : 두유 50g(3⅓큰술), 흰후춧가루 0.1g레몬즙 5g\n(저염양념) 조선무 1.1g, 3가지색 소면(분홍, 초록) 각 25g씩")
    assert [i["name"] for i in ings] == ["두유", "흰후춧가루", "레몬즙", "조선무", "소면"], ings
    assert ings[0]["group"] == "두유요거트소스" and ings[3]["group"] == "저염양념" and ings[4]["grams"] == 25.0, ings
    ings, sv = parse_mfds_ingredients("밥 100g [소스소개] 저나트륨 볶음고추장(5인분):고추장 7.5g\n소스1 발사믹식초 5g")
    assert sv is None and ings[1]["group"] == "저나트륨볶음고추장" and ings[2]["name"] == "발사믹식초", ings
    def fake(i, title, names, cover=None, steps=3):
        return {"originalId": i, "title": title, "cover": cover, "steps": [{"text": "x"}] * steps,
                "ingredients": [{"name": n} for n in names]}
    kept, dropped = dedupe([fake("A", "두부 된장국", ["두부", "된장", "애호박", "대파", "물"]),
                            fake("B", "두부된장국", ["두부", "된장", "애호박", "대파", "물"], cover="x.webp"),
                            fake("C", "두부된장국", ["두부", "미역", "소고기", "간장", "물"])])
    assert [k["originalId"] for k in kept] == ["B", "C"] and dropped == [{"id": "A", "keptId": "B", "title": "두부 된장국"}], (kept, dropped)
    assert step_timer("김 오른 찜통에 20분가량 찐 뒤 4~6등분 하여 낸다.") == 1200
    assert step_timer("수분을 날린다") is None
    assert clean_step("청?홍고추는\n썬다.") == "청·홍고추는 썬다."
    print("self-test ok")


# ───────── 실행 ─────────

def main(argv: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    if "--self-test" in argv:
        self_test()
        return 0
    args = [a for a in argv if not a.startswith("--")]
    if len(args) < 1:
        print(__doc__)
        return 2
    dataset = os.path.abspath(args[0])
    tdir = os.path.abspath(args[1]) if len(args) > 1 else ""
    # --out=파일: 다른 곳에 쓰기(테스트 고정 파일 만들 때). 이때는 사진을 복사·정리하지 않는다
    global OUT_JSON
    out_arg = next((a.split("=", 1)[1] for a in argv if a.startswith("--out=")), None)
    images = out_arg is None
    if out_arg:
        OUT_JSON = os.path.abspath(out_arg)
    self_test()
    with open(os.path.join(dataset, "recipes.json"), encoding="utf-8") as f:
        data = json.load(f)
    translations = load_translations(tdir)
    report = Counter()
    per_source = {k: Counter() for k in SOURCES}
    skipped: list[dict] = []
    recs: list[dict] = []
    for r in sorted(data, key=lambda x: x.get("recipe_id") or ""):
        src = r.get("source")
        meta = SOURCES.get(src)
        if meta is None or not r.get("recipe_id"):
            report["unknown_source"] += 1
            continue
        per_source[src]["input"] += 1
        if has_distill(r):
            skipped.append({"id": r["recipe_id"], "reason": "DISTILLATION"})
            per_source[src]["skipped:DISTILLATION"] += 1
            continue
        if meta["language"] == "ko":
            rec, why = mfds_record(r, meta)
        else:
            tr = translations.get(r["recipe_id"])
            if tr is None:
                rec, why = None, "NO_TRANSLATION"
            elif tr.get("skip"):
                rec, why = None, "TRANSLATOR_SKIP:" + str(tr.get("skipReason") or "")[:60]
            else:
                rec, why = world_record(r, tr, meta)
        if rec is None:
            skipped.append({"id": r["recipe_id"], "reason": why})
            per_source[src]["skipped:" + why.split(":")[0]] += 1
            continue
        rec["_src"] = src
        recs.append(rec)

    # 사진은 중복 판단(사진 있는 쪽 남기기) 전에 경로만 정해 두고, 실제 복사는 남긴 것만
    for rec in recs:
        rec["cover"] = "pending" if rec["_image"] else None
    kept, dropped = dedupe(recs)
    for d in dropped:
        src_key = next(r["_src"] for r in recs if r["originalId"] == d["id"])
        per_source[src_key]["dropped:DUPLICATE"] += 1

    used = set()
    out_recipes = []
    for rec in kept:
        meta = SOURCES[rec["_src"]]
        cover = place_image(dataset, rec["_image"], meta["folder"], report) if rec["_image"] and images else None
        if cover:
            used.add(cover)
        rec["cover"] = cover
        source = OrderedDict([
            ("kind", meta["kind"]), ("name", meta["name"]), ("url", meta["url"]), ("license", meta["license"]),
            ("attribution", meta["attribution"]), ("originalId", rec["originalId"]), ("originalLanguage", meta["language"]),
        ])
        original = rec.pop("_original")
        rec.pop("_image"); rec.pop("_src")
        rec["source"] = source
        if original:
            rec["original"] = original
        rec["hash"] = content_hash(rec)
        out_recipes.append(rec)
        per_source[next(k for k, m in SOURCES.items() if m["key"] == rec["sourceKey"])]["kept"] += 1

    # 쓰지 않게 된 사진 지우기(멱등 — 남긴 레시피의 사진만 남는다)
    for folder in (("kr", "world") if images else ()):
        d = os.path.join(OUT_IMG, folder)
        if not os.path.isdir(d):
            continue
        for name in sorted(os.listdir(d)):
            if f"/seed/public/{folder}/{name}" not in used:
                os.remove(os.path.join(d, name))
                report["image_removed"] += 1

    out_recipes.sort(key=lambda r: r["originalId"])
    summary = OrderedDict()
    for k, m in SOURCES.items():
        c = per_source[k]
        summary[m["key"]] = OrderedDict([("input", c["input"]), ("kept", c["kept"]),
                                         ("droppedDuplicates", c["dropped:DUPLICATE"]),
                                         ("skipped", OrderedDict(sorted((x.split(":", 1)[1], v) for x, v in c.items() if x.startswith("skipped:"))))])
    doc = OrderedDict([
        ("format", FORMAT_VERSION),
        ("sources", [OrderedDict([("key", m["key"]), ("kind", m["kind"]), ("name", m["name"]), ("url", m["url"]),
                                  ("license", m["license"]), ("attribution", m["attribution"])]) for m in SOURCES.values()]),
        ("summary", summary),
        ("dropped", dropped),
        ("skipped", sorted(skipped, key=lambda s: s["id"])),
        ("recipes", out_recipes),
    ])
    errs = validate(doc)
    if errs:
        print("검증 실패:")
        for e in errs[:50]:
            print("  -", e)
        return 1
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    head = {k: v for k, v in doc.items() if k != "recipes"}
    body = json.dumps(head, ensure_ascii=False, indent=1)[:-2]  # 마지막 '\n}' 떼고 recipes를 한 줄씩
    text = body + ',\n "recipes": [\n' + ",\n".join("  " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in out_recipes) + "\n ]\n}\n"
    json.loads(text)  # 형식 확인
    old = None
    if os.path.isfile(OUT_JSON):
        with open(OUT_JSON, encoding="utf-8") as f:
            old = f.read()
    if old != text:
        with open(OUT_JSON, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
    print(f"번역 파일 레시피: {len(translations)}개")
    for k, s in summary.items():
        sk = ", ".join(f"{a} {b}" for a, b in s["skipped"].items()) or "-"
        print(f"{k:8s} 입력 {s['input']:5d} · 남김 {s['kept']:5d} · 중복 제외 {s['droppedDuplicates']:3d} · 건너뜀 {sk}")
    print(f"합계 남김 {len(out_recipes)}개 · 사진 {len(used)}장 ({', '.join(f'{k} {v}' for k, v in sorted(report.items()))})")
    print(("변경 없음: " if old == text else "썼음: ") + OUT_JSON)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
