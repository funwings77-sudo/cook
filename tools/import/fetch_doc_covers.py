"""그림 표지로 보이던 공개 레시피에 '실제 음식 사진'을 붙인다 — 나라별 출처 문서(docs/recipe-sources/*.md)에서 찾은 길.
2026-12-09 사용자 요청: "실제 음식사진이 아닌 경우 md 파일에서 최대한 추출하여 개선해줘"

python -I tools/import/fetch_doc_covers.py
then: python -I tools/import/add_extra_sources.py   (doc_covers.json 을 commons 참고 사진보다 먼저 붙인다)

찾는 길(앞의 것이 이긴다):
 ① Wikibooks 원문 페이지에 실린 그 레시피 자체의 사진(본문 첫 사진, 아이콘·SVG 제외)            → match SAME
    (gb/fr/in/pe/ru/tr 문서: Wikibooks 사진은 파일마다 CC 라이선스 — Commons 에서 다시 확인)
 ② 야마나시현 「特選やまなしの食」 47장(jp 문서 jp-08, CC BY 2.1 JP) — MAFF 야마나시 레시피와 일본어 이름이 같을 때   → SAME
 ③ 나라별 문서가 라이선스를 확인해 둔 Commons 사진(es·gb·in·ru·tr·tw·cn·de·pe 의 사진 목록) — 요리 이름이 같을 때 → SAME
- Commons 파일은 모두 Commons API 로 라이선스를 다시 확인한다(CC0 · PD · CC BY · CC BY-SA 만, 제한 표시가 있으면 버림).
- 사진은 webp(가로 480 이하) 사본을 apps/api/.../static/seed/public/photos/ 에 둔다. 결과: tools/import/extra/doc_covers.json
- 원본: tools/import/extra/doc_raw/ (git 제외)
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fetch_commons_covers as C  # noqa: E402  (Commons API·라이선스 확인·캐시를 같이 쓴다)

REPO = C.REPO
EXTRA = C.EXTRA
DOCS = os.path.join(REPO, "docs", "recipe-sources")
OUT = os.path.join(EXTRA, "doc_covers.json")
RAW = os.path.join(EXTRA, "doc_raw")
IMG = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public", "photos")
WB_RAW = os.path.join(EXTRA, "wikibooks_raw")
YAMA_PAGE = "https://www.pref.yamanashi.jp/shokuhin-st/shokuiku/yamanashinoshoku_tokusen47_od.html"
YAMA_BASE = "https://www.pref.yamanashi.jp"
ICON = re.compile(r"(?i)(\.svg|dots|icon|logo|symbol|flag|stub|wikibooks|commons-logo|question|edit|padlock|cookbook)")


def norm(t: str) -> str:
    return C.norm(C.strip(t or ""))


def md_data(fn: str) -> dict:
    t = open(os.path.join(DOCS, fn), encoding="utf-8").read()
    m = re.search(r"## 원본 데이터.*?```json\n(.*?)\n```", t, re.S)
    return json.loads(m.group(1)) if m else {}


def commons_name(s: str) -> str | None:
    """'[X.jpg](https://commons…/File:X.jpg)', 'File:X.jpg', 'https://commons.wikimedia.org/wiki/File:X.jpg' → 'X.jpg'"""
    if not s:
        return None
    m = re.search(r"File:([^|\])\"]+?\.(?:jpe?g|png|webp|gif|tiff?))", s, re.I)
    if m:
        return urllib.parse.unquote(m.group(1)).replace("_", " ").strip()
    if re.search(r"\.(jpe?g|png|webp|gif)$", s.strip(), re.I) and "/" not in s:
        return s.strip().replace("_", " ")
    return None


# ---------------------------------------------------------------- ① Wikibooks 원문 사진
def wikibooks_photos(recipes: list[dict]) -> dict[str, dict]:
    path = os.path.join(WB_RAW, "recipes_parsed.json")
    if not os.path.isfile(path):
        print("wikibooks_raw 없음 — fetch_wikibooks.py 를 먼저", flush=True)
        return {}
    by_url = {}
    for r in recipes:
        if r["sourceKey"] == "WIKIBOOKS":
            u = (r.get("source") or {}).get("url") or ""
            by_url[u] = r
            by_url[urllib.parse.unquote(u)] = r
    out = {}
    for p in json.load(open(path, encoding="utf-8")):
        url = p["recipe_data"]["url"]
        r = by_url.get(url) or by_url.get(urllib.parse.unquote(url))
        if not r:
            continue
        f = os.path.join(WB_RAW, p["filename"].replace("/", "_"))
        if not os.path.isfile(f):
            continue
        h = open(f, encoding="utf-8").read()
        body = h.split('id="mw-content-text"', 1)[-1].split('class="printfooter"', 1)[0]
        for m in re.finditer(r'<img[^>]+src="//upload\.wikimedia\.org/wikipedia/(?:commons|en)/thumb/\w/\w\w/([^/"]+)/[^"]*"[^>]*>', body):
            tag, name = m.group(0), urllib.parse.unquote(m.group(1))
            w = re.search(r'data-file-width="(\d+)"', tag)
            if ICON.search(name) or (w and int(w.group(1)) < 200):
                continue
            out[r["originalId"]] = {"commonsFile": name.replace("_", " "), "how": "wikibooks-page", "match": "SAME",
                                    "dish": None, "doc": "Wikibooks 원문 페이지"}
            break
    return out


# ---------------------------------------------------------------- ② 야마나시 47
def yamanashi(recipes: list[dict]) -> dict[str, dict]:
    maff = {"JP-MAFF-" + x["slug"]: x for x in json.load(open(os.path.join(EXTRA, "maff_ko.json"), encoding="utf-8")) if x.get("pref") == "yamanasi"}
    if not maff:
        return {}
    os.makedirs(RAW, exist_ok=True)
    page = os.path.join(RAW, "yamanashi.html")
    if not os.path.isfile(page):
        subprocess.run(["curl", "-sS", "-L", "-A", C.UA["User-Agent"], "-o", page, YAMA_PAGE], check=True)
    html = open(page, encoding="utf-8", errors="replace").read()
    # <a href="/documents/96943/12houtou.jpg">…alt=…ライセンス" />ほうとう（JPG：…）
    photos = {}
    for m in re.finditer(r'href="(/documents/\d+/(\d+)[a-z]+\.jpg)"[^>]*>.*?/>\s*([^<（]+)（JPG', html, re.S):
        photos[m.group(3).strip()] = YAMA_BASE + m.group(1)
    aliases = {"ずいき（いもがら）料理": ["いもがら入り太巻き寿司"], "あけぼの大豆料理": ["あけぼの大豆の枝豆"], "鳥もつ煮": ["鳥もつ煮"],
               "小豆ほうとう": ["小豆ほうとう"], "生ゆば": ["生湯葉"], "ゆば": ["生湯葉"]}
    out = {}
    for oid, x in maff.items():
        if not any(r["originalId"] == oid for r in recipes):
            continue
        ja = x["name_ja"]
        for name, url in photos.items():
            names = [name] + aliases.get(name, [])
            if any(norm(ja) == norm(n) for n in names):
                exact = norm(ja) == norm(name)
                out[oid] = {"url": url, "how": "yamanashi-47", "match": "SAME" if exact else "SIMILAR", "dish": None if exact else name,
                            "author": "山梨県", "license": "CC BY 2.1 JP", "licenseUrl": "https://creativecommons.org/licenses/by/2.1/jp/",
                            "sourceUrl": YAMA_PAGE, "site": "山梨県「特選やまなしの食」", "doc": "jp.md jp-08"}
                break
    return out


# ---------------------------------------------------------------- ③ 문서가 확인해 둔 Commons 사진
def doc_commons_photos() -> list[dict]:
    """[{names: [...], file, doc}] — 문서 데이터에서 요리 이름과 사진 파일을 짝지어 모은다"""
    out = []

    def add(names, file, doc):
        f = commons_name(file or "")
        ns = [n for n in names if isinstance(n, str) and n.strip()]
        if f and ns:
            out.append({"names": ns, "file": f, "doc": doc})

    d = md_data("es.md")
    for c in d.get("credits", []):
        add([c.get("used_in")], c.get("file"), "es.md")
    d = md_data("gb.md")
    for r in d.get("R", []):
        add([r.get("en"), r.get("ko")], r.get("file"), "gb.md")
    d = md_data("in.md")
    for w in d.get("wikibooks", []):
        if w.get("photo_license") and "미확인" not in w["photo_license"] and not w.get("memo"):
            add([w.get("title"), re.sub(r"\s*\(.*?\)", "", w.get("title") or "")], w.get("photo_file"), "in.md")
    d = md_data("tr.md")
    for c in (d.get("script") or {}).get("CR", []):
        add([c.get("key"), c.get("use")], c.get("file"), "tr.md")
    d = md_data("tw.md")
    recs = {r.get("key") or r.get("id"): r for r in d.get("RECIPES", []) if isinstance(r, dict)}
    for key, im in (d.get("IMGS") or {}).items():
        if "완성 요리" not in (im.get("t") or "") or "유사" in (im.get("t") or ""):
            continue  # 재료 사진·비슷한 요리 사진은 표지로 쓰지 않는다
        r = recs.get(key) or {}
        add([r.get("ko"), r.get("zh"), r.get("en"), r.get("title"), key], im.get("f"), "tw.md")
    d = md_data("cn.md")
    for r in d.get("recipes_data_json", []):
        add([r.get("ko"), r.get("zh"), r.get("en")], r.get("file"), "cn.md")
    d = md_data("de.md")
    for r in d.get("recipes", []):
        add([r.get("title"), r.get("page"), (r.get("ko") or "").split("(")[0]], r.get("photo_url") or r.get("photo"), "de.md")
    d = md_data("ru.md")
    for r in d.get("recipes_R", []):
        for c in r.get("cap") or []:
            add([r.get("k"), r.get("ko"), r.get("o"), r.get("en"), r.get("ru")], c.get("u") or c.get("t"), "ru.md")
            break
    d = md_data("pe.md")
    for r in d.get("recipes_R", []):
        add([r.get("k"), r.get("o"), re.sub(r"\s*\(.*?\)", "", r.get("o") or "")], r.get("if") or r.get("img") or r.get("iu"), "pe.md")
    d = md_data("ph.md")
    for key in ("recipes", "R", "recipes_R"):
        for r in d.get(key, []) or []:
            if isinstance(r, dict):
                f = r.get("file") or r.get("img") or r.get("photo") or r.get("if")
                add([r.get("ko"), r.get("k"), r.get("en"), r.get("o"), r.get("title")], f if isinstance(f, str) else None, "ph.md")
    return out


def match_docs(recipes: list[dict], docs: list[dict]) -> dict[str, dict]:
    index: dict[str, list[dict]] = {}
    for r in recipes:
        names = {r["title"], C.strip(r["title"])}
        o = (r.get("original") or {}).get("title")
        if o:
            names |= {o, C.strip(o), re.sub(r"(?i)^cookbook:", "", o)}
        for n in names:
            k = norm(n)
            if len(k) >= 3:
                index.setdefault(k, []).append(r)
    out = {}
    for d in docs:
        for n in d["names"]:
            for r in index.get(norm(n), []):
                out.setdefault(r["originalId"], {"commonsFile": d["file"], "how": "doc-photo", "match": "SAME", "dish": None, "doc": d["doc"]})
    return out


# ---------------------------------------------------------------- 받기
def download(url: str, raw: str) -> bool:
    if os.path.isfile(raw) and os.path.getsize(raw) > 0:
        return True
    for attempt in range(4):
        time.sleep(1.0)
        try:
            p = subprocess.run(["curl", "-sS", "-L", "--max-time", "60", "-A", C.UA["User-Agent"], "-o", raw + ".part", "-w", "%{http_code}", url],
                               capture_output=True, timeout=90)
        except subprocess.TimeoutExpired:
            continue
        code = p.stdout.decode().strip()
        if code == "200":
            os.replace(raw + ".part", raw)
            return True
        if code == "429":
            time.sleep(30 + attempt * 30)
            continue
        break
    return False


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(IMG, exist_ok=True)
    cache = json.load(open(C.CACHE, encoding="utf-8")) if os.path.isfile(C.CACHE) else {}
    recipes = json.load(open(C.PUBLIC, encoding="utf-8"))["recipes"]
    # 대상: 자기 사진이 없는 레시피(사진 없음 · 위키백과 참고 사진 · AI 이미지) — 출처가 준 사진은 건드리지 않는다
    own = lambda r: (r.get("cover") or "") and not r["cover"].startswith(("/seed/public/commons/", "/seed/public/ai/", "/seed/public/photos/"))  # noqa: E731
    targets = [r for r in recipes if not own(r)]
    print("targets", len(targets), flush=True)

    pick: dict[str, dict] = {}
    for src in (wikibooks_photos(targets), yamanashi(targets), match_docs(targets, doc_commons_photos())):
        print(f"  {len(src)} found", flush=True)
        for k, v in src.items():
            pick.setdefault(k, v)

    infos = C.file_info(sorted({p["commonsFile"] for p in pick.values() if p.get("commonsFile")}), cache)
    out, rejected = {}, {}
    for oid, p in pick.items():
        if p.get("commonsFile"):
            info = infos.get(p["commonsFile"])
            if not C.license_ok(info):
                lic = (info or {}).get("license") or "no-info"
                rejected[lic] = rejected.get(lic, 0) + 1
                continue
            p = dict(p, url=info["thumb"], author=info["author"], license=info["license"], licenseUrl=info["licenseUrl"],
                     sourceUrl=info["page"], site="Wikimedia Commons")
        name = hashlib.sha1(p["url"].encode("utf-8")).hexdigest()[:16]
        out[oid] = dict(p, file=name + ".webp")
    print("license ok", len(out), "rejected", rejected, flush=True)

    need = {o["file"]: o["url"] for o in out.values()}
    bad = [f for f, u in sorted(need.items()) if not download(u, os.path.join(RAW, f[:-5]))]
    names = sorted(f[:-5] for f in need if os.path.isfile(os.path.join(RAW, f[:-5])))
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), RAW, IMG], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip()[-300:], p.stderr.decode("utf-8", "replace").strip()[:300])
    final = {oid: {k: v for k, v in o.items() if k != "url"} for oid, o in out.items() if os.path.isfile(os.path.join(IMG, o["file"]))}
    keep = {o["file"] for o in final.values()}
    for f in os.listdir(IMG):
        if f not in keep:
            os.remove(os.path.join(IMG, f))
    json.dump(dict(sorted(final.items())), open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    by = {}
    for o in final.values():
        by[o["how"]] = by.get(o["how"], 0) + 1
    print("done", len(final), by, "· bad downloads", len(bad))


if __name__ == "__main__":
    main()
