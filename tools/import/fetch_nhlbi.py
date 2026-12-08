"""미 국립심장폐혈액연구소(NHLBI) 「Healthy Eating Recipes」 → tools/import/extra/nhlbi.json (영어 원문 그대로)

python -I tools/import/fetch_nhlbi.py
- 목록(healthy-eating-recipes?page=N)에서 레시피 주소를 모으고, 레시피마다 이름·소개·원 요리책(Recipe Source)·재료·순서·팁·
  준비/조리 시간·분량·영양(1인분)을 읽는다. 요청 사이 1초. 원본 HTML: extra/nhlbi_raw/ (git 제외)
- 이용 조건: 미국 연방정부 저작물(퍼블릭 도메인, 17 U.S.C. §105). NHLBI가 요구하는 표기
  "Recipe courtesy of Keep the Beat™, National Heart, Lung, and Blood Institute." 를 출처에 그대로 쓰고,
  건강한 식생활 맥락에서만 쓰며 NHLBI 로고는 쓰지 않는다.
"""
from __future__ import annotations

import html as H
import json
import os
import re
import subprocess
import sys
import time

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
EXTRA = os.path.join(HERE, "extra")
RAW = os.path.join(EXTRA, "nhlbi_raw")
OUT = os.path.join(EXTRA, "nhlbi.json")
BASE = "https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes"
UA = "Mozilla/5.0 (compatible; sotdam-import/1.0; public domain)"


def fetch(url: str, path: str) -> str | None:
    if os.path.isfile(path) and os.path.getsize(path) > 0:
        return open(path, encoding="utf-8", errors="replace").read()
    time.sleep(1.0)
    p = subprocess.run(["curl", "-sS", "-L", "--max-time", "60", "-A", UA, "-o", path + ".part", "-w", "%{http_code}", url], capture_output=True)
    if p.stdout.decode().strip() != "200":
        if os.path.exists(path + ".part"):
            os.remove(path + ".part")
        return None
    os.replace(path + ".part", path)
    return open(path, encoding="utf-8", errors="replace").read()


def lines(fragment: str) -> list[str]:
    t = re.sub(r"<script.*?</script>|<style.*?</style>", "", fragment, flags=re.S)
    t = re.sub(r"(?i)<(li|p|h\d|tr|div|br)[^>]*>", "\n", t)
    t = H.unescape(re.sub(r"<[^>]+>", " ", t)).replace("\xa0", " ")
    return [re.sub(r"\s+", " ", x).strip() for x in t.split("\n") if x.strip()]


def parse(slug: str, s: str) -> dict | None:
    i = s.find("<main")
    main = s[i:s.find("</main>", i)]
    L = lines(main)
    try:
        ti = max(k for k, x in enumerate(L) if k + 1 < len(L) and L[k + 1] == x) + 1  # 이동 경로 끝 + 제목(두 번 나옴)
    except ValueError:
        return None
    title = L[ti]
    ii, di = L.index("Ingredients"), L.index("Directions")
    intro = [x for x in L[ti + 1:ii] if not x.startswith("Recipe Source:")]
    source = next((x.split(":", 1)[1].strip() for x in L[ti + 1:ii] if x.startswith("Recipe Source:")), None)
    ings = L[ii + 1:di]
    end = next((k for k in range(di + 1, len(L)) if L[k] in ("Prep Time", "Cook Time", "Yields", "Serving Size", "Nutritional Facts")), len(L))
    body = L[di + 1:end]
    steps = [x for x in body if not re.match(r"(?i)^tips?:", x)]
    tips = [re.sub(r"(?i)^tips?:\s*", "", x) for x in body if re.match(r"(?i)^tips?:", x)]
    facts, k = {}, end
    while k < len(L) - 1:
        if L[k] in ("Prep Time", "Cook Time", "Yields", "Serving Size", "Calories", "Total Fat", "Saturated Fat", "Cholesterol",
                    "Sodium", "Total Fiber", "Protein", "Carbohydrates", "Potassium"):
            facts[L[k]] = L[k + 1]
            k += 2
        else:
            k += 1
    return {"slug": slug, "url": f"{BASE}/{slug}", "title": title, "intro": " ".join(intro) or None, "cookbook": source,
            "ingredients": ings, "steps": steps, "tips": tips, "facts": facts}


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    slugs: list[str] = []
    for p in range(0, 40):
        s = fetch(f"{BASE}?page={p}", os.path.join(RAW, f"list{p}.html")) or ""
        got = [x for x in dict.fromkeys(re.findall(r'healthy-eating-recipes/([a-z0-9-]+)"', s)) if x not in slugs]
        if not got:
            break
        slugs += got
    out = []
    for slug in slugs:
        s = fetch(f"{BASE}/{slug}", os.path.join(RAW, slug + ".html"))
        r = parse(slug, s) if s else None
        if r and r["ingredients"] and r["steps"]:
            out.append(r)
        else:
            print("skip", slug)
    json.dump(out, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("recipes", len(out), "of", len(slugs))


if __name__ == "__main__":
    main()
