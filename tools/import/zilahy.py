"""질러히 아그네시(1848~1908) 「Valódi magyar szakácskönyv」(1892, 저작권 만료) — 헝가리어 위키책에 옮겨 적힌 글 → 레시피

책에는 재료 목록이 없다. 재료 칸에는 본문에 실제로 나온 재료 이름만 적고(FOOD), 분량은 만드는 법의 원문에 그대로 둔다 — 짐작해서 옮기지 않는다.
"""
import bz2
import re
import urllib.parse as U
from xml.etree import ElementTree as E

AUTHOR = "Zilahy Ágnes"
# 레시피가 아닌 장: 살림 조언 · 철마다의 상차림. 저장 음식 장은 아래 KEEP 만(식초 · 설탕 절임)
SKIP = {"Tanácsok", "Ünnepi"}
KEEP = {"Télire": {"Birsalma sajt", "Birs-alma sajt", "Piros káposzta", "Ecetes ugorka", "Ecetes uborka", "Uborkasaláta"}}
OUT = {  # 읽어 보고 뺀 것
    "Köretek/Többféle gomba": "WILD_MUSHROOM", "Előételek/Keserűgomba": "WILD_MUSHROOM", "Főzelékek/Kucsmagomba": "WILD_MUSHROOM",
    "Előételek/Földi csiga": "WILD_ANIMAL", "Halak/Rántott békacomb": "WILD_ANIMAL", "Vadhúsok/Fenyő-madár": "WILD_ANIMAL", "Vadhúsok/A verebek": "WILD_ANIMAL", "Vadhúsok/Szalonka": "WILD_ANIMAL",
    "Disznótor/Kolbász": "UNSAFE", "Disznótor/Debreczeni": "UNSAFE", "Disznótor/Alta": "UNSAFE",  # 생고기를 말리는 소시지 · 위에서 얻는 응고제
    "Italok/Édes ürmös": "UNSAFE", "Italok/Dió pálinka": "HEALTH_CLAIM", "Italok/Köményes pálinka": "HEALTH_CLAIM",  # 쓴쑥 · 술에 약효를 말함
    "Levesek/A gyúrt tészták": "DUPLICATE", "Tészták/Tehén túrós-tészta": "DUPLICATE", "Tészták/Gyúrt tészták": "NOT_A_RECIPE", "Befőttek/Sárga-dinnyehéja": "NOT_A_RECIPE",
    "Disznótor/Disznótor": "NOT_A_RECIPE", "Disznótor/Disznó ölés": "NOT_A_RECIPE", "Disznótor/Zsír": "NOT_A_RECIPE", "Disznótor/Zsír olvasztás": "NOT_A_RECIPE",
    "Befőttek/Elromlott befőttek": "UNSAFE", "Befőttek/Többféle befőtt": "NOT_A_RECIPE", "Befőttek/Paradicsom": "UNSAFE", "Befőttek/Sárga dinnye": "UNSAFE", "Befőttek/Görög dinnye": "UNSAFE",
}
DANGER = re.compile(r"szalicil|salétrom|timsó|kámfor|keserű ?mandul|gálic|bór(?:sav|ax)|\bréz ?(?:üst|edény|pénz|krajcár)", re.I)
# 본문에 나온 낱말 → 재료 이름. 긴 이름을 먼저 본다(걸린 자리는 지워, 'zöldpetrezselyem' 이 두 번 걸리지 않게)
FOOD = [(re.compile(r"(?<![a-záéíóöőúüű])(?:" + w + ")", re.I), n) for n, w in (
    ("tojássárgája", r"tojás ?sárgáj|tojások sárgáj|tojásnak (?:a )?sárgáj"), ("tojásfehérje", r"tojás ?fehér|tojások fehér|tojásnak (?:a )?fehér"),
    ("vöröshagyma", r"vereshagym|vöröshagym|veres hagym|vörös hagym"), ("fokhagyma", "fokhagym"), ("metélőhagyma", "metélő ?-?hagym"), ("hagyma", "hagymá|hagyma"),
    ("zöldpetrezselyem", r"zöld ?petrezsel|petrezselyem ?-?(?:zöld|level)"), ("petrezselyemgyökér", r"petrezselyem ?-?gyök"), ("petrezselyem", "petrezsel"),
    ("sárgarépa", r"sárga ?-?rép"), ("cékla", "cékl"), ("répa", "rép[aá]"), ("zellerlevél", "zeller ?-?level"), ("zeller", "zeller"), ("karalábé", "karaláb"),
    ("savanyú káposzta", r"savanyú ?-?káposzt|savanyított káposzt"), ("kelkáposzta", "kel ?-?káposzt"), ("káposzta", "káposzt"), ("karfiol", "karfiol"), ("spárgatök", "spárga ?-?tök"), ("spárga", "spárg[aá]"), ("tök", r"tök(?:öt|ből|et|nek)?(?![a-zöőúüáé])"),
    ("zöldborsó", "zöld ?-?borsó"), ("borsó", r"(?<!tört )(?<!törött )borsó(?!ny|sz| ?-?cuk)"), ("zöldpaszuly", "zöld ?-?paszuly"), ("fehér paszuly", "fehér paszuly"), ("paszuly", "paszuly"), ("lencse", "lencs[eé]"),
    ("burgonya", "burgony"), ("uborka", "ubork|ugork"), ("paradicsom", "paradicsom"), ("zöldpaprika", "zöld ?-?paprik"), ("paprika", "paprik"), ("sóska", "sósk[aá]"), ("torma", "torm[aá]"), ("komlóhajtás", "komló ?-?hajt"), ("komló", "komló"), ("laboda", "labod"), ("saláta", "fejes ?-?salát"),
    ("szárított lengyelgomba", r"aszalt lengyel ?-?gomb\w*"), ("csiperkegomba", r"csiperk\w*(?: ?-?gomb\w*)?"), ("sampinyon", "sampion|champign"), ("gomba", "gomb[aá](?!c)"),
    ("köménymag", "kömény"), ("szegfűszeg", "szegfű"), ("szerecsendió", "szerecsen ?-?dió"), ("fahéj", r"(?:tört)?fahéj"), ("gyömbér", "gyömbér"), ("sáfrány", "sáfrány"), ("babérlevél", "babér"), ("kakukkfű", "kakukk ?-?f"), ("majoranna", "majorán|majorann"), ("tárkony", "tárkony"), ("kapor", r"kapor(?!ny)|kapr[oá]"), ("kapribogyó", "kaporny|kápri|kapri"), ("csombor", "csombor|borsikaf"), ("turbolya", "turboly"), ("ánizs", "ánizs"), ("vanília", "vaníli"), ("mustár", "mustár"), ("bors", r"(?:tört ?)?bors(?:ot|sal|ozzuk|os|ból|ozva|ozzunk)?(?![a-záéó])"), ("só", r"só(?:t|val|s|zzuk|zzunk|ba|zva|zni)?(?![a-záéíóöőúüű])"),
    ("libazsír", "liba ?-?zsír"), ("libamáj", "liba ?-?máj"), ("libamell", "liba ?-?mell"), ("liba", "libá|liba|lúd|lud[aá]"), ("kacsa", "kacs[aá]"), ("pulyka", "pulyk"), ("kappan", "kappan"), ("tyúk", "tyúk(?!toj)"), ("csirke", "csirk"),
    ("borjúláb", "borjú ?-?láb"), ("borjúmáj", "borjú ?-?máj"), ("borjúnyelv", "borjú ?-?nyelv"), ("borjúhús", "borjú"), ("agyvelő", "agy ?-?velő|velőt|velő(?![a-z])"), ("marhanyelv", "marha ?-?nyelv"), ("rostélyos", "rostélyos"), ("vesepecsenye", "vese ?-?pecseny"), ("marhahús", "marha|felsál"), ("bárányhús", "bárány"), ("malac", "malac"),
    ("disznóvér", "disznó ?-?vér|liternyi vért"), ("disznófej", "disznó ?-?fej|sertés ?-?fej"), ("disznóláb", "disznó ?-?láb|sertés ?-?láb"), ("disznóhús", "disznó|sertés|dagadó|karaj|tarj[aá]"), ("sonka", "sonk"), ("szalonna", "szalonn"), ("kolbász", "kolbász"), ("virsli", "virsli"), ("tepertő", "tepertő"), ("háj", r"háj(?:at|ból|jal|ak)?(?![a-z])"), ("tüdő", "tüdő|tüdej"), ("pacal", "pacal"), ("máj", r"máj(?:at|ból|a|át|as)?(?![a-zúáé])"), ("nyúl", r"nyúl(?:at|ból|hús)?(?![a-zóőáfi])|nyulat"), ("őz", r"őz(?:et|gerinc|comb|hús|ből)?(?![a-zöúüé])"),
    ("rák", r"rák(?:ot|ok|okat|ból|hús|vaj|farok|leves)?(?![a-zó])"), ("szardella", "szardell"), ("hering", "hering"), ("harcsa", "harcs"), ("csuka", "csuk[aá](?!l)"), ("süllő", "süllő"), ("pisztráng", "pisztráng"), ("tőkehal", "tőke ?-?hal"), ("ponty", "ponty"), ("hal", r"hal(?:at|ak|akat|hús)?(?![a-záéúv])"),
    ("lisztláng", "liszt ?-?láng|lángliszt"), ("kukoricaliszt", "kukorica ?-?liszt|málé ?-?liszt|puliszka ?-?liszt"), ("burgonyaliszt", "burgonya ?-?liszt"), ("liszt", "liszt"), ("keményítő", "keményítő"), ("búzadara", r"dar[aá](?:t|ból|val|ja)?(?![a-záéb])|gríz"), ("rizs", "rizs|rizk"), ("gyöngykása", "gyöngy ?-?kás"), ("köleskása", "köles"), ("tarhonya", "tarhony"), ("makaróni", "makarón"), ("zsemlemorzsa", "zsemlye ?-?morzs|zsemle ?-?morzs"), ("zsemle", "zsemly|zsemle|zsemlé"), ("kenyér", "keny[eé]r(?!vet|tész|süt|sül)"), ("kovász", r"kovász(?:t|szal|ból)?(?![a-z])"), ("élesztő", "élesztő"), ("ostya", "osty"), ("korpa", "korp[aá]"),
    ("tejföl", "tejfel|tejföl"), ("tejszín", "tejszín"), ("írós vaj", "írós ?-?vaj"), ("vaj", r"vaj(?:at|jal|ba|ban|ból|as|ra|nak)?(?![a-záéó])"), ("zsír", r"zsír(?:t|ral|ba|ban|ból|ját|ja)?(?![a-záéíó])"), ("juhtúró", "juh ?-?túró"), ("túró", "(?:tehén ?-?)?túró(?!s)|(?:tehén ?-?)túró"), ("parmezán sajt", "parmezán|parmesan"), ("sajt", r"(?<!alma )(?<!alma-)sajt(?:ot|tal)?(?![a-zó]| forma)"), ("tej", r"tej(?:et|jel|be|ben|ből)?(?![a-zöéá])"), ("tojás", r"(?:tyúk)?toj[aá]s(?!ny)"),
    ("faolaj", "faolaj"), ("olaj", "olaj"), ("borecet", "bor ?-?ecet"), ("ecet", "ecet"), ("bor", r"(?:fehér|vörös|veres)? ?bor(?:t|ral|ba|ban|ból)?(?![a-záéíóöőúüű])"), ("rum", r"rum(?:ot|mal)?(?![a-z])"), ("pálinka", "pálink"), ("must", r"must(?:ot|tal|ból|ba)?(?![a-zá])"), ("zselatin", "zselat|gelatin|vizahólyag"), ("borkő", "bork[őö]"), ("szódabikarbóna", "szódabik"),
    ("vaníliás cukor", "vaníliás ?-?cuk"), ("porcukor", "cukor ?-?por|por ?-?cuk"), ("cukor", "cuk[or]"), ("méz", r"méz(?:et|zel|ből|es)?(?![a-záé])"), ("csokoládé", "csokol"), ("kávé", r"kávé(?:t|val|ból)?(?![a-zs]| ?-?pörk)"), ("tea", r"te[aá](?:t|val)?(?![a-z]| tész| mell)"),
    ("mazsola", "mazsol"), ("mandula", "mandul"), ("dió", r"dió(?:t|val|ból|bél|belet|s)?(?![a-záéln])"), ("mogyoró", r"mogyoró(?!ny)"), ("mák", r"mák(?:ot|kal|os)?(?![a-z])"), ("füge", "füg[eé](?!g)"), ("citromhéj", r"citrom ?-?héj|citrom(?:nak)? (?:a |reszelt )?héj"), ("citrom", "citrom"), ("narancs", "narancs"), ("datolya", "datoly"),
    ("birsalma", r"birs(?: ?-?alm\w*)?"), ("alma", "alm[aá]"), ("körte", "kört[eé]"), ("meggy", r"meggy(?!ú|fa|ő)"), ("cseresznye", "cseresz"), ("szilvalekvár", r"szilva ?-?(?:lekvár|íz)"), ("szilva", "szilv"), ("őszibarack", "őszi ?-?barack"), ("barack", "barac"), ("lekvár", "lekvár"), ("gyümölcsíz", r"gyümölcs ?-?íz"), ("eper", r"ep(?:er|ret)"), ("málna", "máln"), ("ribizli", "ribiz"), ("egres", "egres|pöszmét|köszmét"), ("ringló", "ringl"), ("szőlő", r"szőlő(?!-?(?:lev|inda))"), ("aranyalma", "aranyalm"), ("dinnye", r"dinny(?!\w* leír|énél)"), ("gyümölcs", "gyümölcs"),
)]
# 더 자세한 이름이 있으면 뭉뚱그린 이름은 적지 않는다
COVERED = {"gomba": ("csiperkegomba", "szárított lengyelgomba", "sampinyon"), "paszuly": ("fehér paszuly", "zöldpaszuly"), "borsó": ("zöldborsó",), "káposzta": ("savanyú káposzta", "kelkáposzta"), "máj": ("libamáj", "borjúmáj"),
           "hagyma": ("vöröshagyma", "metélőhagyma"), "hal": ("harcsa", "csuka", "süllő", "pisztráng", "tőkehal", "hering"), "ecet": ("borecet",), "lekvár": ("szilvalekvár",), "alma": ("birsalma",), "tök": ("spárgatök",),
           "répa": ("sárgarépa",), "petrezselyem": ("zöldpetrezselyem", "petrezselyemgyökér"), "barack": ("őszibarack",), "vaj": ("írós vaj",), "liba": ("libamell", "libamáj"), "marhahús": ("rostélyos", "vesepecsenye")}
