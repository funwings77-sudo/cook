"""위키책 레시피 넓게 읽기 — wikibooks_originals.recipes_of 가 놓친 글만 다시 읽는다.

좁은 규칙이 놓치던 것: 전각 괄호 제목(材料（4人分）), 조금 다른 칸 이름, 반죽 · 소를 나눠 적은 글, 제목 없이 목록 뒤에 바로 순서가 오는 글,
분량을 안 적은 옛 레시피, 짧은 한자 글. 적힌 줄만 옮기고 없는 재료 · 분량은 만들지 않는다. 재료 목록이 따로 없는 글(줄글뿐)은 넣지 않는다.
"""
from __future__ import annotations

import re
import unicodedata
import urllib.parse as U

ING = (r"ingr[ée]di[eë]?n\w*|ingedien\w*|ingrediënten|benodigdheden|wat heb je nodig|zutaten\w*|(?:valinnaiset )?ainekset|raaka-aineet|tarvikkeet"
       r"|suroviny|du skal bruge|(?:gerekli )?malzeme\w*|gerekli ihtiyaç\w*|bahan\w*|bumbu\w*|pelengkap|nguyên (?:vật )?liệu|thành phần|gia vị|phần (?:nhân|vỏ|đế|kem)\w*"
       r"|[сc]остав|ингр[еи]диенты|(?:основные|дополнительные) ингредиенты|компоненты|(?:список )?продукт\w*|склад(?:ники)?|інгредієнти|ה?מצרכים|ה?חומרים|ה?מרכיבים|ה?רכיבים"
       r"|مواد(?! غذایی)|para nuestra receta necesitaremos|necesitaremos|材料|主要材料|所需食材|原料|用料|食材|主料|辅料|輔料|配料|調味料|调料|醃料|使用材料|所需材料|備料")
STP = (r"pr[eé]?paa?ra[tc]i?\w*|préparer|recette|recepta|ricetta|cuisson|réalisation|exécution|fabrication|montage|(?:die )?zubereitung\w*|herstellung|preparazione|procedimento|cottura|confezionamento"
       r"|bereidingswijze|bereiding\w*|bereiden|werkwijze|procedimiento|preparaci[oó]n?|elaboraci[oó]n?|procediment|modo de \w+|como fazer|preparo|prepara[çc]ão|montagem|confecção"
       r"|tillagning|tillredning|gör så här|bakinstruktioner|作り方|手順|調理手順|基本的な手順|基本の?作り方|hazırlan\w+|yapılış\w*|yapım\w*|приготовление|приготування|(?:спос[оі]б\w*|процесс|рецепт) приготов\w+|спосіб приготування|инструкции|как (?:готовить|приготовить)|рецепт|công thức"
       r"|fr[ae]mg[ao]ngsmåt?d?e|tilberedning|bagning|cách (?:làm|chế biến|thực hiện|nấu)|thực hiện|chế biến|sơ chế|ohje|valmistus\w*|valmistaminen|طرز ?(?:تهیه|پخت)|روش (?:تهیه|پخت)|دستور (?:تهیه|پخت)|چگونگی (?:تهیه|پخت)|آماده‌سازی|mod de prepar\w+"
       r"|(?:cara|langkah(?:-langkah)?) ?(?:(?:mem|pem|me|pe)\w+)?|pembuatan|penyelesaian|אופן ה?הכנה|ה?הכנה|הוראות(?: הכנה)?|postup\w*|příprava"
       r"|做法|作法|制作\w*|製作\w*|制法|製法|步驟|步骤|烹飪\w*|烹饪\w*|前期處理")
