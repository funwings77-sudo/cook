"""農林水産省「にっぽん伝統食図鑑」 품목 페이지 → tools/import/extra/maff_trad.json (일본어 원문 그대로)

python -I tools/import/fetch_maff_traditional.py            # 받기(이미 받은 페이지는 캐시) + 읽기
- 공개된 도도부현 페이지(area/*.html)에서 품목(menu/*.html)을 모은다. 요청 사이 1초.
- 품목마다: 이름·읽기, 도도부현, 전승 지역, 식품 개요, 역사·문화, 제조 방법, 보호·계승, 주요 먹는 법, 응용 레시피(이름·재료·만드는 법),
  품목 사진(사이트가 「リンクについて・著作権」 동의 다운로드로 내놓은 ext_03 사진)과 画像提供元.
- 이용 조건: 농림수산성 웹사이트 콘텐츠 = 公共データ利用規約 第1.0版(PDL1.0). 출처 '農林水産省「にっぽん伝統食図鑑」'(+ 画像提供元), 가공 사실 표시.
  원본 HTML 캐시: tools/import/extra/maff_trad_raw/ (git 제외)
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
RAW = os.path.join(EXTRA, "maff_trad_raw")
OUT = os.path.join(EXTRA, "maff_trad.json")
BASE = "https://www.maff.go.jp/j/keikaku/syokubunka/traditional-foods/"
UA = "Mozilla/5.0 (compatible; sotdam-import/1.0; public data PDL1.0)"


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


def text(fragment: str) -> str:
    t = re.sub(r"(?i)<br\s*/?>", "\n", fragment)
    t = re.sub(r"<[^>]+>", " ", t)
    t = H.unescape(t).replace("　", " ").replace("￢", "")
    return re.sub(r"[ \t]+", " ", re.sub(r"\s*\n\s*", "\n", t)).strip()


def section(main: str, title: str) -> str | None:
    m = re.search(r"<h3[^>]*>\s*" + re.escape(title) + r"[^<]*</h3>(.*?)(?=<h3|<div class=\"menu__sec01__recipe|<div class=\"dl--attention|$)", main, re.S)
    return text(m.group(1)) or None if m else None


def parse(slug: str, s: str, pref: str) -> dict:
    i = s.find('id="main_content"')
    main = s[i:]
    main = main[: main.find('class="footer"')] if 'class="footer"' in main else main
    h1 = text(re.search(r"<h1>(.*?)</h1>", main, re.S).group(1)).split("｜")[0].strip()
    m = re.match(r"(.+?)（(.+?)）$", h1)
    name, reading = (m.group(1), m.group(2)) if m else (h1, None)
    photos = re.findall(r'menu__sec01__col02"><img src="\.\./(files/topics/\d+_ext_03_\d+\.[a-z]+)"', main)
    credit = re.search(r"画像提供元[：:]\s*([^<\n〇]+)<", main)
    rec = None
    rm = re.search(r'<div class="menu__sec01__recipe">\s*<h3>\s*アレンジレシピ[：:]\s*(.*?)</h3>(.*?)(?=<div id="bottom_contents"|$)', main, re.S)
    if rm:
        body = rm.group(2)
        rimg = re.search(r'src="\.\./(files/topics/\d+_ext_09_\d+\.[a-z]+)"', body)
        ings, group = [], None
        mat = body.split("作り方", 1)[0]
        for blk in re.findall(r'<div class="menu__sec01__recipe__(child01|col01)[^"]*">(.*?)</div>', mat, re.S):
            ps = [text(x) for x in re.findall(r"<p[^>]*>(.*?)</p>", blk[1], re.S)]
            ps = [x for x in ps if x]
            if len(ps) >= 2:
                ings.append({"name": ps[0], "amount": " ".join(ps[1:]), "group": group})
            elif len(ps) == 1:  # 〈A〉·【たれ】 같은 묶음 제목 또는 분량 없는 재료
                if re.match(r"^[〈<【\[（(＜].{1,15}[〉>】\]）)＞]$", ps[0]):
                    group = ps[0].strip("〈〉<>【】[]（）()＜＞")
                else:
                    ings.append({"name": ps[0], "amount": "", "group": group})
        steps = [text(x) for x in re.findall(r'recipe__child2"><span>\s*\d+\s*</span>(.*?)</div>', body, re.S)]
        steps = [x for x in steps if x]
        prov = re.search(r'dl--attention02">\s*<p>\s*(?:提供元|レシピ提供|協力)[：:]\s*(.*?)</p>', body, re.S)
        title = text(rm.group(1))
        sv = re.search(r"[（(](\d+)\s*人分[）)]", title)
        rec = {"name": re.sub(r"\s*[（(]\d+\s*人分[）)]\s*$", "", title), "image": rimg.group(1) if rimg else None, "ingredients": ings,
               "steps": steps, "servings": int(sv.group(1)) if sv else None, "provider": text(prov.group(1)) if prov else None}
    return {"slug": slug, "url": BASE + "menu/" + slug + ".html", "pref": pref, "name_ja": name, "reading": reading,
            "area": section(main, "主な伝承地域"), "overview": section(main, "食品概要"), "history": section(main, "歴史・文化"),
            "making": section(main, "製造方法"), "preservation": section(main, "保護・継承"), "howToEat": section(main, "主な食べ方"),
            "photos": photos, "photoCredit": credit.group(1).strip() if credit else None, "recipe": rec}


def main() -> None:
    os.makedirs(os.path.join(RAW, "area"), exist_ok=True)
    os.makedirs(os.path.join(RAW, "menu"), exist_ok=True)
    top = fetch(BASE, os.path.join(RAW, "index.html"))
    prefs = sorted(set(re.findall(r'href="area/([a-z_]+)\.html"', top)))
    items: dict[str, str] = {}
    for p in prefs:
        s = fetch(BASE + "area/" + p + ".html", os.path.join(RAW, "area", p + ".html")) or ""
        for slug in re.findall(r"traditional-foods/menu/([A-Za-z0-9_\-]+)\.html", s):
            items.setdefault(slug, p)
    print("prefectures", len(prefs), "items", len(items), flush=True)
    out = []
    for n, (slug, p) in enumerate(sorted(items.items()), 1):
        s = fetch(BASE + "menu/" + slug + ".html", os.path.join(RAW, "menu", slug + ".html"))
        if s:
            out.append(parse(slug, s, p))
        if n % 50 == 0:
            print("item", n, "/", len(items), flush=True)
    json.dump(out, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done", len(out), "· with recipe", sum(1 for x in out if x["recipe"] and x["recipe"]["steps"]),
          "· with photo", sum(1 for x in out if x["photos"]))


if __name__ == "__main__":
    main()
