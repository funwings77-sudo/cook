"""농진청 '이달의 식재료' 레시피 대표 사진 받기 (data.go.kr 15168024, 이용허락범위 제한 없음).

python -I tools/import/fetch_rda_photos.py
then: node tools/import/webp_rda_photos.mjs   (WebP로 줄여 apps/api/.../static/seed/public/rda/<번호>.webp)

- 인증키는 fetch_rda_month.py 와 같이 환경 변수에서만 읽는다.
- 원본은 tools/import/extra/rda_img_raw/ (git 에 넣지 않음). JPEG/PNG 가 아니면 버린다.
"""
import os
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_rda_month as F  # noqa: E402  (키 읽기·API 부르기 재사용 — import 만으로는 수집을 돌리지 않게 아래 main 가드 필요)

RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), "extra", "rda_img_raw")
MAX_BYTES = 3 * 1024 * 1024


def main() -> int:
    os.makedirs(RAW, exist_ok=True)
    urls = {}
    for m in range(1, 13):
        for it in F.items(F.call("recipeList", srchMonth=str(m), srchFdmtNm="")):
            sn, u = str(it.get("recipeSn")), it.get("recipeImgUrl")
            if sn and u and u.startswith("https://www.nics.go.kr/"):
                urls.setdefault(sn, u)
    got = skip = bad = 0
    for sn, u in sorted(urls.items(), key=lambda x: int(x[0])):
        dst = os.path.join(RAW, f"{int(sn):04d}.jpg")
        if os.path.isfile(dst) and os.path.getsize(dst) > 1000:
            skip += 1
            continue
        try:
            r = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "sotdam-import"}), timeout=40)
            b = r.read(MAX_BYTES + 1)
        except Exception as e:  # noqa
            print("fail", sn, str(e)[:80])
            bad += 1
            continue
        if len(b) > MAX_BYTES or not (b[:3] == b"\xff\xd8\xff" or b[:8] == b"\x89PNG\r\n\x1a\n"):
            bad += 1
            continue
        open(dst, "wb").write(b)
        got += 1
        time.sleep(0.3)
    print("photos", len(urls), "downloaded", got, "already", skip, "bad", bad)
    return 0


if __name__ == "__main__":
    sys.exit(main())