# 여기서부터는 레시피가 아닌 칸
END = re.compile(r"(?i)^(?:note|notes|tips?|tipp|tipps.*|consigli|consejos|consells|dicas?|varian\w+|variati\w+|variaz\w+|variations?|voir aussi|see|se også|zie ook|siehe auch|vedi|véase.*|vegeu.*|refer\w*|refren\w*|rujukan|bibliogra\w*|"
                 r"histoire|historia|geschichte|storia|sources?|liens?.*|enlaces.*|enllaços.*|collegamenti.*|weblinks?|externí.*|eksterne.*|externe.*|pranala.*|liên kết.*|tham khảo|ссылки|см\. ?также|примечани\w+|примітки|див\. також|посилання|источники|"
                 r"foto-?galerij|galer\w*|altri progetti|bewaren|keterangan|catatan.*|estris.*|electrodom.*|ustensiles?|mat[ée]riels?|keukengereedschap|utensil\w*|équipement|оборудование|посуда|調理器具|器材|工具|使用工具|ポイント|保存.*|まとめ|特徴|歴史|栄養.*|"
                 r"アレンジ|バリエーション|その他|関連項目|参考.*|參考.*|外部.*|注意事项|小技巧|منابع|منبع|جستار.*|پیوند.*|نکات.*|نکته.*|پانویس|קישורים.*|הערות.*|dış bağ.*|kaynak\w*|notlar?|bronnen.*|waarschuwing\w*|advertencia\w*|aiheesta.*|katso.*|servering|serveren|présentation|"
                 r"chú thích|trình bày|mẹo.*|giá trị.*|các hiệu ứng.*|sugest\w+|observaç\w+|comentarios|curiositats|trivia|anecdote|warnung\w*|serviervorschlag|beilagen)\b")
ART = r"(?:(?:les|los|las|i|gli|le|la|il|de|die|der|das|het|els|para|per|for|til|für|voor|pour)\s+)?(?:\d+[.)]\s*)?"
ING_H = re.compile(rf"^{ART}(?:{ING})(?![^\W\d_]{{4}})", re.I)
STP_H = re.compile(rf"^{ART}(?:{STP})(?![^\W\d_]{{4}})", re.I)
PLAIN = re.compile(r"^[^(（]*?$")
FIELD = re.compile(r"^(ingredient\w*|ingredienti|procedimiento|preparazione|preparaci[oó]n|suroviny|postup|bahan|cara)\s*=\s*(.*)$", re.I)
TIME = re.compile(r"(?i)^(?:temps|tempo|tid|tijd|tiempo|zeit\w*|kochzeit|backzeit|waktu|thời gian|время|час)\b[^.]{0,40}\d[^.]{0,20}$")
SCRAP = re.compile(r"(?i)>>>|<<<|^\W*$|^imagen:|^(?:schritt|step|paso|bước|שלב)\W*.{0,2}$|^\d+ ?%$|^author")
CJK = ("ja", "zh")


TOOLS = re.compile(r"(?i)^(?:benodigdheden|voorwerpen|materialen|tarvikkeet)\b")
TAG = re.compile(r"\{\{\s*(?:i|ing|ingrédient|ingrediënt|kb)\s*\|([^{}]*)\}\}", re.I)  # 글 안의 재료 표식


def tag(m: re.Match) -> str:
    v = [x.strip() for x in m[1].split("|")]
    v = [x for x in v if x and "=" not in x]
    return "\x02" + re.split(r"[/#]", v[-1])[-1] + "\x03" if v else ""


def links_first(raw: str) -> str:
    """틀을 풀기 전에 글 안의 링크를 먼저 낱말로 — 틀 인자를 나누는 | 와 섞여 글이 잘리지 않게"""
    raw = re.sub(r"(?is)\{\{\s*(?:navega[çc][ãa]o|avanzamento|desarrollo|libro di cucina|série cuisine)(?:[^{}]|\[\[[^\]]*\]\])*\}\}", "", raw)
    raw = re.sub(r"(?m)^(\s*\|\s*\w[\w ]*=\s*)\[\[[^\[\]|:]{2,14}:[^\[\]]*\]\]", r"\1", raw)  # 틀 칸에 든 사진: | 에서 잘려 뒤의 글까지 삼킨다
    raw = re.sub(r"\{\{(ing|i|kb)\|([^{}|\n]*)\}(?!\})", r"{{\1|\2}}", raw, flags=re.I)  # 닫는 괄호가 하나 빠진 표식
    raw = TAG.sub(tag, raw)
    raw = re.sub(r"(?m)^([\s*#:]*)(\[\[[^\]\n]*\]\])[\s.]*$", "\\1\x01\\2", raw)  # 링크 하나뿐인 줄: 순서 칸에서는 '관련 글' 이다
    raw = re.sub(r"\[\[\s*(?!:?\s*[^\]|\[]{2,16}:)([^\]|\[]*)\|([^\]|\[]*)\]\]", r"\2", raw)
    raw = re.sub(r"\[\[\s*:?(?:w|m|s|wikt|wiktionary|wikipedia|commons)\s*:[^\]|\[]*\|([^\]|\[]*)\]\]", r"\1", raw, flags=re.I)
    return re.sub(r"\[\[\s*(?!:?\s*[^\]|\[]{2,16}:)(?:[^\]|\[]*/)?([^\]|\[/]+)/?\]\]", r"\1", raw)


