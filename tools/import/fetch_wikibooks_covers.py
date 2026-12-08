"""사진 없는 Wikibooks 레시피에 그 레시피 문서(en.wikibooks.org)의 대표 사진을 붙인다 — 같은 레시피의 사진이라 match=SAME.

python -I tools/import/fetch_wikibooks_covers.py
then: python -I tools/import/add_extra_sources.py   (commons_covers.json 의 사진을 레시피 cover · coverCredit 로)

- 위키북스 문서의 pageimages(pilicense=free)만 보고, Commons 에서 라이선스를 다시 확인한다(fetch_commons_covers.py 와 같은 기준:
  CC0 · 퍼블릭 도메인 · CC BY · CC BY-SA, 별도 제한 표시가 있으면 뺌). Commons 에 없는(위키북스 로컬) 파일은 쓰지 않는다.
- 결과는 tools/import/extra/commons_covers.json 에 how="wikibooks" 로 더한다(이미 있는 항목은 그대로 둔다).
- 사진 사본·변환·요청 간격은 fetch_commons_covers.py 의 것을 그대로 쓴다.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import subprocess
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("fcc", os.path.join(HERE, "fetch_commons_covers.py"))
C = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(C)


def wikibooks_images(titles: list[str], cache: dict) -> dict:
    todo = sorted({t for t in titles if f"wb:{t}" not in cache})
    for i in range(0, len(todo), 50):
        chunk = todo[i:i + 50]
        q = urllib.parse.urlencode(dict(action="query", format="json", formatversion=2, redirects=1, prop="pageimages",
                                        piprop="name", pilicense="free", titles="|".join(chunk)))
        j = C.get_json("https://en.wikibooks.org/w/api.php?" + q).get("query", {})
        nm = {x["from"]: x["to"] for x in j.get("normalized", [])}
        rd = {x["from"]: x["to"] for x in j.get("redirects", [])}
        pages = {p["title"]: p for p in j.get("pages", [])}
        for t in chunk:
            k = rd.get(nm.get(t, t), nm.get(t, t))
            p = pages.get(k) or {}
            cache[f"wb:{t}"] = {"page": k, "image": p["pageimage"]} if p.get("pageimage") and not p.get("missing") else None
        C.save_cache(cache)
        print("wikibooks", min(i + 50, len(todo)), "/", len(todo), flush=True)
    return {t: cache.get(f"wb:{t}") for t in titles}


def main() -> None:
    os.makedirs(C.RAW, exist_ok=True)
    os.makedirs(C.IMG, exist_ok=True)
    cache = json.load(open(C.CACHE, encoding="utf-8")) if os.path.isfile(C.CACHE) else {}
    doc = json.load(open(C.PUBLIC, encoding="utf-8"))
    wb = {r["id"]: r for r in json.load(open(os.path.join(C.EXTRA, "wikibooks.json"), encoding="utf-8"))["recipes"]}
    covers = json.load(open(C.OUT, encoding="utf-8")) if os.path.isfile(C.OUT) else {}
    targets = {}
    for r in doc["recipes"]:
        oid = r["originalId"]
        if r["sourceKey"] != "WIKIBOOKS" or r.get("cover") or oid in covers or oid not in wb:
            continue
        targets[oid] = urllib.parse.unquote(wb[oid]["url"].split("/wiki/", 1)[1]).replace("_", " ")
    print("targets", len(targets), flush=True)
    hits = wikibooks_images(sorted(set(targets.values())), cache)
    pick = {oid: hits[t] for oid, t in targets.items() if hits.get(t) and not C.BAD_FILE.search(hits[t]["image"])}
    print("page images", len(pick), flush=True)
    infos = C.file_info(sorted({p["image"] for p in pick.values()}), cache)
    out, rejected = {}, {}
    for oid, p in pick.items():
        info = infos.get(p["image"])
        if not C.license_ok(info):
            k = (info or {}).get("license") or "no-info"
            rejected[k] = rejected.get(k, 0) + 1
            continue
        name = hashlib.sha1(p["image"].encode("utf-8")).hexdigest()[:16]
        out[oid] = {"file": name + ".webp", "commonsFile": p["image"], "wikiPage": "wikibooks:" + p["page"], "how": "wikibooks",
                    "match": "SAME", "dish": None, "author": info["author"], "license": info["license"],
                    "licenseUrl": info["licenseUrl"], "sourceUrl": info["page"], "thumb": info["thumb"]}
    print("license ok", len(out), "rejected", rejected, flush=True)
    bad = []
    need = {o["file"]: o["thumb"] for o in out.values()}
    for n, (f, url) in enumerate(sorted(need.items()), 1):
        raw = os.path.join(C.RAW, f[:-5])
        if os.path.isfile(raw) and os.path.getsize(raw) > 0:
            continue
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
                break
            if code == "429":
                time.sleep(30 + attempt * 30)
                continue
            break
        if not os.path.isfile(raw):
            bad.append(f)
        if n % 100 == 0:
            print("download", n, "/", len(need), flush=True)
    names = sorted(f[:-5] for f in need if os.path.isfile(os.path.join(C.RAW, f[:-5])))
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), C.RAW, C.IMG], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()[:300])
    added = 0
    for oid, o in out.items():
        if os.path.isfile(os.path.join(C.IMG, o["file"])):
            covers[oid] = {k: v for k, v in o.items() if k != "thumb"}
            added += 1
    json.dump(dict(sorted(covers.items())), open(C.OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done: added", added, "· total", len(covers), "· bad downloads", len(bad))


if __name__ == "__main__":
    main()
