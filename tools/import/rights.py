"""제3자 권리가 걸린 레시피 거르기(2026-12-27 사용자 결정).

일본 농림수산성 자료는 PDL1.0(상업 이용 가능)이지만, 규약 1.2 는 '제3자가 권리를 가진 내용은 이용자가 직접 허락받을 것'이라고 한다.
원 제공자(レシピ提供元)가 요리책 · 회사 · 개인이면 레시피를 빼고, 지자체 · 단체 · 학교면 레시피는 두되 일본어 원문은 싣지 않는다.
허락을 받으면 ALLOWED 에 제공자 이름을 그대로 적는다. 분류는 이름 규칙이므로 새 자료를 넣으면 결과(report)를 눈으로 확인한다.
"""
import csv
import re

SOURCES = ("MAFF", "MAFF_TRAD", "MAFF_AFF")
ALLOWED: set[str] = set()
REASON = {"COMPANY": "THIRD_PARTY_RIGHTS:회사·매체", "BOOK": "THIRD_PARTY_RIGHTS:책·자료집", "PERSON": "THIRD_PARTY_RIGHTS:개인"}
# 사진까지 허락했는지 분명하지 않은 대표 사진 → 대신 빌려 올 같은 저장소의 참고 사진(자유 라이선스) 레시피
UNCLEAR_COVERS = {"WD-DANMUNZ-shabbat_challah": "WD-BASED-zopf", "WD-DANMUNZ-passover-matzoh-balls": "WB-yuvarlakgreekmeatballs",
                  # 제공자가 따로 있는 농림수산성 사진(画像提供元) · 근거 페이지가 사라진 야마나시현 사진
                  "JP-MAFF-hinezushi_ishikawa": "JP-MAFF-38_7_gifu", "JP-MAFF-izumosoba_shimane": "JP-MAFF-saba_soumen_shiga",
                  "JP-MAFFTRAD-izumo_soba": "JP-MAFF-saba_soumen_shiga", "JP-MAFFTRAD-korogaki": "US-BOSTON1910-waldorf-salad",
                  "JP-MAFFTRAD-maruyubesi": "WB-freshmozzarellabruschetta", "JP-MAFF-akebono_daizuno_edamame_yama_nashi": "JP-MAFF-mame_shitogi_aomori",
                  "JP-MAFF-mogura_uri_no_hiyajiru_yama_nashi": "JP-MAFF-hiyajiru_miyazaki",
                  # 원본 자료에 다른 요리(국물 요리) 사진이 붙어 있음
                  "KR-MFDS-02992": "KR-MAFRA-0107"}

COMPANY = re.compile(r"株式会社|有限会社|\(株\)|（株）|合同会社|ソラチ|ぐるなび|本店|専門店|食堂|旅館|ホテル|酒造|醸造|クックパッド|キッコーマン|ミツカン|商店|テレビ|新聞")
BOOK = re.compile(r"『|著|出版|開港舎|書店|文庫|選」|選$|百選|レシピ集|料理集|」|50選|次代に残したい|風土記|ハンドブック")
PUBLIC = re.compile(r"県|市|町|村|協議会|協会|連合|研究会|グループ|大学|学園|学校|センター|組合|JA|課|局|推進|の会|会$|委員")

# 기관 이름이 붙어 있어도 사람 이름이 적힌 제공자(예: 岩手県食の匠 ○○氏, 四国大学 ○○ ○○)는 개인으로 본다
NAMED = re.compile(r"氏|さん|先生|[\s\u3000][一-龥々髙﨑]{1,3}[\s\u3000][一-龥ぁ-んァ-ヶ々]{1,4}|研究家")

# 이름 규칙으로 가려지지 않아 목록을 눈으로 보고 정한 제공자(띄어쓰기는 무시)
REVIEWED = {"藤女子大学菊地和美": "PERSON", "西九州大学佐賀調理製菓専門学校田中": "PERSON", "広島県学校栄養士協議会山根直美": "PERSON",
            "沖縄県学校栄養士会宜保律子": "PERSON", "うさみ亭マツバヤ（日本コナモン協会監修）": "COMPANY", "味の散歩中華村": "COMPANY",
            "千葉県食生活改善協議会設立40周年記念誌": "BOOK"}


def provider_of(rec: dict) -> str:
    m = re.search(r"원문 레시피 제공: (.*)$", rec["source"]["attribution"])
    return m[1] if m else ""