def rows(text: str) -> str:
    """재료 표를 목록 줄로 — 칸이 둘뿐이거나, 머리 줄에 '재료 이름 · 분량' 칸이 적힌 표만. 나머지는 무엇이 분량인지 알 수 없어 그대로 둔다(탈락)"""
    def fa(t):
        out, at = [], None
        for r in re.split(r"(?m)^\s*\|-.*$", t):
            r = re.sub(r"(?m)^\s*(?:\{\||\|\}).*$", "", r.replace("'" * 3, ""))
            r = re.sub(r'\|?[" ]*(?:style|align|width)\s*=\s*"[^"|]*"[" ]*\|', "|", r)
            cells = [c.strip(" |\n") for c in re.split(r"\|\||(?m:^\s*\|)", r)][1:]
            if at is None:
                n, q = [i for i, c in enumerate(cells) if "نام" in c or c.startswith(("مواد", "材料"))], [i for i, c in enumerate(cells) if "مقدار" in c or c == "量"]
                if n and q:
                    at = n[0], q[0]
            elif len(cells) > at[0] and cells[at[0]]:
                amt = cells[at[1]] if len(cells) > at[1] else ""
                out.append(f"* {cells[at[0]]}" + (f": {amt}" if amt else ""))
        return "\n" + "\n".join(out) + "\n" if len(out) >= 2 else None

    def one(m):
        if ("مقدار" in m[0] or "材料" in m[0]) and fa(m[0]):
            return fa(m[0])
        out = []
        for r in re.split(r"(?m)^\s*\|-.*$", m[0])[0:]:
            r = re.sub(r"(?m)^\s*(?:\{\||\|\}|\|\+|!).*$", "", r)
            cells = [re.sub(r"^\s*(?:style|align|width|valign|rowspan|colspan)\s*=[^|]*\|", "", c).strip(" |\n—–-…") for c in re.split(r"\|\||(?m:^\s*\|)", r)]
            cells = [c for c in cells if c]
            if len(cells) == 2 and max(map(len, cells)) < 80:
                out.append(f"* {cells[0]} — {cells[1]}")
            elif cells:
                return m[0]
        return "\n" + "\n".join(out) + "\n"
    return re.sub(r"(?ms)^\s*\{\|.*?(?:^\s*\|\}|(?=^=)|\Z)", one, text)


def tidy(text: str) -> str:
    """정리하고 남은 링크 조각 — 보이는 낱말만 남긴다"""
    text = re.sub(r"\[\[\s*(?:\.\./)*(?:[^\[\]|\n/]*/)*([^\[\]|\n/]+?)\s*(?:\]\]|(?=\n|$))", r"\1", text)
    return re.sub(r"(?m)^[\s*#]*[\U0001F300-\U0001FAFF\u2600-\u27BF]+\s*(?=[^\n]{2,40}:?\s*$)", "", re.sub(r"\[\[(?=[^\[\]|/:\n]+)", "", text).replace("]]", ""))


def lab(a: str) -> str:
    return a.strip(" =:：;'*#_.\t-–")


def item(a: str) -> str:
    return re.sub(r"^[\s*#:;•·\-–—]+|^\d{1,2}[.)]\s*(?=\D)", "", a).strip(" \t|").strip()


def listed(run: list[str], most: int = 55) -> bool:
    """제목 없는 목록이 재료 목록인가 — 짧은 줄, 마침표로 끝나는 문장이 아님"""
    return len(run) >= 3 and sum(map(len, run)) / len(run) < most and sum(x.endswith((".", ";", ",", "。")) and (len(x.split()) > 7 or len(x) > 60) for x in run) * 3 < len(run)


