"""Wikibooks Cookbook 레시피 원문의 '단계 안 사진'을 그 단계에 붙인다 — 레시피 화면·요리 모드의 단계마다 사진.
2026-12-22 사용자 요청: "요리 단계별 이미지도 완성된 이미지만 나와. 단계별로 이미지가 노출되도록 해줘"

python -I tools/import/fetch_wikibooks_step_images.py
then: python -I tools/import/add_extra_sources.py   (단계 수가 원문과 같은 레시피에만 붙이고, 사진 저작자·라이선스를 출처 줄에 더한다)

- 원문 페이지(영어 Wikibooks)의 순서 목록(Procedure · Directions · Method …) 항목 '안에' 든 사진만 그 단계 사진으로 본다.
  (오른쪽에 떠 있는 완성 사진·글 사이 사진은 어느 단계인지 알 수 없어 쓰지 않는다)
- 사진 라이선스를 다시 확인한다: CC0 · 퍼블릭 도메인 · CC BY · CC BY-SA 만, 제한 표시가 있으면 버린다. 저작자를 모르면(퍼블릭 도메인 빼고) 쓰지 않는다.
- 사본: apps/api/.../static/seed/public/wb-steps/<해시>.webp (가로 480 이하). 결과: tools/import/extra/wb_steps.json
  원본: tools/import/extra/wb_step_raw/ (git 제외). 위키미디어에 부담이 없게 요청 사이 1.5초 이상 쉰다.
"""
from __future__ import annotations

import hashlib
import html as H
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
EXTRA = os.path.join(HERE, "extra")
RAW = os.path.join(EXTRA, "wb_step_raw")
IMG = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public", "wb-steps")
OUT = os.path.join(EXTRA, "wb_steps.json")
CACHE = os.path.join(EXTRA, "wb_steps_cache.json")
UA = {"User-Agent": "sotdam-import/1.0 (recipe app; step photos with attribution)"}
API = "https://en.wikibooks.org/w/api.php"
OK_LICENSE = re.compile(r"(?i)^(cc0|cc[- ]?zero|public domain|pd\b|pd-|cc[- ]by(-sa)?[- ]?\d(\.\d)?)")
PROC = re.compile(r"(?i)procedure|direction|method|preparation|instruction|steps|making|cooking|assembly")
_last = [0.0]


def get(params: dict) -> dict:
    url = API + "?" + urllib.parse.urlencode(dict(params, format="json", formatversion=2))
    for attempt in range(8):
        wait = 1.5 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                ra = e.headers.get("Retry-After")
                time.sleep(int(ra) if ra and ra.isdigit() else 30 + attempt * 30)
                continue
            raise
        except Exception:  # noqa
            time.sleep(10 + attempt * 10)
    raise RuntimeError("too many retries")


def plain(t: str) -> str:
    return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", t or ""))).strip()