def kind_of(provider: str) -> str:
    if not provider or provider in ALLOWED:
        return "CLEAR"
    reviewed = REVIEWED.get(re.sub(r"\s+", "", provider))
    if reviewed:
        return reviewed
    return "COMPANY" if COMPANY.search(provider) else "BOOK" if BOOK.search(provider) \
        else "PERSON" if NAMED.search(provider) else "PUBLIC" if PUBLIC.search(provider) else "PERSON"


def apply_rights(recipes: list[dict]) -> tuple[list[dict], list[dict], int]:
    """(남길 레시피, 뺀 레시피 [{id, reason}], 원문을 숨긴 수)"""
    keep, out, hidden = [], [], 0
    for r in recipes:
        kind = kind_of(provider_of(r)) if r["sourceKey"] in SOURCES else "CLEAR"
        if kind in REASON:
            out.append({"id": r["originalId"], "reason": REASON[kind]})
            continue
        if r["originalId"] in EXCLUDED:
            out.append({"id": r["originalId"], "reason": EXCLUDED[r["originalId"]]})
            continue
        if r["sourceKey"] in UNVERIFIED_SOURCES:
            out.append({"id": r["originalId"], "reason": "THIRD_PARTY_RIGHTS:" + UNVERIFIED_SOURCES[r["sourceKey"]]})
            continue
        if kind == "PUBLIC" and r.get("original"):
            r["original"] = None
            hidden += 1
        keep.append(r)
    return keep, out, hidden


# ---- 레시피 · 사진 권리 판정(docs/RIGHTS.md) — 레시피와 사진을 따로 보고, 확인된 것만 공개 파일에 넣는다 ----
# 소설 · 영화 · 게임 속 음식(제3자 IP)
EXCLUDED = {"WB-butterbeer": "THIRD_PARTY_RIGHTS:소설 속 음료(해리 포터)"}
# 한 나라에서만 만료가 분명하고 다른 나라의 만료를 확인하지 못한 책
UNVERIFIED_SOURCES = {"SOUTHWORTH1906": "저자 사망 연도 미확인"}
# 제목의 상표 → 일반 이름(재료 줄에 적힌 제품 이름은 무엇을 넣는지 알리는 사실이라 그대로 둔다)
GENERIC_TITLES = {
    "WB-fritopiebaked": "콘칩 칠리 파이(오븐 구이)", "WB-fritopiechili": "콘칩 파이용 칠리", "WB-oreomilkshake": "초코 샌드 쿠키 밀크셰이크",
    "WB-oreopie": "초코 샌드 쿠키 아이스크림 파이", "WB-rainbowjello": "무지개 젤리", "WB-strawberryshortcutcake": "딸기 젤리 케이크",
    "WB-ultimatekahluabrownies": "커피 리큐어 브라우니", "WB-vegemitesandwich": "효모 스프레드 샌드위치(호주식)",
    # 번역하지 않은 원문 레시피는 그 말의 일반 이름으로
    "ORG-dawb-3415": "Chokoladekage med mynte",
    "ORG-dawb-6997": "Köttbuller",
    "ORG-eswb-3055": "Espaguetis con salsa de refresco de cola",
    "ORG-frwb-21962": "Cocktail au rhum blanc, citron et grenadine",
    "ORG-frwb-22762": "Cocktail au rhum et citron vert",
    "ORG-itwb-11507": "Manzo alla birra scura",
    "ORG-itwb-18715": "Torta con riso soffiato e barrette al caramello",
    "ORG-itwb-43509": "Biscotti alla crema di nocciole",
    "ORG-itwb-4801": "Torta al cocco e crema di nocciole",
    "ORG-itwb-5558": "Biscotti con cocco e crema di nocciole",
    "ORG-itwb-8855": "Biscotti ripieni alla crema di nocciole",
    "ORG-nowb-3374": "Sjokoladefondue",
    "ORG-plwb-13911": "Ciasto miodowe przekładane",
    "ORG-plwb-2683": "Kurczak w napoju typu cola",
    "ORG-plws-1135269": "Babka zwyczajna (wersja 2)",
    "ORG-plws-1135271": "Babka wiedeńska",
    "ORG-plws-1136534": "Legumina makaronikowa",
    "ORG-plws-547502": "Zimna legumina z mączki mlecznej",
    "ORG-plws-551900": "Krem z kwaśnej śmietany",
    "ORG-ptwb-10941": "Rocambole de chocolate",
    "ORG-ptwb-11347": "Torta de chocolate com coco",
    "ORG-ptwb-11353": "Torta de bombom",
    "ORG-ptwb-11353-2": "Torta de bombom (2)",
    "ORG-ptwb-14697": "Bolo de chocolate com coco à Bomjepe",
    "ORG-ptwb-34132": "Torta de bombom (3)",
    "ORG-ptwb-8251": "Iogurtes cremosos caseiros",
    "ORG-ptwb-8914": "Bolo de chocolate com coco",
    "ORG-ptwb-9235": "Batida de bombom",
    "ORG-ptwb-9491": "Sonhos de licor de café",
    "ORG-ptwb-9506": "Coquetel de rum",
    "ORG-ptwb-9558": "Refrigerante de laranja natural",
    "ORG-ptwb-9559": "Refrigerante de laranja caseiro",
    "ORG-ptwb-96553": "Frango frito crocante",
    "ORG-ruwb-12653": "Сырная закуска с крабовыми палочками",
    "ORG-trwb-14008": "Spritz",
}
PUBLIC_OK = {"APPROVED", "ATTRIBUTION_REQUIRED", "SHARE_ALIKE"}  # RESTRICTED · UNVERIFIED 는 공개하지 않는다
LIVE, RECORD = "2026-12-27", "RECORD"
# 출처 → (라이선스를 마지막으로 확인한 날, 방법). LIVE = 그날 공식 페이지에서 대조, RECORD = 자료를 넣을 때의 기록(2026-12-27 에는 접속하지 못했거나 문구를 찾지 못함)
VERIFIED = {k: (LIVE, "LIVE") for k in (
    "MFDS", "RDA", "MAFRA", "KFI", "SOTDAM_SCHOOL", "WIKIM", "MAFF", "MAFF_TRAD", "MAFF_AFF", "HOWTOCOOK", "BASED", "TACOFANCY", "PUBLICDOMAINRECIPES",
    "DANMUNZ", "WIKIBOOKS", "WIKIBOOKS_DE", "WIKIBOOKS_RU", "WIKIBOOKS_FR", "WIKIBOOKS_ES", "WIKIBOOKS_TL", "WIKIBOOKS_PT", "WIKIBOOKS_ZH",
    "TURABI1864", "TW_HAKKA_OGDL", "SP_AGRICULTURA", "UK_FSA", "COZINHEIRO_NACIONAL", "BOSTON1910", "HEYL1905", "BEETON1861", "ALLIED1916", "UNITOOLS")}