def parse(lang: str, text: str, amount: re.Pattern) -> list[dict]:
    short = lang in CJK
    recs, cur, st, level, top, sub = [], None, None, 0, "", ""
    skip = False
    run: list[str] = []  # 아직 어느 칸인지 모르는 목록(제목 없는 재료 목록)

    def new(h):
        r = {"i": [], "s": [], "h": h, "lv": 9, "head": False}
        recs.append(r)
        return r

    for a in text.split("\n"):
        b = a.strip()
        if not b:
            continue
        m = FIELD.match(b)
        if m:
            st = "s" if re.match("proc|prepar|post|cara", m[1], re.I) else "i"
            if st == "i" and (cur is None or cur["s"]):
                cur = new(top)
            if cur is None:
                st = None
            elif st == "s":
                cur["head"] = True
            b = m[2].strip().lstrip(";").strip()
            if not b:
                continue
        elif re.match(r"^\w[\w ]{0,24}\s*=\s*\S*", b) and not b.startswith("="):
            continue
        if re.match(r"(?i)^(?:category|file|image|fichier|fitxer|kép|bild|berkas|hình|archivo|ficheiro)\s*[:=]", b):
            continue
        k = lab(b.replace("\x02", "").replace("\x03", ""))
        eq = re.match(r"^(=+).*?=+$", b)
        bullet = bool(re.match(r"^[*#•·\-–]|^:+[*#]|^\d{1,2}[.)]", b))
        head = bool(eq) or len(k) < 70 and not (b[0] in "*#" and not b.rstrip().endswith((":", "："))) and (b.startswith(";") or b.rstrip().endswith((":", "：")) or len(k) < 45 and bool(ING_H.match(k) or STP_H.match(k) or END.match(k)) and not re.search(r"[.。,،]\s*\S", b) and len(k.split()) <= 6)
        if head and k and k.startswith("دما و زمان"):
            skip = True  # 온도 · 시간표는 재료가 아니다 — 다음 글까지 건너뛴다
            continue
        if head and k:
            skip = False
            lv = len(eq[1]) if eq else 8
            if STP_H.match(k) and not ING_H.match(k):
                if cur and not cur["head"] and len(cur["s"]) == 1 and len(cur["s"][0]) < 300 and not re.search("образ|obraz", k):
                    cur["s"] = []  # 재료 아래 덧붙인 말이었다 — 순서 칸이 따로 있다
                if cur is None and not listed(run):
                    run = []
                    if "\x02" in text:
                        cur = new(sub or top)  # 재료 목록이 없는 글 — 순서에 붙은 재료 표식을 쓴다
                if cur is None and len(run) >= 3:
                    cur = new(top)
                    cur["i"] = run
                run = []
                st, level = ("s" if cur else None), lv
                if cur:
                    cur["head"] = True
                continue
            if TOOLS.match(k) and cur and cur["i"] and not cur["head"]:
                st, level, cur["s"] = None, lv, []
                continue
            if ING_H.match(k):
                part = bool(re.sub(rf"^{ART}(?:{ING})\W*(?:\(.*\)|（.*）|\d.*)?", "", k, flags=re.I).strip()) or k.lower() in ("bumbu", "bumbu-bumbu", "pelengkap", "調味料", "调料")
                if cur is None or cur["s"] and not part:
                    cur = new(sub or top)
                    cur["lv"] = lv
                st, level, run, sub = "i", lv, [], ""
                continue
            if END.match(k):
                st, run = None, []
                continue
            if not eq and not TIME.match(k + " 1") and not re.match("(?i)temps|tempo|tiempo|tijd|zeit", k):
                sub = k.replace("\x01", "")
            if not eq or lv > level and st:
                if st is None:
                    run = []
                continue  # '반죽:' · '소:' 같은 작은 묶음 제목 — 칸은 그대로
            top, st, run, sub = k, None, [], ""
            if cur and cur["s"] and lv <= cur["lv"]:
                cur = None
            continue
        link = "\x01" in b
        t = item(b.replace("\x01", ""))
        if len(t) < (1 if short else 2):
            continue
        if skip:
            if bullet and not b[0].isdigit():
                continue
            skip = False
        if st is None:
            if cur is None:
                if bullet and len(t) < 120:
                    run.append(t)
                elif listed(run, 75) and len(t) > (25 if short else 60) and sum(1 for x in run if amount.search(x)) * 2 >= len(run):
                    cur = new(top)
                    cur["i"], run, st = run, [], "s"
                    cur["s"].append(t)
                elif not bullet:
                    run = []
            continue
        if st == "i":
            # 재료 뒤에 제목 없이 바로 순서가 오는 글
            if len(cur["i"]) >= 2 and (not bullet and len(t) > (40 if short else 75) and re.search(r"[.。!؛]", t) or b[0] == "#" and cur.get("mark") == "*" and len(t) > (12 if short else 30)):
                st = "s"
                cur["s"].append(t)
                continue
            if len(t) > 220:
                cur["bad"] = True
                continue
            cur["mark"] = cur.get("mark") or b[0]
            cur["i"].append(t.rstrip(" ;；-–").strip())
        elif not (link or TIME.match(t) or SCRAP.search(t)):
            cur["s"].append(t)
    for r in recs:
        if len(r["i"]) == 1 and len(re.findall(r",\s", r["i"][0])) >= 2:
            r["i"] = [x.strip(" .") for x in re.split(r",\s+(?![^(]*\))", r["i"][0]) if x.strip(" .")]  # 한 줄에 쉼표로 적은 재료
        if not r["i"] and len(r["s"]) > 3 and re.match(r"(?i)^(?:pour|für|per|para|voor)\s+\d+\s+\w+\W*$", r["s"][0]):
            r["s"] = r["s"][1:]
        if not r["i"]:  # 순서 칸 앞머리에 재료를 적은 글
            n = 0
            while n < len(r["s"]) and len(r["s"][n]) < 100 and re.match(r"^\W*(?:\d|[½¼¾])", r["s"][n]):
                n += 1
            while n >= 3 and n < len(r["s"]) - 1 and len(r["s"][n]) < 45 and not r["s"][n].endswith("."):
                n += 1  # 소금처럼 수를 안 적은 재료
            if n >= 3 and len(r["s"]) > n:
                r["i"], r["s"] = r["s"][:n], r["s"][n:]
        if not r["i"] and r["s"] and sum(bool(re.match(r"^\W*\d", x)) for x in r["s"]) * 3 < len(r["s"]):
            seen = {}
            for x in re.findall("\x02([^\x03]+)\x03", "\n".join(r["s"])):
                seen.setdefault(x.lower(), x)
            r["i"], r["tags"] = list(seen.values()), True
        for f in ("i", "s"):
            r[f] = [x.replace("\x02", "").replace("\x03", "") for x in r[f]]
    return recs


