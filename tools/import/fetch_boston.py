"""Fannie Merritt Farmer 『The Boston Cooking-School Cook Book』(1910년판, 퍼블릭 도메인) 중 대표 미국 가정 요리 → extra/boston.json

python -I tools/import/fetch_boston.py
- 원문: Project Gutenberg 전자책 #65061 의 평문(받은 사본: extra/gutenberg_raw/, git 제외). 전자책 머리말·라이선스 부분은 쓰지 않고
  요리 본문만 뽑는다(저자 1915년 사망 — 전 세계 보호기간 만료).
- PICK 의 제목(원문 표기 그대로)만 고른다. 같은 제목이 여럿이면 첫 번째.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
EXTRA = os.path.join(HERE, "extra")
RAW = os.path.join(EXTRA, "gutenberg_raw")
OUT = os.path.join(EXTRA, "boston.json")
URL = "https://www.gutenberg.org/cache/epub/65061/pg65061.txt"
BOOK = "https://www.gutenberg.org/ebooks/65061"

PICK = [
    # 빵·아침
    "Boston Brown Bread", "Parker House Rolls", "Baking Powder Biscuit I", "Golden Corn Cake", "Susie’s Spider Corn Cake", "Pop-overs",
    "Berry Muffins II", "Sour Milk Griddle-cakes", "Buckwheat Cakes", "Waffles", "Doughnuts I", "Crullers", "Strawberry Short Cake I",
    "Fried Corn Meal Mush, or Fried Hominy", "Baked Macaroni with Cheese",
    # 수프·차우더
    "Corn Chowder", "Fish Chowder", "Clam Chowder", "Philadelphia Pepper Pot", "Black Bean Soup", "Split Pea Soup", "Oyster Stew",
    "Cream of Tomato Soup",
    # 생선·조개
    "Fish Balls", "Creamed Salt Codfish", "Salted Codfish Hash", "Scalloped Oysters", "Fried Oysters", "Steamed Clams", "Lobster à la Newburg",
    # 고기·닭
    "Hamburg Steaks", "Beef Stew with Dumplings", "Boiled Dinner", "Corned Beef Hash", "Boston Baked Beans", "Pork Chops with Fried Apples",
    "Fried Chicken (Southern Style)", "Maryland Chicken", "Chicken Fricassee", "Chicken Pie", "Chicken Gumbo", "Chili Con Carni", "Roast Turkey",
    "Chestnut Stuffing", "Club Sandwiches",
    # 채소·샐러드
    "Succotash", "Corn Oysters", "Corn Fritters", "Harvard Beets", "Cole-Slaw", "Hashed Brown Potatoes", "O’Brion Potatoes",
    "Shadow Potatoes (Saratoga Chips)", "Sweet Potatoes, Southern Style", "Glazed Sweet Potatoes", "Waldorf Salad", "Potato Salad I",
    "Chicken Salad I",
    # 후식
    "Indian Pudding", "Cottage Pudding", "Steamed Blueberry Pudding", "Apple Pie I", "Pumpkin Pie", "Squash Pie I", "Blueberry Pie",
    "Cranberry Pie", "Custard Pie", "Hot Water Gingerbread", "Molasses Cookies", "Hermits", "Brownies", "Election Cake",
    "Devil’s Food Cake I", "Washington Pie", "Angel Cake", "Jelly Roll", "Baked Alaska", "Vanilla Ice Cream I (Philadelphia)",
    "Sugared Popped Corn", "Molasses Candy", "Pralines",
]


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    path = os.path.join(RAW, "pg65061.txt")
    if not os.path.isfile(path):
        subprocess.run(["curl", "-sS", "-L", "--max-time", "120", "-A", "Mozilla/5.0 (compatible; sotdam-import/1.0)", "-o", path, URL], check=True)
    L = open(path, encoding="utf-8").read().replace("\r", "").split("\n")
    st = next(i for i, l in enumerate(L) if "START OF THE PROJECT" in l)
    en = next(i for i, l in enumerate(L) if "END OF THE PROJECT" in l)
    heads = [i for i in range(st + 1, en) if re.match(r"^ {12,}\S", L[i]) and not re.match(r"^ {12,}[\d½¼¾⅓⅔⅞]", L[i])
             and len(L[i].strip()) < 60 and not L[i - 1].strip() and not L[i].strip().isupper() and not L[i].strip().startswith(("Yolk", "White"))]
    def body_of(i: int) -> list[str]:
        """제목 다음 줄부터 다음 제목 전까지. 재료 표의 한 줄(예: 'Aitchbone, weighing 5 lbs.')이 제목처럼 보여 본문이 비면 그다음 제목까지 잇는다"""
        j = next((h for h in heads if h > i), en)
        while sum(len(x.strip()) for x in L[i + 1:j]) < 60 and j < en:
            j = next((h for h in heads if h > j), en)
        return L[i + 1:j]

    def clean(body: list[str]) -> str:
        text, skip_ill = [], False
        for l in body:  # 삽화 설명 블록([Illustration: … ]) 빼기
            if "[Illustration" in l:
                skip_ill = True
            if not skip_ill:
                text.append(l.rstrip())
            if skip_ill and l.strip().endswith("]"):
                skip_ill = False
        raw = re.sub(r"\n{3,}", "\n\n", "\n".join(text)).strip()
        return re.sub(r"_([^_]+)_", r"\1", raw).replace("=", "")

    by_title: dict[str, int] = {}
    for h in heads:
        by_title.setdefault(L[h].strip(), h)
    out, missing = [], []
    for name in PICK:
        i = by_title.get(name)
        if i is None:
            missing.append(name)
            continue
        raw = clean(body_of(i))
        # '… same as Cream Pie' 처럼 다른 레시피를 가리키면 그 레시피 원문을 참고로 붙인다(번역할 때 재료·순서를 채우도록)
        flat = raw.replace("\n", " ")
        for ref in dict.fromkeys(re.findall(r"(?:same as|as for|as in|recipe for)\s+([A-Z][A-Za-z’' ,()-]+?)(?=[.,;]|\s+(?:and|using|with|in|but)\b)", flat)):
            ref = ref.strip()
            if ref in by_title and ref != name:
                raw += f"\n\n[REFERENCED RECIPE: {ref}]\n" + clean(body_of(by_title[ref]))
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("’", "")).strip("-")
        out.append({"id": slug, "title": name, "text": raw, "url": BOOK})
    json.dump(out, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("recipes", len(out), "missing", missing)


if __name__ == "__main__":
    main()
