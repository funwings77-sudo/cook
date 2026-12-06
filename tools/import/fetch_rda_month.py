"""농촌진흥청 국립식량과학원 '농식품 이달의 식재료' 오픈API 수집 (data.go.kr 15168024, 이용허락범위 제한 없음).

python -I tools/import/fetch_rda_month.py

- 인증키는 환경 변수 SOTDAM_DATA_GO_KR_KEY(없으면 Windows 사용자 환경 변수)에서만 읽고, 화면·파일에 남기지 않는다.
- 사진 주소는 저장하지 않는다(사진은 쓰지 않음).
- 결과: tools/import/extra/rda_month.json  {recipes:[...], foods:[...]}
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
BASE = "https://apis.data.go.kr/1390803/allbaroFoodMonth"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "extra", "rda_month.json")


def api_key():
    k = os.environ.get("SOTDAM_DATA_GO_KR_KEY")
    if not k and os.name == "nt":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as h:
                k = winreg.QueryValueEx(h, "SOTDAM_DATA_GO_KR_KEY")[0]
        except OSError:
            k = None
    if not k:
        sys.exit("SOTDAM_DATA_GO_KR_KEY 가 없어요. PowerShell에서 setx SOTDAM_DATA_GO_KR_KEY \"키\" 로 등록해 주세요.")
    k = k.strip()
    # Encoding 키(%2B 등)를 넣었으면 풀어서 Decoding 키로 쓴다(두 번 인코딩되지 않게)
    return urllib.parse.unquote(k) if "%" in k else k


KEY = api_key()


def call(path, **params):
    q = urllib.parse.urlencode({"serviceKey": KEY, "format": "json", **params})
    for attempt in range(3):
        try:
            req = urllib.request.Request(f"{BASE}/{path}?{q}", headers={"User-Agent": "sotdam-import"})
            raw = urllib.request.urlopen(req, timeout=40).read().decode("utf-8", "replace")
            time.sleep(0.3)
            try:
                return json.loads(raw)
            except ValueError:
                # 키 오류 등은 XML로 온다: 키가 섞이지 않게 앞부분만
                raise RuntimeError(f"{path}: JSON 아님 · {raw[:160].replace(KEY, '***')}")
        except RuntimeError:
            raise
        except Exception as e:  # noqa
            err = str(e).replace(KEY, "***")
            time.sleep(2 + attempt * 2)
    raise RuntimeError(f"{path}: {err}")


def items(res):
    body = (res.get("response") or res).get("body") or {}
    it = (body.get("items") or {}).get("item") or []
    return it if isinstance(it, list) else [it]


def body(res):
    return (res.get("response") or res).get("body") or {}


def strip_img(d):
    if isinstance(d, dict):
        return {k: strip_img(v) for k, v in d.items() if not k.lower().endswith("imgurl")}
    if isinstance(d, list):
        return [strip_img(x) for x in d]
    return d


def main() -> None:
    recipes, foods = {}, {}
    for m in range(1, 13):
        mm = str(m)  # 앞에 0을 붙이면(01) 0건이 온다
        for it in items(call("recipeList", srchMonth=mm, srchFdmtNm="")):
            recipes.setdefault(str(it.get("recipeSn")), {"months": set(), "name": it.get("recipeNm")})["months"].add(m)
        for it in items(call("foodList", srchMonth=mm, srchFdmtNm="")):
            foods.setdefault(str(it.get("fdmtSn")), {"months": set(), "name": it.get("fdmtNm")})["months"].add(m)
        print("month", mm, "recipes", len(recipes), "foods", len(foods), flush=True)

    out_r, out_f = [], []
    for sn, r in recipes.items():
        d = strip_img(body(call("recipeCont", srchRecipeSn=sn)))
        out_r.append({"recipeSn": sn, "name": r["name"], "months": sorted(r["months"]), "detail": d})
    for sn, f in foods.items():
        d = strip_img(body(call("foodCont", srchFdmtSn=sn)))
        out_f.append({"fdmtSn": sn, "name": f["name"], "months": sorted(f["months"]), "detail": d})
    json.dump({"recipes": out_r, "foods": out_f}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("done recipes", len(out_r), "foods", len(out_f), "->", OUT)


if __name__ == "__main__":
    main()