def ok(lang: str, r: dict, amount: re.Pattern) -> bool:
    short = lang in CJK
    n, size = len(r["i"]), sum(map(len, r["s"]))
    if r.get("tags") and n < 4:
        return False
    if r.get("bad") or not 2 <= n <= 60 or not (8 if short else 15) <= size <= 12000:
        return False
    if any(re.search(r"\{\{|\}\}|\[\[|\]\]|</?[a-zA-Z]|\||\.\./|https?://|style=|__\w+__", z) for z in r["i"] + r["s"]):
        return False
    avg = sum(map(len, r["i"])) / n
    if avg > (45 if short else 80) or not r["head"] and size < (30 if short else 90):
        return False
    # 분량을 안 적은 글은 재료 줄이 낱말일 때만(설명 글을 재료로 읽지 않게)
    if sum(1 for a in r["i"] if amount.search(a)) * 2 >= n:
        return True
    return r["head"] and (avg <= 60 or short) and sum(1 for a in r["i"] if len(a) > (45 if short else 90)) * 3 < n


BRAND = re.compile(r"aperol|bacardi|campari|baileys|disaronno|jager|jäger|martini|red bull|sprite|coca|kinnie|havana|malibu|cointreau|cynar|lemonsoda|nutella|beastie", re.I)


