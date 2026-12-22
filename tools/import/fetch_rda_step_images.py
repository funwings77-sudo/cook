"""농진청 '이달의 식재료' 레시피(data.go.kr 15168024, 이용허락범위 제한 없음)의 조리 과정 사진 — 레시피 화면·요리 모드의 단계마다 사진.
2026-12-22 사용자 요청: "요리 단계별 이미지도 완성된 이미지만 나와. 단계별로 이미지가 노출되도록 해줘"

python -I tools/import/fetch_rda_step_images.py
then: python -I tools/import/add_extra_sources.py   (단계 수가 맞는 레시피에만 붙인다)

- recipeCont 의 ckngImgList(조리 과정 사진 주소)를 다시 받는다. 0번은 재료 사진, 1..N 번이 1..N 단계(마지막은 완성).
- 인증키는 fetch_rda_month.py 와 같이 환경 변수에서만 읽고 남기지 않는다.
- 원본: tools/import/extra/rda_step_raw/ (git 제외) → 가로 480 이하 webp: apps/api/.../static/seed/public/kr-rda-steps/<번호>-<k>.webp
- 결과: tools/import/extra/rda_steps.json  {recipeSn: 사진 수}
- 농진청 서버에 부담이 없게 요청마다 0.3초 이상 쉰다.
"""
from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import time

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
EXTRA = os.path.join(HERE, "extra")
RAW = os.path.join(EXTRA, "rda_step_raw")
IMG = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public", "kr-rda-steps")
OUT = os.path.join(EXTRA, "rda_steps.json")
URLS = os.path.join(EXTRA, "rda_step_urls.json")

_spec = importlib.util.spec_from_file_location("rda_month", os.path.join(HERE, "fetch_rda_month.py"))
F = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(F)


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(IMG, exist_ok=True)
    sns = [d["recipeSn"] for d in json.load(open(os.path.join(EXTRA, "rda_month.json"), encoding="utf-8"))["recipes"]]
    urls: dict[str, list[str]] = json.load(open(URLS, encoding="utf-8")) if os.path.isfile(URLS) else {}
    for n, sn in enumerate(sns, 1):
        if sn in urls:
            continue
        try:
            b = F.body(F.call("recipeCont", srchRecipeSn=sn))
        except RuntimeError as e:
            print("skip", sn, str(e)[:80], flush=True)
            continue
        lst = ((b.get("ckngImgList") or {}).get("ckngImg")) or []
        lst = lst if isinstance(lst, list) else [lst]
        urls[sn] = [x.get("ckngImgUrl") or "" for x in lst]
        if n % 50 == 0:
            json.dump(urls, open(URLS, "w", encoding="utf-8"))
            print("urls", n, "/", len(sns), flush=True)
    json.dump(urls, open(URLS, "w", encoding="utf-8"))
    names, bad = [], 0
    todo = [(sn, k, u) for sn, us in urls.items() for k, u in enumerate(us) if k > 0 and u.startswith("https://www.nics.go.kr/")]
    print("images", len(todo), flush=True)
    for n, (sn, k, u) in enumerate(todo, 1):
        name = f"{sn}-{k}"
        raw = os.path.join(RAW, name)
        if not (os.path.isfile(raw) and os.path.getsize(raw) > 1000):
            ok = False
            for attempt in range(3):
                time.sleep(0.3)
                p = subprocess.run(["curl", "-sS", "-L", "--max-time", "60", "-A", "sotdam-import", "-o", raw + ".part", "-w", "%{http_code}", u],
                                   capture_output=True, timeout=90)
                if p.stdout.decode().strip() == "200" and os.path.getsize(raw + ".part") > 1000:
                    with open(raw + ".part", "rb") as fh:
                        head = fh.read(4)
                    if head[:3] == b"\xff\xd8\xff" or head == b"\x89PNG":
                        os.replace(raw + ".part", raw)
                        ok = True
                        break
                time.sleep(2 + attempt * 3)
            if not ok:
                bad += 1
                if os.path.isfile(raw + ".part"):
                    os.remove(raw + ".part")
                continue
        names.append(name)
        if n % 300 == 0:
            print("download", n, "/", len(todo), flush=True)
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), RAW, IMG], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()[:300])
    have = {sn: len(us) for sn, us in urls.items()}
    json.dump(dict(sorted(have.items(), key=lambda x: int(x[0]))), open(OUT, "w", encoding="utf-8", newline="\n"), indent=0)
    print("done · recipes", len(have), "· images", len(names), "· failed", bad)


if __name__ == "__main__":
    main()
