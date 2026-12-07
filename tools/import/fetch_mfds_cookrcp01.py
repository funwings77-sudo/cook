"""식품의약품안전처 「조리식품의 레시피 DB」(COOKRCP01) 전체 수집 — 이미 들어간 식약처 레시피의 영양·팁 보강용.

python -I tools/import/fetch_mfds_cookrcp01.py
then: python -I tools/import/add_extra_sources.py   (KR-MFDS-<RCP_SEQ> 레시피에 공식 영양·저감 조리 팁·해시태그를 붙인다)

- 인증키: 식품안전나라(foodsafetykorea.go.kr) 인증키를 환경 변수 SOTDAM_FOODSAFETY_KEY 에서만 읽는다(화면·파일에 남기지 않음).
- 이용허락범위 제한 없음(data.go.kr/data/15060073).
- 결과: tools/import/extra/mfds_cookrcp01.json  {recipes:[{seq, name, kcal, carbs, protein, fat, sodiumMg, weight, hashtag, naTip,
  parts, mainImage, steps:[{text, image}]}]}  — 사진은 주소만(사본은 fetch_mfds_step_images.py 가 만든다)
"""
import json
import os
import sys
import time
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "extra", "mfds_cookrcp01.json")
BASE = "http://openapi.foodsafetykorea.go.kr/api/{key}/COOKRCP01/json/{a}/{b}"


def api_key() -> str:
    k = os.environ.get("SOTDAM_FOODSAFETY_KEY")
    if not k and os.name == "nt":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as h:
                k = winreg.QueryValueEx(h, "SOTDAM_FOODSAFETY_KEY")[0]
        except OSError:
            k = None
    if not k:
        sys.exit("SOTDAM_FOODSAFETY_KEY 가 없어요. PowerShell에서 setx SOTDAM_FOODSAFETY_KEY \"키\" 로 등록해 주세요.")
    return k.strip()


KEY = api_key()


def page(a: int, b: int) -> dict:
    err = ""
    for attempt in range(4):
        try:
            raw = urllib.request.urlopen(urllib.request.Request(BASE.format(key=KEY, a=a, b=b), headers={"User-Agent": "sotdam-import"}), timeout=90).read()
            d = json.loads(raw.decode("utf-8"))["COOKRCP01"]
            code = (d.get("RESULT") or {}).get("CODE")
            if code not in ("INFO-000", "INFO-200"):
                raise RuntimeError(f"{code} {(d.get('RESULT') or {}).get('MSG')}")
            return d
        except RuntimeError:
            raise
        except Exception as e:  # noqa
            err = str(e).replace(KEY, "***")
            time.sleep(3 + attempt * 5)
    raise RuntimeError(err)


def num(v):
    try:
        f = float(str(v).strip())
        return f if f >= 0 else None
    except (TypeError, ValueError):
        return None


def main() -> None:
    first = page(1, 1)
    total = int(first.get("total_count") or 0)
    rows = []
    for a in range(1, total + 1, 1000):
        rows += page(a, min(total, a + 999)).get("row") or []
        print(len(rows), "/", total, flush=True)
        time.sleep(1)
    out = []
    for r in rows:
        out.append({"seq": int(r["RCP_SEQ"]), "name": (r.get("RCP_NM") or "").strip(), "kcal": num(r.get("INFO_ENG")), "carbs": num(r.get("INFO_CAR")),
                    "protein": num(r.get("INFO_PRO")), "fat": num(r.get("INFO_FAT")), "sodiumMg": num(r.get("INFO_NA")),
                    "weight": (r.get("INFO_WGT") or "").strip() or None, "hashtag": (r.get("HASH_TAG") or "").strip() or None,
                    "naTip": (r.get("RCP_NA_TIP") or "").strip() or None,
                    "parts": (r.get("RCP_PARTS_DTLS") or "").strip() or None,
                    "mainImage": (r.get("ATT_FILE_NO_MK") or r.get("ATT_FILE_NO_MAIN") or "").strip() or None,
                    "steps": [{"text": (r.get(f"MANUAL{i:02d}") or "").strip(), "image": (r.get(f"MANUAL_IMG{i:02d}") or "").strip() or None}
                              for i in range(1, 21) if (r.get(f"MANUAL{i:02d}") or "").strip() or (r.get(f"MANUAL_IMG{i:02d}") or "").strip()]})
    out.sort(key=lambda x: x["seq"])
    json.dump({"recipes": out}, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done", len(out), "->", OUT)


if __name__ == "__main__":
    main()
