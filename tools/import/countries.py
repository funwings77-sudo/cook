"""나라 정하기: 레시피를 하나씩 읽고 정한 요리 나라(extra/countries.json, {originalId: 나라 코드})를 공개 데이터에 넣는다.

  python -X utf8 tools/import/countries.py     # public-recipes.json 의 나라를 고치고 hash 를 다시 계산(다른 내용은 그대로)

기원이 분명한 요리는 그 나라, 기원이 따로 없는 집밥은 그 요리책이 쓰인 나라로 본다. 원문 레시피는 wikibooks_originals.py build 가 같은 파일을 읽는다.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, "extra", "countries.json")


def load() -> dict:
    with open(FILE, encoding="utf-8") as f:
        return json.load(f)


def apply(recipes: list[dict]) -> int:
    """나라가 정해진 레시피에 넣는다. 바뀐 수를 돌려준다"""
    import prepare_public_recipes as P
    m, n = load(), 0
    for r in recipes:
        c = m.get(r["originalId"])
        if c and c != r.get("country"):
            r["country"] = c
            r["hash"] = P.content_hash({k: v for k, v in r.items() if k != "hash"})
            n += 1
    return n


def main() -> None:
    import prepare_public_recipes as P
    with open(P.OUT_JSON, encoding="utf-8", newline="") as f:
        lines = f.read().split("\n")
    n = 0
    for i, line in enumerate(lines):  # 레시피는 한 줄에 하나 — 바뀐 줄만 다시 쓴다
        if line.startswith("  {\"originalId\"") or line.startswith("  {\"") and "\"originalId\"" in line[:200]:
            tail = "," if line.endswith(",") else ""
            r = json.loads(line.rstrip(","))
            if apply([r]):
                lines[i] = "  " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + tail
                n += 1
    text = "\n".join(lines)
    json.loads(text)
    with open(P.OUT_JSON, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    print("나라를 고친 레시피", n)


if __name__ == "__main__":
    main()
