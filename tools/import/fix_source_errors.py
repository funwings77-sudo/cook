"""공개 레시피 원본의 오류를 바로잡는다(놀이방 설계안 6.2절). 여러 번 돌려도 같다.
   prepare_public_recipes.py 로 파일을 다시 만든 뒤에도 이것을 한 번 더 돌린다.
   python -I tools/import/fix_source_errors.py apps/api/src/main/resources/import/public-recipes.json"""
import hashlib, json, sys

FIXES = {
    "KR-MAFRA-0107": (20, 50, "원문에는 20분으로 적혀 있지만 양념에 30분 재우는 시간을 더했어요."),
    "KR-MAFRA-0133": (60, 120, "원문에는 60분으로 적혀 있지만 찹쌀 불리기 1시간과 끓이기 1시간을 더했어요."),
}
BUTTER = {"name": "버터", "amount": None, "grams": None, "note": "원문 재료 목록엔 없지만 조리 과정에 나와요", "group": "부재료"}

def content_hash(rec):  # prepare_public_recipes.py 와 같은 계산
    return hashlib.sha256(json.dumps(rec, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()[:32]

def fix(r):
    r = json.loads(json.dumps(r, ensure_ascii=False).replace("돼기고기", "돼지고기"))
    f = FIXES.get(r["originalId"])
    if f and r["minutes"] == f[0]:
        r["minutes"] = f[1]; r["tips"] = [*r["tips"], f[2]]
    if r["originalId"] == "KR-MAFRA-0009" and not any(i["name"] == "버터" for i in r["ingredients"]):
        r["ingredients"].append(dict(BUTTER))
    return r

path = sys.argv[1]
lines = open(path, encoding="utf-8", newline="").read().split("\n")
n = 0
for i, l in enumerate(lines):
    if not l.startswith('  {"originalId"'): continue
    tail = "," if l.endswith(",") else ""
    old = json.loads(l[:-1] if tail else l); new = fix(old)
    if new == old: continue
    new["hash"] = content_hash({k: v for k, v in new.items() if k != "hash"})
    lines[i] = "  " + json.dumps(new, ensure_ascii=False, separators=(",", ":")) + tail; n += 1
    print(new["originalId"], new["title"])
if n: open(path, "w", encoding="utf-8", newline="").write("\n".join(lines))
print("고친 레시피", n)
