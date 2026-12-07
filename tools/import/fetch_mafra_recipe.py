"""농림수산식품교육문화정보원 레시피 오픈API 수집 (농식품 공공데이터 포털 data.mafra.go.kr, 이용허락범위 제한 없음).

python -I tools/import/fetch_mafra_recipe.py
then: python -I tools/import/add_extra_sources.py

- 레시피 기본정보 Grid_20150827000000000226_1 (data.go.kr 15057205)
  레시피 재료정보 Grid_20150827000000000227_1 (data.go.kr 15058981)
  레시피 과정정보 Grid_20150827000000000228_1 (data.go.kr 15056535)
- 인증키는 환경 변수 SOTDAM_MAFRA_KEY(없으면 Windows 사용자 환경 변수)에서만 읽고, 화면·파일에 남기지 않는다.
- 사진 주소는 저장하지 않는다(사진은 쓰지 않음).
- 결과: tools/import/extra/mafra_recipe.json  {recipes:[{basic, ingredients:[...], steps:[...]}]}
"""
import json
import os
import sys
import time
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
BASE = "http://211.237.50.150:7080/openapi"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "extra", "mafra_recipe.json")
GRID_BASIC = "Grid_20150827000000000226_1"
GRID_IRDNT = "Grid_20150827000000000227_1"
GRID_STEP = "Grid_20150827000000000228_1"
PAGE = 1000


def api_key():
    k = os.environ.get("SOTDAM_MAFRA_KEY")
    if not k and os.name == "nt":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as h:
                k = winreg.QueryValueEx(h, "SOTDAM_MAFRA_KEY")[0]
        except OSError:
            k = None
    if not k:
        sys.exit("SOTDAM_MAFRA_KEY 가 없어요. PowerShell에서 setx SOTDAM_MAFRA_KEY \"키\" 로 등록해 주세요.")
    return k.strip()


KEY = api_key()


def page(grid, start, end):
    url = f"{BASE}/{KEY}/json/{grid}/{start}/{end}"
    err = ""
    for attempt in range(3):
        try:
            raw = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "sotdam-import"}), timeout=60).read().decode("utf-8", "replace")
            time.sleep(0.3)
            try:
                d = json.loads(raw)[grid]
            except (ValueError, KeyError):
                raise RuntimeError(f"{grid}: 응답 형식이 달라요 · {raw[:160].replace(KEY, '***')}")
            code = (d.get("result") or {}).get("code")
            if code != "INFO-000":
                raise RuntimeError(f"{grid}: {code} {(d.get('result') or {}).get('message')}")
            return d
        except RuntimeError:
            raise
        except Exception as e:  # noqa
            err = str(e).replace(KEY, "***")
            time.sleep(2 + attempt * 2)
    raise RuntimeError(f"{grid}: {err}")


def strip_img(row):
    return {k: v for k, v in row.items() if "IMG" not in k.upper() and k != "ROW_NUM"}


def all_rows(grid):
    first = page(grid, 1, PAGE)
    total, rows = int(first["totalCnt"]), list(first.get("row") or [])
    while len(rows) < total:
        nxt = page(grid, len(rows) + 1, len(rows) + PAGE).get("row") or []
        if not nxt:
            break
        rows += nxt
    print(grid, "rows", len(rows), "/", total, flush=True)
    if len(rows) != total:
        raise RuntimeError(f"{grid}: {total}건 중 {len(rows)}건만 받았어요")
    return [strip_img(r) for r in rows]


def main() -> None:
    basics, irdnts, steps = all_rows(GRID_BASIC), all_rows(GRID_IRDNT), all_rows(GRID_STEP)
    by_i, by_s = {}, {}
    for r in irdnts:
        by_i.setdefault(int(r["RECIPE_ID"]), []).append(r)
    for r in steps:
        by_s.setdefault(int(r["RECIPE_ID"]), []).append(r)
    out = []
    for b in sorted(basics, key=lambda r: int(r["RECIPE_ID"])):
        rid = int(b["RECIPE_ID"])
        out.append({"basic": b,
                    "ingredients": sorted(by_i.get(rid, []), key=lambda r: int(r.get("IRDNT_SN") or 0)),
                    "steps": sorted(by_s.get(rid, []), key=lambda r: int(r.get("COOKING_NO") or 0))})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"recipes": out}, open(OUT, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("done recipes", len(out), "->", OUT)


if __name__ == "__main__":
    main()