def step_images(html: str) -> tuple[int, dict[int, str]] | None:
    """조리 순서 목록의 항목 수와, 사진이 든 항목 번호(0부터) → 파일 이름"""
    heads = list(re.finditer(r"<h([23])[^>]*>(.*?)</h\1>", html, re.S))
    for i, h in enumerate(heads):
        if not PROC.search(plain(h.group(2))):
            continue
        end = heads[i + 1].start() if i + 1 < len(heads) else len(html)
        sec = html[h.end():end]
        m = re.search(r"<ol[^>]*>(.*)</ol>", sec, re.S)
        if not m:
            continue
        body = m.group(1)
        # 바깥 목록 항목만(안쪽 목록은 항목 안에 남긴다)
        items, depth, start = [], 0, None
        for t in re.finditer(r"<(/?)(li|ol|ul)\b[^>]*>", body):
            close, tag = t.group(1) == "/", t.group(2)
            if tag in ("ol", "ul"):
                depth += -1 if close else 1
                continue
            if depth:
                continue
            if not close:
                start = t.end()
            elif start is not None:
                items.append(body[start:t.start()])
                start = None
        imgs = {}
        for k, it in enumerate(items):
            f = re.search(r'href="/wiki/File:([^"#?]+)"', it)
            if f and re.search(r"(?i)\.(jpe?g|png|webp)$", f.group(1)):
                imgs[k] = urllib.parse.unquote(f.group(1)).replace("_", " ")
        return len(items), imgs
    return None


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(IMG, exist_ok=True)
    cache = json.load(open(CACHE, encoding="utf-8")) if os.path.isfile(CACHE) else {}
    src = json.load(open(os.path.join(EXTRA, "wikibooks.json"), encoding="utf-8"))["recipes"]
    title_of = {s["id"]: urllib.parse.unquote(s["url"].split("/wiki/", 1)[1]).replace("_", " ") for s in src}
    # ① 사진이 든 페이지만 고른다(한 번에 50쪽)
    todo = [t for t in title_of.values() if f"n:{t}" not in cache]
    for i in range(0, len(todo), 50):
        chunk, cont = todo[i:i + 50], {}
        got = {t: 0 for t in chunk}
        while True:
            j = get(dict(action="query", prop="images", imlimit="max", titles="|".join(chunk), **cont))
            for p in j.get("query", {}).get("pages", []):
                if p["title"] in got:
                    got[p["title"]] += sum(1 for x in p.get("images", []) if re.search(r"(?i)\.(jpe?g|png|webp)$", x["title"]))
            if "continue" not in j:
                break
            cont = j["continue"]
        for t in chunk:
            cache[f"n:{t}"] = got[t]
        json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False)
    with_img = [t for t in title_of.values() if cache.get(f"n:{t}", 0) >= 1]
    print("pages with photos", len(with_img), "of", len(title_of), flush=True)
    # ② 그 페이지의 조리 순서 목록에서 항목 안 사진
    for n, t in enumerate(with_img, 1):
        if f"p:{t}" in cache:
            continue
        j = get(dict(action="parse", page=t, prop="text", disablelimitreport=1, redirects=1))
        r = step_images(((j.get("parse") or {}).get("text")) or "")
        cache[f"p:{t}"] = {"n": r[0], "imgs": r[1]} if r else None
        if n % 25 == 0:
            json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False)
            print("parsed", n, "/", len(with_img), flush=True)
    json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False)
    found = {sid: cache[f"p:{t}"] for sid, t in title_of.items() if (cache.get(f"p:{t}") or {}).get("imgs")}
    files = sorted({f for v in found.values() for f in v["imgs"].values()})
    print("recipes with step photos", len(found), "· files", len(files), flush=True)
    # ③ 라이선스
    info = {}
    for i in range(0, len(files), 50):
        chunk = files[i:i + 50]
        j = get(dict(action="query", prop="imageinfo", iiprop="url|extmetadata", iiurlwidth=500, titles="|".join("File:" + f for f in chunk)))
        q = j.get("query", {})
        nm = {x["to"]: x["from"] for x in q.get("normalized", [])}
        for p in q.get("pages", []):
            f = nm.get(p["title"], p["title"])[5:]
            ii = (p.get("imageinfo") or [None])[0]
            if not ii:
                continue
            m = ii.get("extmetadata") or {}
            v = lambda k: plain((m.get(k) or {}).get("value") or "")  # noqa: E731
            info[f] = {"thumb": ii.get("thumburl"), "page": ii.get("descriptionurl"), "license": v("LicenseShortName"),
                       "licenseUrl": v("LicenseUrl") or None, "author": (v("Artist") or v("Credit"))[:120] or None, "restrictions": v("Restrictions")}

    def ok(x):
        if not x or not x.get("thumb") or x.get("restrictions") or not OK_LICENSE.match((x.get("license") or "").strip()):
            return False
        return bool(x.get("author")) or bool(re.match(r"(?i)public domain|cc0|pd", x["license"]))

    good = {f: x for f, x in info.items() if ok(x)}
    print("license ok", len(good), "of", len(files), flush=True)
    # ④ 받기 · webp
    names = []
    for f, x in sorted(good.items()):
        name = hashlib.sha1(f.encode("utf-8")).hexdigest()[:16]
        raw = os.path.join(RAW, name)
        if not (os.path.isfile(raw) and os.path.getsize(raw) > 0):
            url = x["thumb"]
            m = re.match(r"https://(?:thumb|upload)\.wikimedia\.org/wikipedia/commons/thumb/(.+?)/\d+px-([^?]+)", url)
            if m:  # 캐시가 잘 된 500px(어차피 480 으로 줄인다)
                url = f"https://upload.wikimedia.org/wikipedia/commons/{m.group(1)}"  # 원본(썸네일 서버는 자주 막힌다) — 받은 뒤 480 으로 줄인다
            ok = False
            for attempt in range(4):
                time.sleep(1.0)
                p = subprocess.run(["curl", "-sS", "-L", "--max-time", "180", "--max-filesize", "26214400", "-A", UA["User-Agent"], "-o", raw + ".part", "-w", "%{http_code}", url],
                                   capture_output=True, timeout=200)
                code = p.stdout.decode().strip()
                if code == "200" and os.path.getsize(raw + ".part") > 1000:
                    os.replace(raw + ".part", raw)
                    ok = True
                    break
                if code == "429":
                    time.sleep(30 + attempt * 30)
                    continue
                url = x["thumb"]  # 원본이 500px 보다 작으면 500px 가 없다 → 받은 주소 그대로
            if not ok:
                continue
        names.append(name)
        x["file"] = name + ".webp"
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), RAW, IMG], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()[:300])
    out = {}
    for sid, v in found.items():
        imgs = {}
        for k, f in v["imgs"].items():
            x = good.get(f)
            if x and x.get("file") and os.path.isfile(os.path.join(IMG, x["file"])):
                imgs[str(k)] = {"file": x["file"], "commonsFile": f, "author": x["author"], "license": x["license"],
                                "licenseUrl": x["licenseUrl"], "sourceUrl": x["page"]}
        if imgs:
            out[sid] = {"n": v["n"], "images": imgs}
    keep = {i["file"] for v in out.values() for i in v["images"].values()}
    for f in os.listdir(IMG):
        if f not in keep:
            os.remove(os.path.join(IMG, f))
    json.dump(dict(sorted(out.items())), open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done · recipes", len(out), "· step photos", sum(len(v["images"]) for v in out.values()))


if __name__ == "__main__":
    main()
