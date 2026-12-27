"""제3자 권리가 걸린 레시피 거르기(2026-12-27 사용자 결정).

일본 농림수산성 자료는 PDL1.0(상업 이용 가능)이지만, 규약 1.2 는 '제3자가 권리를 가진 내용은 이용자가 직접 허락받을 것'이라고 한다.
원 제공자(レシピ提供元)가 요리책 · 회사 · 개인이면 레시피를 빼고, 지자체 · 단체 · 학교면 레시피는 두되 일본어 원문은 싣지 않는다.
허락을 받으면 ALLOWED 에 제공자 이름을 그대로 적는다. 분류는 이름 규칙이므로 새 자료를 넣으면 결과(report)를 눈으로 확인한다.
"""
import re

SOURCES = ("MAFF", "MAFF_TRAD", "MAFF_AFF")
ALLOWED: set[str] = set()
REASON = {"COMPANY": "THIRD_PARTY_RIGHTS:회사·매체", "BOOK": "THIRD_PARTY_RIGHTS:책·자료집", "PERSON": "THIRD_PARTY_RIGHTS:개인"}
# 사진까지 허락했는지 분명하지 않은 대표 사진 → 대신 빌려 올 같은 저장소의 참고 사진(자유 라이선스) 레시피
UNCLEAR_COVERS = {"WD-DANMUNZ-shabbat_challah": "WD-BASED-zopf", "WD-DANMUNZ-passover-matzoh-balls": "WB-yuvarlakgreekmeatballs"}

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
        if kind == "PUBLIC" and r.get("original"):
            r["original"] = None
            hidden += 1
        keep.append(r)
    return keep, out, hidden