VERIFIED.update({"USDA": ("2026-12-07", RECORD), "NHLBI": ("2026-12-08", RECORD), "CJCB": ("2026-12-08", RECORD), "EUSKADI": ("2026-12-09", RECORD),
                 "USDA_SNAPED": ("2026-12-09", RECORD), "CALLEJA": ("2026-12-09", RECORD), "MANILA1919": ("2026-12-09", RECORD)})
VERIFIED.update({k: ("2026-12-28", "LIVE") for k in ("WIKIBOOKS_PL", "FORKRECIPE", "ROMAINBELLANDE", "IMPORTMATTIE", "JPYUDA", "DANKNEY", "RDA_HANSIK")})
# 번역하지 않고 원문 그대로 넣은 레시피(wikibooks_originals.py) — 덤프 · 저장소의 라이선스를 2027-01-01 에 확인
VERIFIED.update({k: ("2027-01-01", "LIVE") for k in ["WIKISOURCE_PL", "WIKIBOOKS_HU_ZILAHY"] + ["WIKIBOOKS_ORIG_" + x for x in (
    "FR DE IT NL ES PT SV JA TR UK NO VI FI DA FA RO ID CA HE CS ZH RU PL").split()]})
PHOTO_CHANGE = "가로 480px 이하로 줄이고 WebP 로 바꿈"

FORBIDDEN = re.compile(r"(?i)\bNC\b|\bND\b|non-?commercial|no-?deriv|상업적? ?이용 ?(?:금지|불가)|비상업|변경 ?금지|공공누리 제[234]유형")


def license_status(license_: str | None) -> str:
    """라이선스 글 → 상태 코드. 모르는 라이선스는 UNVERIFIED(공개 안 함)"""
    s = (license_ or "").strip()
    if not s:
        return "UNVERIFIED"
    if FORBIDDEN.search(s):
        return "RESTRICTED"
    if s.startswith("CC BY-SA "):
        return "SHARE_ALIKE"
    if re.match(r"CC BY \d|PDL1\.0|공공누리 제1유형|공공데이터 이용허락범위 제한 없음|Open Government Licence v3", s) or "(PDL1.0)" in s or "OGDL-Taiwan" in s:
        return "ATTRIBUTION_REQUIRED"
    if re.match(r"(?i)CC0|public domain|퍼블릭 도메인|미국 연방정부 저작물", s):
        return "APPROVED"
    return "UNVERIFIED"


