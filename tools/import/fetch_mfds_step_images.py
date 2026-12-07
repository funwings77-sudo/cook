"""식약처 「조리식품의 레시피 DB」(COOKRCP01) 단계 사진 사본 만들기 — 레시피 화면·요리 모드의 단계마다 사진.

python -I tools/import/fetch_mfds_step_images.py     # 이어 받기(받은 것은 건너뜀)
then: python -I tools/import/add_extra_sources.py    (단계 글이 맞는 단계에만 사진을 붙인다)

- 먼저 fetch_mfds_cookrcp01.py 로 단계 사진 주소(MANUAL_IMGnn)를 받아 둔다. 인증키는 여기서 쓰지 않는다(사진은 공개 주소).
- 이용허락범위 제한 없음(data.go.kr/data/15060073) — 대표 사진과 같은 자료의 일부. 출처는 레시피 출처 표기로 함께 밝힌다.
- 외부 주소를 그대로 쓰지 않고 cook 서버에 사본을 둔다(식약처 주소가 바뀌거나 느려도 화면이 안 깨지게).
- 원본은 tools/import/extra/mfds_step_raw/ (git 제외)에 받아 두고, apps/web 의 sharp 로 가로 480px 이하 webp 로 바꿔
  apps/api/src/main/resources/static/seed/public/kr-steps/<RCP_SEQ>-<단계>.webp 에 쓴다.
- 식약처 서버에 부담이 없게 동시에 2건, 요청마다 0.3초 쉼.
"""
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

sys.stdout.reconfigure(encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(HERE, "extra", "mfds_cookrcp01.json")
RAW = os.path.join(HERE, "extra", "mfds_step_raw")
OUT = os.path.join(REPO, "apps", "api", "src", "main", "resources", "static", "seed", "public", "kr-steps")
UA = "sotdam-import/1.0"


def jobs() -> list[tuple[str, str]]:
    out = []
    for r in json.load(open(SRC, encoding="utf-8"))["recipes"]:
        for k, st in enumerate(r.get("steps") or [], 1):
            u = st.get("image")
            if u and u.startswith("http") and "foodsafetykorea.go.kr/" in u:
                out.append((f"{r['seq']}-{k}", u.replace("http://", "https://", 1)))
    return out


def fetch(job: tuple[str, str]) -> tuple[str, str | None]:
    name, url = job
    dst = os.path.join(RAW, name)
    if os.path.isfile(dst) and os.path.getsize(dst) > 0:
        return name, None
    err = ""
    for attempt in range(3):
        try:
            p = subprocess.run(["curl", "-sS", "-L", "--max-time", "40", "-A", UA, "-o", dst + ".part", "-w", "%{http_code} %{content_type}", url],
                               capture_output=True, timeout=60)
        except subprocess.TimeoutExpired:  # curl 이 시간 제한을 넘겨 멈추면 다시 시도
            err = "timeout"
            time.sleep(3 + attempt * 5)
            continue
        code, _, ctype = p.stdout.decode(errors="replace").partition(" ")
        if p.returncode == 0 and code == "200" and ctype.startswith("image/"):
            os.replace(dst + ".part", dst)
            time.sleep(0.3)
            return name, None
        err = f"{code} {ctype} curl{p.returncode}"
        if code == "404":
            break
        time.sleep(3 + attempt * 5)
    if os.path.isfile(dst + ".part"):
        os.remove(dst + ".part")
    return name, err


def main() -> None:
    os.makedirs(RAW, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    todo = jobs()
    bad = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for n, (name, err) in enumerate(pool.map(fetch, todo), 1):
            if err:
                bad.append((name, err))
            if n % 500 == 0 or n == len(todo):
                print(n, "/", len(todo), "bad", len(bad), flush=True)
    # webp 변환(바뀐 것만) — 받은 원본 목록을 넘긴다
    names = sorted(n for n, _ in todo if os.path.isfile(os.path.join(RAW, n)))
    p = subprocess.run(["node", os.path.join(HERE, "to_webp.mjs"), RAW, OUT], input="\n".join(names).encode("utf-8"), capture_output=True)
    print(p.stdout.decode("utf-8", "replace").strip(), p.stderr.decode("utf-8", "replace").strip()[:500])
    # 더 이상 없는 단계 사진 지우기(멱등)
    keep = {n + ".webp" for n in names}
    for f in os.listdir(OUT):
        if f not in keep:
            os.remove(os.path.join(OUT, f))
    print("done", len(names), "bad", len(bad), bad[:20])


if __name__ == "__main__":
    main()
