"""일본 지역 공식 사진을 같은 요리의 대표 사진으로 — tools/import/extra/regional_covers.json

python -I tools/import/fetch_regional_photos.py
then: python -I tools/import/add_extra_sources.py   (위키미디어 참고 사진보다 먼저 쓴다)

① 山梨県「特選やまなしの食」 오픈데이터 사진(CC BY 2.1 JP, 저작자 山梨県) → 「うちの郷土料理」 야마나시 레시피 중 이름이 같은 것(손으로 맞춤)
② 農林水産省「にっぽん伝統食図鑑」 품목 사진(사이트가 「リンクについて・著作権」 동의 다운로드로 내놓은 ext_03 사진, PDL1.0,
   画像提供元이 있으면 저작자로 함께 표시) →
   - 「にっぽん伝統食図鑑」 응용 레시피(MAFF_TRAD) 자신: 그 품목 사진(레시피 이름이 품목 이름과 같으면 SAME, 아니면 SIMILAR + 품목 이름)
   - 「うちの郷土料理」 레시피 중 같은 도도부현 · 같은 이름(다른 현의 같은 이름은 다른 음식일 수 있어 쓰지 않는다)
사진은 가로 480px 이하 webp 로 apps/api/.../static/seed/public/{yamanashi,maff-trad}/ 에 둔다. 원본: extra/regional_raw/ (git 제외)
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
EXTRA = os.path.join(HERE, "extra")
RAW = os.path.join(EXTRA, "regional_raw")
STATIC = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public")
OUT = os.path.join(EXTRA, "regional_covers.json")
UA = "Mozilla/5.0 (compatible; sotdam-import/1.0; open data with attribution)"

YAM_PAGE = "https://www.pref.yamanashi.jp/shokuhin-st/shokuiku/yamanashinoshoku_tokusen47_od.html"
YAM_LICENSE = ("CC BY 2.1 JP", "https://creativecommons.org/licenses/by/2.1/jp/")
PDL = ("PDL1.0", "https://www.digital.go.jp/resources/open_data/public_data_license_v1.0")
# 야마나시 사진 이름 → 「うちの郷土料理」 야마나시 레시피 이름(name_ja), 같은 음식일 때 SAME, 같은 재료의 다른 요리면 SIMILAR
YAM_MATCH = {
    "あんびん": ("あんびん", "SAME"), "あわびの煮貝": ("あわびの煮貝", "SAME"), "小豆ほうとう": ("小豆ほうとう", "SAME"),
    "馬刺し": ("馬刺し", "SAME"), "いのぶた鍋": ("いのぶた鍋", "SAME"), "じゃがいもとひじきの煮物": ("じゃがいもとひじきの煮物", "SAME"),
    "カツ丼": ("かつ丼", "SAME"), "ころ柿（枯露柿）": ("枯露柿", "SAME"), "めまき": ("めまき", "SAME"), "みみ": ("みみ", "SAME"),
    "茂倉瓜の冷や汁": ("茂倉瓜の冷や汁", "SAME"), "おばく": ("おばく", "SAME"), "おしゃかこごり": ("おしゃかこごり", "SAME"),
    "おざら": ("おざら", "SAME"), "さんまめし": ("さんまめし", "SAME"), "せいだのたまじ": ("せいだのたまじ", "SAME"),
    "鳥もつ煮": ("鳥もつ煮", "SAME"), "月の雫": ("月の雫", "SAME"), "うらじろまんじゅう": ("うらじろまんじゅう", "SAME"),
    "やこめ": ("やこめ", "SAME"), "吉田のうどん": ("吉田のうどん", "SAME"), "ほうとう（のしいれ、のし込み）": ("ほうとう", "SAME"),
    "甘納豆のお赤飯": ("甘納豆のお赤飯", "SAME"), "甲州小梅": ("甲州小梅漬", "SIMILAR"), "あけぼの大豆料理": ("あけぼの大豆の枝豆", "SIMILAR"),
    "ゆば料理": ("生湯葉", "SIMILAR"),
}
PREF_FIX = {"yamanasi": "yamanashi"}  # 「うちの郷土料理」 과 伝統食図鑑의 현 이름 표기 차이


def get(url: str, path: str) -> bool:
    if os.path.isfile(path) and os.path.getsize(path) > 0:
        return True
    time.sleep(1.0)
    p = subprocess.run(["curl", "-sS", "-L", "--max-time", "60", "-A", UA, "-o", path + ".part", "-w", "%{http_code}", url], capture_output=True)
    if p.stdout.decode().strip() == "200" and os.path.getsize(path + ".part") > 1000:
        os.replace(path + ".part", path)
        return True
    if os.path.exists(path + ".part"):
        os.remove(path + ".part")
    return False


def webp(raw_dir: str, out_dir: str, names: list[str]) -> None:
    os.makedirs(out_dir, exist_ok=True)
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), raw_dir, out_dir], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()[:300])


def norm(s: str) -> str:
    return re.sub(r"[\s・（）()「」]", "", s or "")


def main() -> None:
    out: dict[str, dict] = {}
    maff = [m for m in json.load(open(os.path.join(EXTRA, "maff_ko.json"), encoding="utf-8")) if not m.get("skip")]

    # ① 야마나시현
    yraw = os.path.join(RAW, "yamanashi")
    os.makedirs(yraw, exist_ok=True)
    get(YAM_PAGE, os.path.join(yraw, "page.html"))
    page = open(os.path.join(yraw, "page.html"), encoding="utf-8", errors="replace").read()
    pairs = re.findall(r'href="(/documents/96943/(\d{2}[a-z]+)\.jpg)"[^>]*>(?:<[^>]+>)*\s*([^<（]+(?:（[^）]*）)?)（JPG', page)
    by_name = {m["name_ja"]: m for m in maff if m["pref"] == "yamanasi"}
    names = []
    for href, stem, label in pairs:
        label = label.strip()
        if label not in YAM_MATCH:
            continue
        target, match = YAM_MATCH[label]
        m = by_name.get(target)
        if not m or not get("https://www.pref.yamanashi.jp" + href, os.path.join(yraw, stem)):
            continue
        names.append(stem)
        out["JP-MAFF-" + m["slug"]] = {"cover": f"/seed/public/yamanashi/{stem}.webp", "author": "山梨県", "license": YAM_LICENSE[0],
                                       "licenseUrl": YAM_LICENSE[1], "sourceUrl": YAM_PAGE, "match": match,
                                       "dish": label if match == "SIMILAR" else None}
    webp(yraw, os.path.join(STATIC, "yamanashi"), names)
    print("yamanashi", len(names), "of", len(pairs), "photos", flush=True)

    # ② にっぽん伝統食図鑑
    traw = os.path.join(RAW, "maff-trad")
    os.makedirs(traw, exist_ok=True)
    trad = json.load(open(os.path.join(EXTRA, "maff_trad.json"), encoding="utf-8"))
    ko = {x["id"]: x for x in json.load(open(os.path.join(EXTRA, "maff_trad_ko.json"), encoding="utf-8"))} if os.path.isfile(os.path.join(EXTRA, "maff_trad_ko.json")) else {}
    base = "https://www.maff.go.jp/j/keikaku/syokubunka/traditional-foods/"
    tnames = []

    def photo(t: dict) -> str | None:
        if not t["photos"]:
            return None
        stem = "trad-" + t["slug"]
        if get(base + t["photos"][0], os.path.join(traw, stem)):
            tnames.append(stem)
            return stem
        return None

    def credit(t: dict, stem: str, match: str, dish: str | None) -> dict:
        author = "農林水産省" + (f" · 画像提供元: {t['photoCredit']}" if t.get("photoCredit") else "")
        return {"cover": f"/seed/public/maff-trad/{stem}.webp", "author": author, "license": PDL[0], "licenseUrl": PDL[1],
                "sourceUrl": t["url"], "match": match, "dish": dish}

    trad_by_pref = {}
    for t in trad:
        trad_by_pref.setdefault((t["pref"], norm(t["name_ja"])), t)
    n_trad = n_same = 0
    for t in trad:
        k = ko.get(t["slug"])
        if not k or k.get("skip"):
            continue
        stem = photo(t)
        if stem:
            same = norm(t["recipe"]["name"]) == norm(t["name_ja"])
            out["JP-MAFFTRAD-" + t["slug"]] = credit(t, stem, "SAME" if same else "SIMILAR", None if same else (k.get("food_ko") or t["name_ja"]))
            n_trad += 1
    for m in maff:
        oid = "JP-MAFF-" + m["slug"]
        if oid in out:
            continue
        t = trad_by_pref.get((PREF_FIX.get(m["pref"], m["pref"]), norm(m["name_ja"])))
        if t:
            stem = photo(t)
            if stem:
                out[oid] = credit(t, stem, "SAME", None)
                n_same += 1
    webp(traw, os.path.join(STATIC, "maff-trad"), sorted(set(tnames)))
    print("maff-trad recipes", n_trad, "· same-prefecture 郷土料理", n_same, flush=True)
    out = {k: v for k, v in out.items() if os.path.isfile(os.path.join(REPO, "apps", "api", "src", "main", "resources", "static") + v["cover"].replace("/", os.sep))}
    json.dump(dict(sorted(out.items())), open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done", len(out))


if __name__ == "__main__":
    main()