def recipe_status(rec: dict) -> str:
    src = rec["source"]
    if rec["sourceKey"] not in VERIFIED or not src.get("url") or not src.get("attribution"):
        return "UNVERIFIED"
    if src["kind"] == "SOTDAM":  # 솥담이 쓴 레시피
        return "RESTRICTED" if FORBIDDEN.search(src["license"]) else "APPROVED"
    return license_status(src["license"])


def photo_status(rec: dict) -> str:
    """대표 사진. 따로 적은 저작자 표시가 없으면 레시피 출처가 직접 준 사진(식약처 · 농진청 · based.cooking)일 때만 그 출처의 라이선스를 따른다"""
    if not rec.get("cover"):
        return "NONE"
    c = rec.get("coverCredit")
    if c:
        if c.get("match") == "AI":
            return "APPROVED"
        st = license_status(c.get("license"))
        if "画像提供元" in (c.get("author") or "") or "/yamanashi/" in rec["cover"]:  # 사진 제공자가 제3자 · 근거 페이지 없음(404)
            return "UNVERIFIED"
        return "UNVERIFIED" if not c.get("sourceUrl") or (st != "APPROVED" and not (c.get("author") and c.get("licenseUrl"))) else st
    own = {"MFDS": "/seed/public/kr/", "RDA": "/seed/public/rda/", "BASED": "/seed/public/world/"}.get(rec["sourceKey"])
    return recipe_status(rec) if own and rec["cover"].startswith(own) else "UNVERIFIED"


def step_photos_ok(rec: dict) -> bool:
    paths = [s["image"] for s in rec["steps"] if s.get("image")]
    own = {"MFDS": "/seed/public/kr-steps/", "RDA": "/seed/public/kr-rda-steps/"}.get(rec["sourceKey"])
    if own:
        return all(p.startswith(own) for p in paths)
    return not paths or (all(p.startswith("/seed/public/wb-steps/") for p in paths) and " · 단계 사진: " in rec["source"]["attribution"]
                         and not FORBIDDEN.search(rec["source"]["attribution"]))


def generic_titles(recipes: list[dict]) -> int:
    n = 0
    for r in recipes:
        if r["originalId"] in GENERIC_TITLES:
            r["title"] = GENERIC_TITLES[r["originalId"]]
            n += 1
    return n


def gate(recipes: list[dict]) -> tuple[list[dict], list[dict], int]:
    """(공개해도 되는 레시피, 뺀 것, 사진만 뺀 수)"""
    keep, out, photos = [], [], 0
    for r in recipes:
        st = recipe_status(r)
        if st not in PUBLIC_OK:
            out.append({"id": r["originalId"], "reason": "THIRD_PARTY_RIGHTS:" + st})
            continue
        if photo_status(r) not in PUBLIC_OK | {"NONE"}:
            r["cover"] = None
            r.pop("coverCredit", None)
            photos += 1
        if not step_photos_ok(r):
            for s in r["steps"]:
                s.pop("image", None)
            photos += 1
        keep.append(r)
    return keep, out, photos


LEDGER_HEAD = ["recipe_id", "title", "recipe_status", "recipe_license", "recipe_source_url", "recipe_provider", "recipe_changes", "recipe_verified_at",
               "recipe_verified_by", "photo", "photo_status", "photo_creator", "photo_license", "photo_license_url", "photo_source_url", "photo_changes",
               "photo_verified_at", "step_photos"]


def ledger_rows(recipes: list[dict]):
    for r in recipes:
        s, c = r["source"], r.get("coverCredit") or {}
        day, how = VERIFIED[r["sourceKey"]]
        change = "원문 그대로(형식만 정리)" if r.get("textLanguage") else "솥담 작성" if s["kind"] == "SOTDAM" else "정리(단위 · 문장 다듬기)" if s.get("originalLanguage") == "ko" else "한국어 번역 · 단위 변환 · 정리"
        st = photo_status(r)
        own = st != "NONE" and not c
        yield [r["originalId"], r["title"], recipe_status(r), s["license"], s["url"], provider_of(r), change, day, how, r.get("cover") or "", st,
               c.get("author") or (s["name"] if own else ""), c.get("license") or (s["license"] if own else ""), c.get("licenseUrl") or "",
               c.get("sourceUrl") or (s["url"] if own else ""), "" if st == "NONE" else PHOTO_CHANGE,
               "" if st == "NONE" else day if own else LIVE, sum(1 for x in r["steps"] if x.get("image"))]


def write_ledger(recipes: list[dict], path: str) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(LEDGER_HEAD)
        w.writerows(ledger_rows(recipes))