COURSE = {"Levesek": "SOUP", "Levesbetét": "SIDE", "Mártások": "SAUCE", "Saláták": "SALAD", "Köretek": "SIDE", "Italok": "DRINK", "Befőttek": "PRESERVE", "Télire": "PRESERVE"}
SPIRIT = re.compile(r"pálink|rumot|rummal|\bbort\b|borral|spiritusz|cognac|konyak", re.I)


def foods(text: str) -> list[str]:
    """본문에 나온 재료 이름을 나온 차례대로. 견주는 크기('dió nagyságú' · 'tojásnyi')는 재료가 아니다"""
    left = re.sub(r"(?i)\bmint (?:az? |egy )?\S+|\S+(?:nál|nél) (?:le|elő|már)\S*|\S+(?:nyi|nagyságú\w*)(?![a-záéíóöőúüű])|\S+ nagyság\w*|\S+ (?:alakú|formájú|vastag)\w*|(?:kávés|leveses|fa|bádog|evő|tea) ?-?kan[aá]l\w*|vizes ?ruh\w*", " ", text)
    found = {}
    for rx, name in FOOD:
        m = rx.search(left)
        if m:
            found.setdefault(name, m.start())
            left = rx.sub(lambda x: "_" * len(x[0]), left)
    return [n for n in sorted(found, key=found.get) if not any(x in found for x in COVERED.get(n, ()))]