def cocktails(full_title: str, page: str, rev: str, raw: str, W) -> list[dict]:
    """한 글에 {{Cocktail}} 틀로 모아 둔 칵테일을 하나씩. 상표가 이름인 것과 만드는 말이 없는 것은 넣지 않는다"""
    out = []
    for h, body in re.findall(r"(?ms)^===\s*(.+?)\s*===\s*\n(.*?)(?=^==|\Z)", raw):
        h = W.clean(links_first(h))[0].replace("\x01", "").strip()
        f = {k.lower(): v for k, v in re.findall(r"(?ms)^\s*\|\s*(ingredienti|mix|bicchiere|note|quando)\s*=[ \t]*(.*?)(?=^\s*\|\s*\w+\s*=|^\s*\}\}|\Z)", body)}
        text = {k: [item(a) for a in re.sub("[\x01-\x03]", "", W.clean(links_first(v.strip()))[0]).split("\n") if item(a) and not re.match(r"(?i)category|cocktail internazionale|.*\bAIBES\b", item(a))] for k, v in f.items()}
        ings, notes = text.get("ingredienti", []), [a for a in text.get("note", []) if len(a) > 3]
        if BRAND.search(h) or not 2 <= len(ings) <= 15 or sum(map(len, notes)) < 15 or not 2 <= len(h) <= 50:
            continue
        how = ". ".join(f"{n}: {text[k][0].strip(' .')}" for k, n in (("mix", "Mix"), ("bicchiere", "Bicchiere")) if text.get(k))
        out.append({"id": f"itwb-{page}-" + re.sub(r"[^a-z0-9]+", "", unicodedata.normalize("NFD", h.lower())), "l": "it", "t": h, "u": "https://it.wikibooks.org/wiki/" + U.quote(full_title.replace(" ", "_"), safe="/:_"), "rev": rev,
                    "n": None, "m": None, "i": ings, "s": ([how + "."] if how else []) + W.split_steps(notes), "cat": ["Cocktail"], "wide": 1})
    return out


def recipes(lang: str, full_title: str, page: str, rev: str, text: str, W) -> list[dict]:
    text = text.replace("* \x01", "*\x01")
    text = tidy(rows(re.sub(r"__\w+__|^.*>>>\]\].*$", "", text, flags=re.M)))
    text = re.sub(r"^\s*\{.*$|^\s*\|[-}].*$|^\s*!.*$", "", text, flags=re.M)
    text = re.sub(r"^\s*\|?\s*(?:valign|style|width|align)[^|\n]*\|?", "", text, flags=re.M)
    title = re.split(r"[/:]", full_title)[-1].replace("_", " ").strip()
    good = [r for r in parse(lang, text, W.AM) if ok(lang, r, W.AM)]
    cats = re.findall(r"(?im)^(?:category|kategori|rubrik|カテゴリ|thể loại)\s*[:=]\s*(.+)$", text)
    sv, mn = W.SERVES.search(text), W.MINUTES.search(text)
    out = []
    for r in good:
        h = re.sub(r"^\d+[.)]?\s*|\s*[-–—]\s*\d+$", "", r["h"]).strip()
        named = 2 <= len(h) <= 60 and not END.match(h) and h.lower() != title.lower() and not W.GENERIC_HEAD.search(h)
        if lang == "ja" and re.search("食材|ハーブ|加工食品|香辛料|調味料|油脂|調理法|栄養", " ".join(cats)) and not named:
            continue
        same = named and title.lower() in h.lower()
        name = h if same and len(good) > 1 else title + (f" — {h}" if named and len(good) > 1 else f" ({len(out) + 1})" if out else "")
        if any(x["t"] == name for x in out):
            name += f" ({len(out) + 1})"
        out.append({"id": f"{lang}wb-{page}" + (f"-{len(out) + 1}" if out else ""), "l": lang, "t": name,
                    "u": f"https://{lang}.wikibooks.org/wiki/" + U.quote(full_title.replace(" ", "_"), safe="/:_"), "rev": rev,
                    "n": int(next(g for g in sv.groups() if g)) if sv else None, "m": int(mn[1]) if mn else None, "i": r["i"], "s": W.split_steps(r["s"]), "cat": cats[:8], "wide": 1})
    return out