def recipe(title: str, page: str, rev: str, raw: str, W) -> tuple[dict | None, str | None]:
    parts = title.split("/")
    if len(parts) < 3:
        return None, "NOT_A_RECIPE"
    section, name = parts[1], "/".join(parts[2:])
    if section in SKIP or section in KEEP and name not in KEEP[section]:
        return None, "NOT_A_RECIPE" if section in SKIP else "STORAGE"
    if f"{section}/{name}" in OUT:
        return None, OUT[f"{section}/{name}"]
    raw = re.sub(r"<!--.*?-->", "", raw, flags=re.S)
    raw = re.sub(r"\{\{bszín\|([^|{}]*)\|[^{}]*\}\}", r"\1", raw)  # 글자 색 틀
    raw = re.sub(r"\{\{Szk[^{}]*\}\}|\[\[Kategória:[^\]]*?(?:\{\{PAGENAME\}\})?\]\]|__\w+__", "", raw)
    raw = re.sub(r"\|?\s*\}\}", "", re.sub(r"(?i)\{\{idézet\s*\|(?:1=)?\s*:?", "\n\n", raw))
    bold = re.search(r"'''(.+?)'''", raw, re.S)
    text, _ = W.clean(raw)
    head = re.sub(r"\s+", " ", re.sub(r"'''|\[\[(?:[^|\]]*\|)?|\]\]|<[^>]+>", "", bold[1])).strip(" .,:;") if bold else ""
    head = re.sub(r"\s*\(.*?\)\s*$| (?:készítése|elkészítése)$", "", head).strip(" .,:;")
    steps = [re.sub(r"\s+", " ", p).strip(" -|") for p in re.split(r"\n\s*\n", text)]
    steps = [p for p in steps if len(p) > 3 and not p.startswith(("category:", "title="))]
    if steps and head and re.sub(r"\W", "", steps[0]).lower().startswith(re.sub(r"\W", "", bold[1]).lower()):
        rest = re.sub(r"^\W*" + re.escape(re.sub(r"\s+", " ", bold[1]).strip()) + r"[\s.:,;)]*", "", steps[0])
        steps[0] = rest if rest != steps[0] else ""
    steps = [p for p in steps if len(p) > 3]
    while len(steps) > 1 and len(steps[0]) < 60:  # '(에르데이 요리.)' 같은 부제목은 다음 글에 붙인다
        steps[:2] = [steps[0] + " " + steps[1]]
    if re.match(r"Az? [\w\"„]", head):
        head = head.split(" ", 1)[1]
    head = head[:1].upper() + head[1:]
    body = " ".join(steps)
    if DANGER.search(body):
        return None, "UNSAFE"
    ings = foods(body)
    if len(ings) < 2 or len(body) < 90:
        return None, "INCOMPLETE"
    people = re.search(r"(?<!\d)(\d{1,2}) (?:személynek|személyre)", body)
    return {"id": f"huwb-{page}", "l": "hu", "t": head if 2 < len(head) <= 70 else name, "u": "https://hu.wikibooks.org/wiki/" + U.quote(title.replace(" ", "_"), safe="/:_"), "rev": rev,
            "n": int(people[1]) if people else None, "m": None, "i": ings, "ing": [{"name": x, "amount": None, "grams": None, "note": None, "group": None} for x in ings], "s": W.split_steps(steps), "cat": [],
            "zilahy": True, "course": "SAUCE" if name == "Házi mustár" else "SIDE" if name == "Aszpik" else COURSE.get(section), "baked": section == "Tészták" and bool(re.search(r"sütőb|tepsi", body)), "adult": section == "Italok" and bool(SPIRIT.search(body)) or name == "Almabor" or "Rummal" in head}, None


def extract(dump: str, W) -> tuple[list[dict], dict]:
    out, why, page = [], {}, None
    with bz2.open(dump) as f:
        for _, e in E.iterparse(f):
            if not e.tag.endswith("}page"):
                continue
            title = e.findtext("{*}title")
            if title.startswith(AUTHOR + "/"):
                r, reason = recipe(title, e.findtext("{*}id"), e.findtext("{*}revision/{*}id"), e.findtext("{*}revision/{*}text") or "", W)
                if r:
                    out.append(r)
                else:
                    why.setdefault(reason, []).append(title.split("/", 1)[1])
            e.clear()
    return out, why
