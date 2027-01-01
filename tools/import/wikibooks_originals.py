"""세계 위키책(Wikibooks) 요리책 → 번역하지 않은 원문 레시피 파일(2027-01-01 사용자 결정: 번역은 나중에, 지금은 원문 그대로).

  python tools/import/wikibooks_originals.py extract <덤프 폴더> <결과 폴더> it [fr …]   # 언어마다 <결과>/<언어>.json
  python tools/import/wikibooks_originals.py build <결과 폴더> [open-recipe-corpus 폴더]  # → resources/import/public-recipes-originals.jsonl.gz

덤프: https://dumps.wikimedia.org/<언어>wikibooks/latest/<언어>wikibooks-latest-pages-articles.xml.bz2 (본문 CC BY-SA 4.0).
AI · 번역기를 쓰지 않는다. 위키 문법만 걷어내고, 재료 · 순서가 분명하지 않은 글은 버린다. 분량 · 온도 · 시간은 지어내지 않는다.
좁은 규칙(recipes_of)이 놓친 글은 wikibooks_wide.py 로 한 번 더 읽는다. 읽어 보고 뺀 것은 extra/originals_removed.json.
헝가리어는 1892년 책 한 권만(zilahy.py). 뺀 것: 헝가리어 일반 요리책(책에서 옮긴 것으로 보이는 글이 많아 권리 미확인), 책 · 웹 글을 통째로 따온 페이지, 먹는 것이 아닌 것, 증류 · 독성 · 마약류.
"""
import bz2
import collections
import csv
import glob
import gzip
import html
import json
import os
import re
import sys
import urllib.parse as U
from collections import OrderedDict
from xml.etree import ElementTree as E

import prepare_public_recipes as P
import countries
import rights
import wikibooks_wide as wide
import zilahy

# 언어 → (이름공간, 제목 앞부분)
SPACES = {'fr':('0','Livre de cuisine/'),'de':('0','Kochbuch/'),'it':('0','Libro di cucina/'),'nl':('0','Kookboek/'),'es':('0','Artes culinarias/Recetas/'),'pt':('0','Livro de receitas/'),'sv':('0','Kokboken/'),'ja':('0','料理本/'),
'tr':('100','Yemek:'),'uk':('102','Рецепт:'),'no':('102','Kokebok:'),'vi':('106','Nấu ăn:'),'fi':('0','Keittokirja/'),'da':('0','WikiKogebogen/'),'fa':('0','کتاب آشپزی/'),'ro':('104','Carte de bucate:'),'id':('100','Resep:'),'ca':('0','Llibre de cuina/'),'he':('0','ספר מתכונים/'),'cs':('0','Wikikuchařka/'),'zh':('0',('食谱/','食譜/')),'ru':('104','Рецепт:')}


CAT_LINK = re.compile(r"\[\[\s*(?:cat[ée]gorie|kategorie|categor[ií]a|kategori|kategorija|категория|категорія|رده|category|カテゴリ|קטגוריה|luokka|thể loại|分类|分類|categoria)\s*:\s*([^\]|]+)(?:\|[^\]]*)?\]\]", re.I)
LANG_LINK = re.compile(r"\[\[\s*(?:[a-z]{2,3}|zh-[a-z-]+|simple|w|s|commons)\s*:[^\]|]*\]\]")


NUM_TPL = {'unité', 'température', 'nombre', 'nau', 'càc'}  # {{unité|180|°C}} — 숫자를 버리지 않는다


def clean(x):
    x=re.sub(r'<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>|<gallery.*?</gallery>','',x,flags=re.S)
    x=re.sub(r'<br\s*/?>','\n',x)
    for _ in range(4):
        def tp(m):
            p=[a.strip() for a in m[1].split('|')];n=p[0].lower()
            if n in NUM_TPL:return ('/' if n=='càc' else ' ').join(a for a in p[1:] if a and '=' not in a)
            if re.match(r'^\d+/\d+$',n):return n
            if n in ('resumrecepta','infotaula recepta') and len(p)>3:
                t=re.match(r'(\d+)\s*(hor|min)',p[3]);v=re.match(r'\d+',p[2])
                return '\n'+('comensales = '+v[0]+'\n' if v else '')+('time = '+str(int(t[1])*(60 if t[2]=='hor' else 1))+' min\n' if t and not re.search(r'hor\w*\s*(?:i|\d)|[-–]',p[3]) else '')
            kv=[a for a in p[1:] if '=' in a and not a.startswith("'")];v=[a for a in p[1:] if '=' not in a and a]
            if kv and len(kv)>=2:return '\n'+'\n'.join(a for a in kv if a.split('=',1)[1].strip())+'\n'
            return v[-1] if v else (kv[0].split('=',1)[1] if kv else '')
        x=re.sub(r'\{\{([^{}]*)\}\}',tp,x)
    imgs=re.findall(r'\[\[(?:[^\]:|]{2,14}):([^\]|]+\.(?:jpe?g|png|webp))',x,re.I)
    # 분류는 '분류: 이름' 줄로(정렬 글자는 버린다), 다른 언어 글로 가는 링크는 지운다 — 그대로 두면 마지막 단계로 읽힌다
    x=CAT_LINK.sub(lambda m:'\ncategory: '+m[1].strip()+'\n',x);x=LANG_LINK.sub('',x)
    x=re.sub(r'\[\[[^\]:|]{2,14}:[^\]|]+\.(?:jpe?g|png|svg|gif|webp)(?:\|(?:[^\[\]]|\[\[[^\]]*\]\])*)?\]\]','',x,flags=re.I)
    x=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]',r'\1',x);x=re.sub(r'\[https?://\S+ ?([^\]]*)\]',r'\1',x)
    x=re.sub(r"'{2,}",'',x);x=html.unescape(re.sub(r'<[^>]+>','',x))
    return re.sub(r'\n{3,}','\n\n',re.sub(r'[ \t]+',' ',x)).strip(),imgs


ING=r"ingr[ée]dients?|ingredien[ts]\w*|ingredienser|ingrediensar|ingrediënten|benodigdheden|zutaten|ainekset|raaka-aineet|tarvikkeet|ingredience|suroviny|malzeme\w*|gerekli malzemeler|hozzávalók|bahan(?:-bahan)?|bumbu|nguyên liệu|состав|ингредиенты|продукты|склад|інгредієнти|מצרכים|החומרים|חומרים|מרכיבים|مواد(?: لازم| اولیه| مورد نیاز)?|材料|原料|用料|食材|ingredientes e preparo|ingrediente"
STP=r"préparation|préparer|recette|cuisson|zubereitung|preparazione|procedimento|bereidingswijze|bereiding|procedimiento|preparación|elaboración|modo de prepar\w+|preparo|preparação|tillagning|tillredning|gör så här|作り方|手順|調理手順|hazırlan\w+|yapılış\w*|приготовление|приготування|fremgangsmåte|framgangsmåte|fremgangsmåde|tilberedning|cách làm|cách chế biến|ohje|valmistus|valmistaminen|طرز تهیه|روش تهیه|دستور تهیه|mod de preparare|cara (?:membuat|pembuatan|memasak)|preparació|elaboració|הכנה|ההכנה|אופן ה?הכנה|postup|做法|作法|制作方法|製作方法|步驟|步骤|elkészítés\w*"
TAIL=r"(?:\s*(?:\(.*\)|pour .*|per .*|für .*|para .*|voor .*|för .*|for .*|untuk .*|cho .*|на .*|\d.*|برای .*|לחומרים|necesarios|utama|utamanya))?"
AM=re.compile(r"\d|[½¼¾⅓⅔⅛۰-۹]|\b(?:un[eoa]?|een|ein[e]?|en|ett|et|bir|satu|một|один|одна|yarım|half|fél|egy|sal|sel|salz|zout|salt|tuz|garam|muối|соль|сіль|só|sale|sare|suola|pepe|poivre|pepper|pimienta|pimenta)\b|[一二两三四五六七八九十半]|少[々许許]|適量|适量|نمک|به میزان|מלח|יחיד|מעט|חצי|כוס|כף",re.I)
ING_HEAD = re.compile(rf"^(?:{ING}){TAIL}$",re.I);STEP_HEAD = re.compile(rf"^(?:{STP}){TAIL}$",re.I)


FORBID = re.compile(  # 마약류 · 독성 · 가정 증류 · 가성소다(집에서 쓰면 위험) — 어느 말이든 걸리면 뺀다
    r"cannabis|canabis|maconha|marihuana|marijuana|hasch?i[sc]h?\b|haxixe|hasj|\bganja\b|коноп[лё]|канабис|гашиш|марихуан|大麻|\besrar\b|ماری.?جوانا|حشیش|קנאביס|חשיש"
    r"|\bfugu\b|фугу|河豚|フグ|мухомор|muchomor|amanita|aconit|аконит|烏頭|附子|belladonn?a"
    r"|soda c[áa]ustica|soude caustique|sosa c[áa]ustica|soda caustica|natronlauge|ätznatron|каустическ|苛性ソーダ|lutlut|natronlut|סודה קאוסטית"
    r"|moonshine|самогон|hjemmebrent|alambi[cq]|аламбик|перегонн|перегнать|destylac|destillier(?!tes wasser)|destil(?:ar|ação|ación|lation|lazione)|distil+(?:er|ation|azione|ació|are\b)|蒸留酒を作|蒸餾|蒸馏|تقطیر کن", re.I)
HAZARD = re.compile(  # 독버섯(금빛송이) · 쓴아몬드(향료는 괜찮다) · 창포 뿌리 · 쓴쑥 · 삼씨(국내 규정) · 고래
    r"\bzielonk[iaę]\b|\bzielonek\b|tricholoma (?:equestre|flavovirens)|piestrzenic|olszówk|свинушк"
    r"|(?<!aroma d')(?<!extrait d')(?<!extrait d’)amandes? am[èe]res?\b(?!\))|gorzki\w+ migda|migda\w+ gorzki|(?<!essenza di )mandorle amare|amêndoas? amargas?|almendras? amargas?|горьк\w+ миндал|bittere mandeln|bittermandeln\b|bittermandler|bittere amandelen"
    r"|tatarak|kalmuswurzel|корень аира|folhas de losna|siemi\w+ konopn|hanfsamen|graines? de chanvre|鯨|クジラ|くじら", re.I)
# 2026-12-28 에 위험해서 뺀 폴란드어 레시피(open_more.json 의 droppedIds)와 같은 글: 야생 버섯 · 씨와 꽃의 독 · 상온 기름 절임 · 덜 익힘
# 읽어 보고 뺀 것: 집에서 만드는 표백제 · 장난으로 망가뜨린 글 · 개고기(국내 개 식용 금지)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "extra", "originals_removed.json"), encoding="utf-8") as _f:
    REMOVED = json.load(_f)  # 읽어 보니 레시피가 아니거나(설명 글 · 도구) 위험한 것 {id: 까닭}
READ_OUT = {"ptwb-8332": "NOT_FOOD", "viwb-109054": "VANDALISM", "idwb-23390": "UNSAFE"}
UNSAFE_IDS = {"plwb-" + x for x in "1440 2765 7773 7774 14306 15409 15765 16577 16851 17824 18065 18423 18665 18794 19090 19265 21698 21701 31418 31889".split()}
NOT_FOOD = re.compile(
    r"produtos de limpeza|água sanitária|detergent|sabão|sabonete|sab[óo]n\b|jab[óo]n\b|\bsapone|\bsavon|\bseife|\bzeep\b|\bsåpe\b|\btvål|\bsæbe|мыло|мило\b|\bsabun|صابون|סבון|石鹸|石鹼|肥皂|shampoo|xampu|шампун|desinfet|inset[io]c|repelente|amaciante|\bcera (?:para|caseira)"
    r"|perfume|hidratante|creme para (?:as )?m[ãa]os|cola caseira|tinta caseira|massa de modelar|play-?do|modelleer|trolldeig|salzteig|Ikke spiselig|lodtangen|cachorros?\b(?!.?quente)|für hunde|hundekeks|pour chien|собак|limpa[- ]|tira[- ]manchas|plast[ei]lin|knete\b|пластилин", re.I)
QUOTED = re.compile(r"\{\{\s*Начало цитаты|©|\(c\)\s*\d{4}|all rights reserved|todos os direitos|CC-notice|站外导入|站外導入", re.I)  # 책 · 글을 그대로 따온 페이지
OUTSIDE = re.compile(r"(?im)(?:lainnya di|baca juga|selengkapnya)\s*:\s*\S+\.\w{2,}|(?:sumber|quellen?|\bsource|\bfuente|\bfonte|\bbron|källa|\bkilde[r]?\b|источник\w*|джерел\w*|منابع?|מקור\w*|kaynak|nguồn|\bfont)\b[^\n]{0,40}(?:\n[^\n=]{0,160}){0,2}?https?://(?!\w+\.(?:wiki[pm]edia|wikibooks|wikisource|wiktionary)\.org)|(?:^|\n)\W*(?:Source|Quelle|Fonte|Bron|Sumber)\s*:\s*\S")
ALCOHOL_DISH = re.compile(r"alco[oh]+l|álcool|алкогол|алкоголь|cocktail|c[óo]c?tel\b|coquetel|коктейл|koktail|kokteyl|drinkar|likör|liqueur|liquore|licor\b|likier|nalewk|настойк|наливк|ликёр|ликер|глинтвейн|пунш|\bpunch\b|ponche|\bbowle\b|glühwein|glögg|gløgg|sangr[ií]a|caipir|batida\b|quentão|mojito|margarita|カクテル|サングリア|鸡尾酒|湯割|wódk|krupnik\b.*miód|ponczu?\b|vin brulé|vin chaud|eierlik|рецепты алкоголь", re.I)
ALCOHOL_IN = re.compile(r"cointreau|\bmartini\b|campari|vermout?h|limoncello|焼酎|日本酒|vodka|водк|wódk|cachaça|\brh?um\b|\brum\b|\bron\b|\bром\b|ромa?\b|tequila|\bgin\b|whisk|cognac|conhaque|coñac|коньяк|koniak|brandy|бренди|grappa|\bvin(?:ho|o|s)?\b|\bvi (?:blanc|negre|ranci)|\bwein|\brotwein|weißwein|\bwijn|\bvin\b|вин[оа]\b|\bwin[oa]\b|şarap|شراب|יין|ワイン|葡萄酒|\bbier|\bbeer|cervej|cerveza|\bbirra|пиво|piw[oa]\b|\böl\b|\bøl\b|ビール|champagne|champanh|prosecco|шампанск|szampan|lik[öo]r|liqueur|licor|liquore|ликёр|ликер|likier|araku?\b|spirytus|marsala|porto\b|portvin|sherry|jerez|amaretto|kirsch|aguardente|aguardiente|rượu|arak", re.I)
HEAT = re.compile(r"forn|oven|ofen|\bfour|fuoco|fuego|fogo|\bfoc\b|\bfeu\b|koch|cuoc|\bcoc|coz|cuec|cuis|cuit|ferv|herv|hierv|boll|bouill|bull|mijot|brat|schmor|köchel|вар[иь]|туш|жар|запек|кип|выпек|\bbak|\bkok|stek|steg|ugn|\bovn|piş|fırın|kayna|rebus|masak|goreng|panggang|kukus|煮|焼|炒|揚|茹|炖|蒸|پخ|بپز|سرخ|جوش|حرارت|אפ|מבשל|רתיח|טיגון|לבשל|תנור|nấu|chiên|luộc|kho|xào|hấp|gril|frit|fry|dor[ae]|refog|soffrig|rosol|°|град|смаж|gotuj|smaż|piec|pieką|ognia|ogni|dus[ić]|rumie|fierb|cupto|prăj|dreg|paista|keit|uuni", re.I)

COURSE = [(c, re.compile(w, re.I)) for c, w in (
    ("SOUP", r"\bsop[ae]s?\b|\bsoep|soup|suppe|\bsuppa|zupp[ae]|minestr|\bsoppa|\bsuppe|keitto|суп|борщ|\bщи\b|уха\b|солянк|юшка|çorba|\bsoto\b|\bsop\b|\bsup\b|canh\b|スープ|汁\b|湯$|汤|\bآش\b|سوپ|מרק|ciorb|supă|supe\b|zupa|zupy|barszcz|rosół|krupnik|żur|chłodnik|caldo verde|gazpacho|potage|velouté|eintopf")
    , ("SALAD", r"salad|salat|saláta|салат|sałat|سالاد|סלט|サラダ|沙拉|nộm|gỏi|amanida|ensalada|insalat")
    , ("SAUCE", r"\bsau[csz]|saus|\bsoße|\bsoß|molho|\bsalsa|\bsals[ae]\b|соус|\bsos\b|\bsosy|sosuri|sambal|ソース|醬料|酱料|رطب|סוס|dressing|vinaigr|pesto|chutney|\bsås|mayon|maion|майонез")
    , ("PRESERVE", r"confiture|marmel|geleia|\bjam\b|варень|повидло|konfitur|kompot|reçel|marmelat|pickl|conserva|мармелад|соленья|مربا|ترشی|ריבה|ジャム|漬|xarop|syltetøj|syltetøy|\bsylt\b|acar\b|konserw|galaret")
    , ("DRINK", r"bebida|beguda|\bdrink|drank|getränk|boisson|bevand|напит|напої|içecek|minuman|\bes\b |nước|飲み物|飲料|نوشیدنی|شربت|משקה|שייק|smoothie|milkshake|vitamina de|suco\b|\bjus\b|\bjugo|limonad|lemoniad|\bjuice|băutur|napój|napoj|wedang|chocolate quente|cocktail|c[óo]ctel|coquetel|коктейл|kokteyl|drikke|dryck")
    , ("NOODLE", r"pasta\b|paste\b|spag(?:h)?ett|macarr|makaron|macaron[ia]|lasa[gn]|tagliat|penne|fettuc|noodle|nudel|лапша|спагетти|паста|макарон|\bmie\b|\bmi goreng|\bphở|\bbún\b|\bmì\b|パスタ|麺|うどん|そば|麵|面$|ماکارونی|پاستا|פסטה|ספגטי|makarna|gnocchi|ravioli|fideu")
    , ("RICE", r"\briso\b|\brisott|\briz\b|\barroz|\barròs|\bpaella|\brijst|\breis\b|\breisp|\bris\b|рис\b|плов|pilav|\bnasi\b|\bcơm\b|\bxôi|ご飯|チャーハン|丼|炒饭|炒飯|پلو|ته.?چین|אורז|\borez|\bryż|risretter")
    , ("DESSERT", r"sobremes|postre|dessert|desert|dolc[ie]|deser|десерт|tatlı|efterrät|etterrett|デザート|شیرینی|دسر|קינוח|עוג|bolo\b|bolos\b|\btort|\bcake|kuchen|kek\b|\bkake|\bkage|\btårt|\bkak[ao]|gâteau|\bgateau|\btart[ae]?\b|\btaart|biscu|biscoit|\bbolach|koekje|cookie|plätzchen|печень|торт\b|пирожн|kurabiye|\bkue\b|bánh (?:flan|ngọt|bông)|pudd?ing|пудинг|pudim|mousse|мусс|gelat[oi]\b|sorvet|helado|\beis\b|мороженое|\bglace|\bglass\b|lody|brigadeiro|\bdoce|brownie|muffin|cupcake|tiramis|ケーキ|クッキー|プリン|アイス|gebäck|\bdulc|cheesecake|\bflan\b|crème br|krem\b|mazur|\bbaby\b|babka|pierni[kc]|ciast|\blukr")
    , ("BREAD", r"\bpão|\bpães|\bpan\b|\bpanes?\b|\bpain\b|\bpa\b|\bpane\b|\bbrood|\bbrot|brötchen|\bbröd|\bbrød|\bbread|хлеб|хліб|\bekmek|\broti\b|bánh mì|パン\b|面包|麵包|نان|לחם|פיתה|\bpâine|\bchleb|focacci|baguette|brioche|\bboller|\bbullar|\bleip|pizza|пицц|ピザ|chałk|bułk"))]
BAKED = re.compile(r"bolo\b|bolos\b|\bpão|\bpães|\bcake|kuchen|torte\b|\btorta|\bkek\b|\bkake|\bkage|\btårt|gâteau|\btaart|biscu[ií]?t|biscoit|\bbolach|koekje|cookie|plätzchen|печень|торт\b|kurabiye|\bpan\b|\bpain\b|\bpane\b|\bbrood|\bbrot\b|\bbröd|\bbrød|\bbread|хлеб|хліб|\bekmek|לחם|עוג|muffin|brownie|focacci|brioche|croissant|ケーキ|クッキー|パン$|نان|کیک|\bpâine|\bchleb|\bciast|babka|\bbaby\b|mazur|pierni[kc]|bizcoch|пирог|бисквит|выпечка|випічка|patisser|pâtisser|gebäck|kaffebröd|matbröd", re.I)

# 글에 적힌 요리 나라(분류 · 제목). 적혀 있지 않으면 비워 둔다 — 언어만 보고 나라를 정하지 않는다
CUISINE = [(c, re.compile(w, re.I)) for c, w in (
    ("AZ", r"азербайджан|azerba"), ("FR", r"французск|французьк|frances[ae]?\b|française|französisch|fransk|מטבח צרפתי|franceză|farans|parisien"), ("GB", r"английск|britânic|britann|englisch|engelsk|inglesa\b|шотландск|brittisk"),
    ("PT", r"culinária de portugal|portugues|portugiesisch|португал|portugaise"), ("BR", r"culinária (?:mineira|brasileira|do brasil|baiana|gaúcha|goiana|capixaba|paraense|nordestina)|brasilian|brasile[ñi]|бразил|brésil|feijoada"),
    ("ES", r"gastronomía de (?:españa|andaluc|galicia|asturias|castilla|aragón|murcia|canarias|madrid|valencia|cataluña|extremadura|navarra|la rioja|cantabria)|cocina española|gastronomia (?:de|del|d['’]) ?(?:catalunya|potries|país valencià|camp de|alpont|alt urgell|espanya)|gastronomia de l'|cuisine (?:espagnole|catalane)|spanisch|spansk|spaans|spagnol|испанск|ispanyol"),
    ("MX", r"méxico|mexican|mexikan|mexicain|messican|мексик|meksik"), ("CL", r"de chile\b|chilen"), ("CO", r"de colombia"), ("PE", r"del? perú|peruan|peruvian"), ("AR", r"de argentina|argentin"), ("VE", r"venez"), ("CU", r"de cuba|cuban"),
    ("IT", r"italian|italien|итальян|італійськ|ricette regionali|cucina (?:toscana|napoletana|siciliana|romana|ligure)|italiaans|włosk|איטלקי|ledro"),
    ("DE", r"deutsche küche|немецк|alemã\b|alemana|allemande|tysk|tedesc|schwäbisch|bayeri?sch|westfäl|thüring"), ("AT", r"österreich|австрийск|autrichien"), ("CH", r"schweiz|suisse\b.*cuisine|швейцар"),
    ("JP", r"japon[êe]s|do japão|japanisch|japansk|japanse|giappon|японск|日本|和食|jepang|nhật"), ("CN", r"chines|chinois|chinesisch|kinesisk|cinese|китайск|四川|中華|tionghoa|trung (?:quốc|hoa)|中国"), ("IN", r"indisch|indisk|indienne|indiana\b.*c[uo]|индийск|インド|cucina indiana|ấn độ|הודי"),
    ("TH", r"thailänd|thaïland|thailandes|tajlandz|таиланд|タイ料理|cuisine thaï|thaise"), ("VN", r"vietnam|việt nam|вьетнам"), ("KR", r"corean|koreanisch|coréen|корейск|韓国|hàn quốc|koreansk"),
    ("ID", r"wikicitarasa|wikirenjana|\bjajanan\b|masakan (?:sunda|jawa|padang|minang|betawi|bali|aceh|banjar|manado|melayu|batak|bugis|madura|indonesia)|indonesi"),
    ("IR", r"ایرانی|استان|گیلان|محلی ایران|iranisch|persisch|персидск|иранск"), ("TR", r"türk mutfa|türkisch|tyrkisk|turkisk|турецк|turque|turca\b"), ("GR", r"griechisch|græsk|grekisk|греческ|грецьк|greca\b|grecque|griekse|griega|grega\b"),
    ("RU", r"русская кухня|российск|russisch|rysk|russe\b|russa\b"), ("UA", r"українськ|украинск|ukrain"), ("PL", r"польськ|польск|polnisch|polsk\b|polonais|polonesa"), ("HU", r"угорськ|венгерск|ungarisch|ungersk|ungarsk|hongrois|ungherese|húngar"),
    ("GE", r"грузин|georgisch|géorgien"), ("AM", r"армянск|armenisch"), ("UZ", r"узбек"), ("MD", r"молда|moldov"), ("RO", r"румын|румунськ|rumänisch|românească|roumain|המטבח הרומני"), ("BG", r"болгарск|bulgari"), ("SE", r"svenska recept|schwedisch|шведск|suédois|svedese"),
    ("NO", r"norsk mat|norwegisch|норвеж"), ("DK", r"dansk\b|dänisch|датск"), ("FI", r"suomalai|finnisch|finsk|финск"), ("NL", r"nederlandse keuken|hollands|niederländ|голланд"), ("BE", r"belgisch|belge\b|бельгийск"), ("MA", r"marroqu|marokkan|marocain|марокк|marocchin"),
    ("LB", r"libanes|libanais|ливанск"), ("IL", r"israel|ישראלי"), ("US", r"american[ao]?\b|amerikan|américain|американ"))]

_U = r"(?P<h>heures?|horas?|hores|hora|stunden?|std|uur|uren|timmar|timme|timer|time|ore|ora|oră|hrs?|h|час(?:а|ов)?|ч|годин[аиу]?|saat|tunti?a?|jam|giờ|tiếng|godzin[aęy]?|godz|ساعت|שעות|שעה|時間|小时|小時)|(?P<m>minut\w*|minuuttia?|min|mins|мин(?:ут\w*)?|хв(?:илин\w*)?|dakika\w*|dk|menit|phút|دقیقه|דקות|דק|分間|分钟|分鐘|分)"
TIME = re.compile(r"(?<![\d.,/½¼¾⅓⅔:])(\d{1,3})(?:[.,](5))?\s*(?:" + _U + r")(?![^\W\d_])(?!の)", re.I)
TIME_CJK = re.compile(r"(?<![\d.,/])(\d{1,3})()\s*(?:(?P<h>時間|小时|小時)|(?P<m>分間|分钟|分鐘|分))(?!の)")
DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
MORE = re.compile(r"\s*(?:e|et|und|y|i|и|og|och|en|dan|و)?\s*$", re.I)


def timer(text: str) -> int | None:
    """글에 적힌 첫 시간(분 · 시간)을 초로. '1 h 30 min' 은 더한다. 분명하지 않으면 None"""
    t = text.translate(DIGITS)
    ms = list((TIME_CJK if re.search(r"[ぁ-ん一-龥]", t) else TIME).finditer(t))
    if not ms:
        return None

    def sec(m):
        return int((int(m[1]) + (.5 if m[2] else 0)) * (3600 if m["h"] else 60))
    s = sec(ms[0])
    if ms[0]["h"] and re.match(r"\s*(?:e|et|y|i)?\s*\d+\s*['’′]", t[ms[0].end():]):
        return None
    if ms[0]["h"] and len(ms) > 1 and ms[1]["m"] and MORE.fullmatch(t[ms[0].end():ms[1].start()]):
        s += sec(ms[1])
    return s if 0 < s <= 48 * 3600 else None


_N = r"(?:\d+(?:[.,]\d+)?|[½¼¾])"
_W = r"(?P<u>kg|kilo|g|gr|gram|gramm|grammi|grams|gramas|gramos|grammes|ml|cl|dl|l|кг|г|гр|мл|л|گرم|کیلوگرم|גרם|ק\"ג|מ\"ל|グラム|克)"
LEAD = re.compile(rf"^(?P<n>{_N}(?:\s*[-–]\s*{_N})?)\s*{_W}\b\.?\s+(?:(?:de|di|of|af|av|van)\s+|d['’]\s*)?(?P<r>[^\d\s(].*)$", re.I)
TAIL_AMT = re.compile(rf"^(?P<r>[^\d]{{2,60}}?)\s*[:：—–-]?\s+(?P<n>{_N}(?:\s*[-–]\s*{_N})?)\s*{_W}\.?$", re.I)
UNIT = {"kilo": "kg", "gr": "g", "gram": "g", "gramm": "g", "grammi": "g", "grams": "g", "gramas": "g", "gramos": "g", "grammes": "g", "кг": "kg", "г": "g", "гр": "g", "мл": "ml", "л": "L", "l": "L",
        "گرم": "g", "کیلوگرم": "kg", "גרם": "g", 'ק"ג': "kg", 'מ"ל': "ml", "グラム": "g", "克": "g"}


def ingredient(line: str) -> dict:
    """무게 · 부피가 분명한 줄만 분량과 이름으로 나누고, 나머지는 적힌 그대로 한 줄로 둔다"""
    line = re.sub(r"\s*(?:--|[,;.])\s*$", "", re.sub(r"\s+", " ", line)).strip()
    t = line.translate(DIGITS)
    m = LEAD.match(t) or TAIL_AMT.match(t)
    amount = grams = None
    name = line
    if m and not re.search(r"\d[.,]\d{3}", m["n"]):
        u = UNIT.get(m["u"].lower(), m["u"].lower())
        amount = re.sub(r"\s*[-–]\s*", "~", m["n"].replace(",", ".")) + u
        name = m["r"].strip(" :：—–-")
        if u in ("g", "kg") and "~" not in amount and not re.search("[½¼¾]", amount):
            grams = float(m["n"].replace(",", ".")) * (1000 if u == "kg" else 1)
    note = None
    if len(name) > 78:
        cut = max((name.rfind(c, 20, 76) for c in "(,;"), default=-1)
        cut = cut if cut > 0 else name.rfind(" ", 20, 76)
        if cut > 0:
            name, note = name[:cut].rstrip(" ,;"), name[cut:].strip(" ,;")
    return {"name": name, "amount": amount, "grams": grams, "note": note, "group": None}


PEOPLE = re.compile(r"^(?:\W*(?:ingredi\w+|zutaten)\W*)?(?:per|pour|für|para|voor|för|for|til|untuk|на|cho|dla|pentru|برای)\s+(?:ca\.?\s*)?(\d{1,2})(?:\s*[-–/a]\s*\d{1,2})?\s*(?:persone|personnes|personen|personas|pessoas|person\w*|persones|porsi\w*|portion\w*|porties|porç\w+|персон\w*|порци\w*|người|osób|نفر|comensales)\W*$", re.I)
GENERIC = re.compile(r"^(?:油脂|ハーブ|スパイス|肉類|ingredientes?|receitas?|recettes?|rezepte?|recept(?:en)?|resep|рецепты?|ricette|index|índice|innhold|出汁の種類)(?: \d+)?$", re.I)
PORTIONS = re.compile(r"^\W*(?:на\s+|ca\.?\s*)?(\d{1,2})(?:\s*[-–]\s*\d{1,2})?\s*(?:portion\w*|porsjon\w*|porties|porç\w+|porcion\w*|porzion\w*|порци\w*|porcj\w*|porsi|persone|personnes|personen|personas|pessoas|kişilik|st|stk)\W*$", re.I)
LEGEND = re.compile(r"^(?:EL|TL|g|kg|ml|l|msk|tsk|spsk)\.?\s*=\s*\w+$|^Oppskriften gir ", re.I)
NOT_ALCOHOL = re.compile(r"(?:lievito|levure|levadura|fermento|llevat|drożdż\w*|дрожж\w*|maya)\s*(?:di|de|de la)?\s*(?:birra|bière|cerve\w+|piwn\w*|пивн\w*)|bier(?:hefe|gist)|שמרי\s?בירה|(?:vina\w*|vinaigre|aceto|azijn|eddike|vinäger|vineddike|essig|ocet|oțet|уксус)\s+(?:de |di |du |d['’])?\s*(?:\w+)|wei(?:n|ß?wein)?essig|wijnazijn|wein(?:trauben|stein)", re.I)
BAR = re.compile(r"cocktail ?shaker|cocktailglas|coqueteleira|coctelera|\bshaker\b|\btumbler\b|シェイカー", re.I)
SA = "CC BY-SA 4.0"
NAMES = {"fr": ("프랑스어", "Livre de cuisine"), "de": ("독일어", "Kochbuch"), "it": ("이탈리아어", "Libro di cucina"), "nl": ("네덜란드어", "Kookboek"), "es": ("스페인어", "Artes culinarias"), "pt": ("포르투갈어", "Livro de receitas"),
         "sv": ("스웨덴어", "Kokboken"), "ja": ("일본어", "料理本"), "tr": ("튀르키예어", "Yemek"), "uk": ("우크라이나어", "Рецепт"), "no": ("노르웨이어", "Kokebok"), "vi": ("베트남어", "Nấu ăn"), "fi": ("핀란드어", "Keittokirja"),
         "da": ("덴마크어", "WikiKogebogen"), "fa": ("페르시아어", "کتاب آشپزی"), "ro": ("루마니아어", "Carte de bucate"), "id": ("인도네시아어", "Resep"), "ca": ("카탈루냐어", "Llibre de cuina"), "he": ("히브리어", "ספר מתכונים"),
         "cs": ("체코어", "Wikikuchařka"), "zh": ("중국어", "食谱"), "ru": ("러시아어", "Рецепт"), "pl": ("폴란드어", "Książka kucharska"), "hu": ("헝가리어", "Zilahy Ágnes")}


SERVES = re.compile(r"(?im)^(?:comensales|porties|portioner|porsjoner|提供人数|porții|număr_porții|порций|הגשה|annoksia|số người ăn|personnes|portions|cantidad para)\s*=\s*(\d{1,2})|(?:pour|per|für|para|voor|för|til|untuk|for)\s+(\d{1,2})\s*(?:pers|portion|porsi|comens|Pers)|(\d{1,2})\s*(?:fő|személy|portioner|порц|人分|人份|kişilik)")
MINUTES = re.compile(r"(?im)^(?:tiempo|tijd|tid|tempo|time|czas|čas|время|זמן הכנה)\s*=\s*(\d{1,3})\s*(?:min|דק|мин|$)")
GENERIC_HEAD = re.compile(r"^(?:рецепт|вариант|receita|receta|recette|ricetta|recept|resep|rezept|variant\w*|レシピ|基本.{0,4}レシピ|تهیه|دستور\w*)\W*\w{0,8}$", re.I)


def extract(dumps: str, out_dir: str, lang: str) -> None:
    """덤프 → 재료와 순서가 모두 있는 레시피"""
    if lang == "hu":  # 일반 요리책은 글의 출처를 알 수 없어 보호 기간이 끝난 1892년 책만
        out, left = zilahy.extract(os.path.join(dumps, "huwikibooks-latest-pages-articles.xml.bz2"), sys.modules[__name__])
        with open(os.path.join(out_dir, "hu.json"), "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False)
        print(lang, len(out), {k: len(v) for k, v in left.items()})
        return
    ns_want, prefix = SPACES[lang]
    out, why, seen = [], collections.Counter(), {}
    with bz2.open(os.path.join(dumps, f"{lang}wikibooks-latest-pages-articles.xml.bz2")) as f:
        for _, e in E.iterparse(f):
            tag = e.tag.rsplit("}", 1)[-1]
            if tag == "title":
                title = e.text
            elif tag == "ns":
                ns = e.text
            elif tag == "id" and "page" not in seen:
                seen["page"] = e.text
            elif tag == "revision":
                seen["rev"] = next(c.text for c in e if c.tag.endswith("}id"))
            elif tag == "text":
                raw = e.text or ""
            elif tag == "page":
                page, rev = seen.get("page"), seen.get("rev")
                seen = {}
                e.clear()
                if ns != ns_want or not title.startswith(prefix) or re.match(r"\s*#\w+[^\n]*\[\[", raw):
                    continue
                if QUOTED.search(raw):
                    why["QUOTED"] += 1
                    continue
                if OUTSIDE.search(raw):
                    why["OUTSIDE_SOURCE"] += 1
                    continue
                if lang == "it" and raw.count("{{Cocktail") > 5:
                    got = wide.cocktails(title, page, rev, raw, sys.modules[__name__])
                    why["COCKTAILS"] += len(got)
                    out += got
                    continue
                text, _imgs = clean(raw)
                got = recipes_of(lang, title, page, rev, text) if 250 <= len(text) <= 7000 else []
                if not got and 60 <= len(text) <= 30000:  # 좁은 규칙이 놓친 글
                    got = wide.recipes(lang, title, page, rev, clean(wide.links_first(raw))[0], sys.modules[__name__])
                    why["WIDE"] += bool(got)
                why["OK" if got else "INCOMPLETE"] += 1
                out += got
    with open(os.path.join(out_dir, f"{lang}.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    print(lang, len(out), dict(why))


def lab(a):
    return a.strip(" =:;'*#_.\t")


def item(a):
    return re.sub(r"^[\s*#:;•·\-–—]+|^\d{1,2}[.)]\s+", "", a).strip(" ;\t|").strip()


def recipes_of(lang: str, full_title: str, page: str, rev: str, text: str) -> list[dict]:
    o = {"x": text, "t": full_title}
    for _ in (0,):
        x=re.sub(r'__\w+__|^.*(?:>>>\]\]).*$','',o['x'],flags=re.M)
        x=re.sub(r'^\s*\{.*$|^\s*\|[-}].*$|^\s*!.*$','',x,flags=re.M);x=re.sub(r'^\s*\|?\s*(?:valign|style|width|align)[^|\n]*\|?','',x,flags=re.M)
        title=re.split(r'[/:]',o['t'])[-1].replace('_',' ').strip()
        sv=SERVES.search(x)
        mn=MINUTES.search(x)
        cats=re.findall(r'(?im)^(?:catégorie|kategorie|categoria|categoría|kategori|kategória|категория|категорія|categorie|رده|category|カテゴリ|kategorija)\s*[:=]\s*(.+)$',x)
        st=None;cur=None;rs=[];last=''
        for a in x.split('\n'):
            b=a.strip()
            if not b:continue
            m=re.match(r'^(ingredientes|procedimiento)\s*=\s*(.*)$',b,re.I)
            k=lab(b)
            if m:
                st='i' if m[1].lower()[0]=='i' else 's'
                if st=='i':cur={'i':[],'s':[],'h':last};rs.append(cur)
                b=m[2].strip()
                if not b:continue
            elif len(k)<70 and ING_HEAD.match(k):
                if cur is None or cur['s']:cur={'i':[],'s':[],'h':last};rs.append(cur)
                st='i';continue
            elif len(k)<70 and STEP_HEAD.match(k):
                st='s' if cur else None;continue
            elif re.match(r'^=+.*=+$',b):
                last=k
                if not(st and cur and not cur['s'] and len(k)<40):st=None   # 재료 안의 작은 묶음 제목만 지나간다
                continue
            if re.match(r'(?i)^(?:\w+\s*=|(?:catég|kateg|categ|катег|رده|file|image|fichier|kép|bild)\w*\s*[:=])',b) or cur is None or st is None:continue
            t=item(b)
            if len(t)<2:continue
            if st=='i':
                if t.endswith(':') or len(t)>140:continue
                cur['i'].append(t)
            else:
                if len(t)>6:cur['s'].append(t)
    out = []
    for r in rs:
        size = sum(map(len, r["s"]))
        if not 2 <= len(r["i"]) <= 40 or not 70 <= size <= 5000 or sum(1 for a in r["i"] if AM.search(a)) / len(r["i"]) < .5:
            continue
        if any(re.search(r"\{\{|\}\}|\[\[|\]\]|<\w|\||\.\./|https?://|style=", z) for z in r["i"] + r["s"]):
            continue
        # 한 글에 레시피가 여럿이면 바로 위 작은 제목으로 구분한다. 재료를 설명하는 글이면 그 작은 제목이 요리 이름이다
        h = re.sub(r"^\d+[.)]?\s*", "", r["h"]).strip()
        named = 2 <= len(h) <= 60 and h.lower() != title.lower() and not GENERIC_HEAD.search(h)
        if re.search("^代表的な|شماره|^(?:Oppskrift|Opskrift|Variante?) ?\\d*$", h):
            named = False
        same = named and title.lower() in h.lower()
        if same and not re.search(r"[^\W\d_]", re.sub(re.escape(title), "", h, flags=re.I)):
            named = same = False
        if lang == "ja" and re.search("食材|ハーブ|加工食品|香辛料|調味料|油脂|調理法", " ".join(cats)):
            if not named:
                continue
            name = h
        else:
            name = h if same and len(rs) > 1 else title + (f" — {h}" if named and len(rs) > 1 else f" ({len(out) + 1})" if out else "")
        if any(x["t"] == name for x in out):
            name += f" ({len(out) + 1})"
        out.append({"id": f"{lang}wb-{page}" + (f"-{len(out) + 1}" if out else ""), "l": lang, "t": name,
                    "u": f"https://{lang}.wikibooks.org/wiki/" + U.quote(full_title.replace(" ", "_"), safe="/:_"), "rev": rev,
                    "n": int(next(g for g in sv.groups() if g)) if sv else None, "m": int(mn[1]) if mn else None, "i": r["i"], "s": split_steps(r["s"]), "cat": cats[:8]})
    return out


def split_steps(steps: list[str]) -> list[str]:
    """긴 문단은 문장 끝에서만 나눈다(글자는 그대로)"""
    out = []
    for s in steps:
        if len(s) <= 220:
            out.append(s)
            continue
        b = ""
        for p in re.split(r"(?<=[.!?。！？])\s*(?=[^\d\s.)])", s):
            b = (b + " " + p).strip()
            if len(b) > 90:
                out.append(b)
                b = ""
        if b:
            out.append(b)
    return out


def corpus(folder: str, have: set[str]) -> list[dict]:
    """Open Recipe Corpus 의 폴란드어 글(폴란드어 위키책 · 위키문헌의 옛 요리책). 저작권 만료가 분명한 책(1931년 이전 출판)만"""
    text = {}
    with open(os.path.join(folder, "data", "text", "pl.jsonl"), encoding="utf-8") as f:
        for line in f:
            t = json.loads(line)
            text[t["id"]] = t
    out = []
    with open(os.path.join(folder, "data", "recipes.jsonl"), encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            p, t = r["provenance"], text.get(r["id"])
            num = r["id"].split(":")[1]
            if not t or num in have or len(t["ingredients"]) != len(r["ingredients"]):
                continue
            book = p.get("based_on")
            if book and not (re.fullmatch(r"\d{4}", str(book.get("year"))) and int(book["year"]) <= 1931):
                continue
            ings = []
            for q, i in zip(r["ingredients"], t["ingredients"]):
                n, u = q.get("qty"), q.get("unit")
                amt = None if n is None else f"{n:g}" + (u if u in ("g", "kg", "ml") else "L" if u == "l" else "" if u in (None, "", "pcs", "piece", "szt") else " " + u)
                ings.append({"name": i["name"], "amount": amt, "grams": float(n) if n and u == "g" else None, "note": i.get("note"), "group": None})
            tm = r.get("time_min") or {}
            out.append({"id": ("plws-" if book else "plwb-") + num, "l": "pl", "t": t["name"], "u": p["url"], "rev": p.get("revision"), "n": r.get("servings"),
                        "m": sum(v for v in tm.values() if isinstance(v, (int, float))) or None, "ing": ings, "i": [x["name"] for x in ings], "s": t["steps"],
                        "cat": [r.get("category") or "", r.get("dish_type") or "", "polsk" if r.get("cuisine") == "polish" else ""], "sum": t.get("summary"), "book": book})
    return out


def source_of(r: dict) -> tuple[dict, str]:
    """(출처 정보, 레시피마다 붙는 표기 문구)"""
    ko, book = NAMES[r["l"]]
    if r.get("book"):
        b = r["book"]
        m = OrderedDict([("key", "WIKISOURCE_PL"), ("kind", "OPEN_LICENSE"), ("name", "Open Recipe Corpus — 폴란드 옛 요리책(폴란드어 위키문헌)"), ("url", "https://github.com/Rippy1911/open-recipe-corpus"),
                         ("license", SA), ("attribution", "저작권이 끝난 폴란드 요리책(pl.wikisource.org)을 Open Recipe Corpus(Airon)가 오늘날 단위 · 맞춤법으로 고친 글, CC BY-SA 4.0 · 폴란드어 원문 그대로")])
        return m, f"{b.get('author') or '작자 미상'}, 「{b['book']}」({b['year']}, 퍼블릭 도메인, pl.wikisource.org) · Open Recipe Corpus(Airon)가 오늘날 단위 · 맞춤법으로 고친 글, CC BY-SA 4.0 · 폴란드어 원문 그대로(번역 안 함)"
    if r.get("zilahy"):
        m = OrderedDict([("key", "WIKIBOOKS_HU_ZILAHY"), ("kind", "OPEN_LICENSE"), ("name", "질러히 아그네시 「Valódi magyar szakácskönyv」(1892, 헝가리어 위키책)"), ("url", "https://hu.wikibooks.org/wiki/Zilahy_%C3%81gnes"),
                         ("license", SA), ("attribution", "Zilahy Ágnes(1848~1908), 「Valódi magyar szakácskönyv」(1892, 저작권 만료)를 헝가리어 위키책 기여자(hu.wikibooks.org)가 옮겨 적은 글, CC BY-SA 4.0 · 헝가리어 원문 그대로(형식만 정리) · 재료 이름은 솥담이 본문에서 뽑아 적음(분량은 만드는 법에)")])
        return m, m["attribution"] + (f" · 판 {r['rev']}" if r.get("rev") else "")
    extra = " · Open Recipe Corpus(Airon)가 정리한 글" if r["l"] == "pl" else ""
    m = OrderedDict([("key", "WIKIBOOKS_ORIG_" + r["l"].upper()), ("kind", "OPEN_LICENSE"), ("name", f"Wikibooks 「{book}」 ({ko} 위키책 원문)"), ("url", f"https://{r['l']}.wikibooks.org/"),
                     ("license", SA), ("attribution", f"{ko} 위키책 「{book}」 기여자({r['l']}.wikibooks.org), CC BY-SA 4.0{extra} · {ko} 원문 그대로(형식만 정리)")])
    return m, m["attribution"] + (f" · 판 {r['rev']}" if r.get("rev") else "")


# 기원이 따로 없는 집밥은 그 요리책이 쓰인 나라로 본다(레시피마다 읽고 정한 나라 extra/countries.json 이 먼저)
HOME = {"pt": "BR", "fr": "FR", "ca": "ES", "es": "ES", "it": "IT", "de": "DE", "nl": "NL", "da": "DK", "sv": "SE", "no": "NO", "fi": "FI", "cs": "CZ", "ro": "RO", "id": "ID", "vi": "VN", "ja": "JP",
        "zh": "CN", "ru": "RU", "uk": "UA", "pl": "PL", "he": "IL", "fa": "IR", "tr": "TR", "hu": "HU"}
COUNTRIES = countries.load()
SIGN = re.compile(  # 글 끝의 편집자 서명 · 날짜 · 몇 명분 · 다른 사이트 안내
    r"^(?:von: ?\S+|(?:[^.!?]{0,40}[,\s]\s*)?(?:am )?(?:\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}|\d{4}-\d\d-\d\d)|\d{1,3}(?:\.\d{1,3}){3}.*|\d{1,2} [^\W\d]{3,10} 20\d\d|untuk:? \d+ \w+|[a-z-]{2,10}:[^\W\d]\S+(?: \S+)?)$", re.I)


def record(r: dict) -> tuple[dict | None, str | None]:
    """(레시피, None) 또는 (None, 뺀 이유)"""
    title = re.sub(r"\s+", " ", r["t"]).strip(" .,;:-")
    cats, body = " ".join(r["cat"]), " ".join(r["i"] + r["s"])
    if len(title) < 2 or GENERIC.match(title):
        return None, "NOT_A_DISH"
    if r["id"] in REMOVED:
        return None, "READ_OUT"
    if r["id"] in READ_OUT:
        return None, READ_OUT[r["id"]]
    if r["id"] in UNSAFE_IDS or FORBID.search(title + " " + body) or HAZARD.search(title + " " + body):
        return None, "UNSAFE"
    if NOT_FOOD.search(title + " " + cats):
        return None, "NOT_FOOD"
    people, lines = r["n"], []
    for x in r["i"]:
        if LEGEND.match(x):
            continue
        m = PEOPLE.match(x) or PORTIONS.match(x)
        if m:
            people = people or (int(m[1]) if not re.search(r"\bstk?\W*$", x) else None)
        else:
            lines.append(x)
    ings = r.get("ing") or [ingredient(x) for x in lines]
    ings = [i for i in ings if re.search(r"[^\W\d_]", i["name"])]
    for i in ings:
        if len(i["name"]) > 80 or len(i.get("note") or "") > 120:
            return None, "LONG_LINE"
    if len(ings) < 2:
        return None, "INCOMPLETE"
    steps = []
    plain = lambda v: re.sub(r"\W+", "", v).lower()
    names = {plain(title), plain(r["t"].split(" — ")[0])} | {plain(i["name"]) for i in ings}
    said = [s for s in r["s"] if not re.match(r"^[\w ]{2,20}\s?=\s*\S{0,12}$|^\(?(?:перевод с|traduzione d|übersetzt aus)", s, re.I)]
    words = [n for n in names if n]
    def stray(v: str) -> bool:
        return bool(SIGN.match(v.strip())) or plain(v) in names or len(v.split()) <= 3 and len(plain(v)) > 2 and any(plain(v) in n for n in words)
    while len(said) > 1 and stray(said[-1]):  # 글 끝에 남은 요리 이름 · 재료 이름(분류 글자)은 단계가 아니다
        said.pop()
    if not said:
        return None, "INCOMPLETE"
    for s in said:
        sec = timer(s)
        steps.append({"text": s, "timerSeconds": sec} if sec else {"text": s})
    look = title + " | " + cats
    course = next((c for c, w in COURSE if w.search(title)), None) or next((c for c, w in COURSE if w.search(cats)), None)
    course = r.get("course") or course
    wet = [bool(ALCOHOL_IN.search(NOT_ALCOHOL.sub(" ", i["name"]))) for i in ings]
    said = " ".join(said)
    adult = bool(ALCOHOL_DISH.search(look) or BAR.search(said) and any(wet) or any(wet) and not HEAT.search(said)
                 or wet[0] and len(ings) <= 8 and len(said) < 450 and course in (None, "DRINK"))  # 뜨거운 와인처럼 술이 주인공인 것
    adult = r["adult"] if r.get("zilahy") else adult
    meta, attribution = source_of(r)
    minutes = r["m"] if r["m"] and 0 < r["m"] <= 48 * 60 else None
    est = minutes or P.estimate_minutes("OTHER", steps, len(ings))
    rec = OrderedDict([("originalId", "ORG-" + r["id"]), ("sourceKey", meta["key"]), ("title", rights.GENERIC_TITLES.get("ORG-" + r["id"], title)[:160]), ("summary", r.get("sum")),
                       ("country", next((c for c, w in CUISINE if w.search(look)), None)), ("category", "BAKING" if r.get("baked") or BAKED.search(title if course in ("SOUP", "SALAD", "SAUCE", "DRINK", "PRESERVE") else look) else "COOKING"), ("course", course), ("cookingMethod", None),
                       ("level", P.level_of(len(ings), len(steps), est, "OTHER")), ("minutes", est), ("minutesEstimated", minutes is None),
                       ("servings", people if people and 0 < people <= 50 else None), ("adultOnly", adult), ("cover", None), ("ingredients", ings), ("steps", steps), ("tips", []),
                       ("textLanguage", r["l"]),
                       ("source", OrderedDict([("kind", meta["kind"]), ("name", meta["name"]), ("url", r["u"]), ("license", meta["license"]), ("attribution", attribution),
                                               ("originalId", r["id"]), ("originalLanguage", r["l"])]))])
    rec["country"] = COUNTRIES.get(rec["originalId"]) or rec["country"] or HOME[r["l"]]
    rec["hash"] = P.content_hash(rec)
    return rec, None


OUT = os.path.join(os.path.dirname(P.OUT_JSON), "public-recipes-originals.jsonl.gz")
LEDGER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rights-ledger-originals.csv")


def build(parts: str, corpus_dir: str | None) -> None:
    with open(P.OUT_JSON, encoding="utf-8") as f:
        now = json.load(f)["recipes"]
    urls = {U.unquote(r["source"]["url"]).replace(" ", "_") for r in now}
    have = {m[1] for r in now for m in [re.search(r"curid=(\d+)", r["source"]["url"])] if m}
    pl_ids = {re.sub(r".*?(\d+)$", r"\1", r["originalId"]) for r in now if r["sourceKey"] == "WIKIBOOKS_PL"}
    raw = []
    for p in sorted(glob.glob(os.path.join(parts, "*.json"))):
        with open(p, encoding="utf-8") as f:
            raw += json.load(f)
    if corpus_dir:
        raw += corpus(corpus_dir, have | pl_ids)
    recs, metas, why, same = [], OrderedDict(), collections.defaultdict(collections.Counter), set()
    for r in raw:
        meta, _ = source_of(r)
        metas[meta["key"]] = meta
        key = (r["l"], re.sub(r"\W+", "", "".join(r["i"])).lower()), (r["l"], re.sub(r"\W+", "", "".join(r["s"])).lower())
        if U.unquote(r["u"]).replace(" ", "_") in urls or same & set(key):
            why[meta["key"]]["DUPLICATE"] += 1
            continue
        rec, reason = record(r)
        if reason:
            why[meta["key"]][reason] += 1
            continue
        same.update(key)
        recs.append(rec)
    keep, out, _ = rights.gate(recs)
    assert not out, out[:3]
    keep.sort(key=lambda r: r["originalId"])
    n = collections.Counter(r["sourceKey"] for r in keep)
    summary = OrderedDict((k, OrderedDict([("input", n[k] + sum(why[k].values())), ("kept", n[k]), ("droppedDuplicates", why[k].pop("DUPLICATE", 0)), ("skipped", dict(why[k]))])) for k in metas)
    head = OrderedDict([("format", 1), ("sources", [metas[k] for k in metas if n[k]]), ("summary", summary)])
    with open(OUT, "wb") as raw_f, gzip.GzipFile(filename="", mode="wb", fileobj=raw_f, compresslevel=9, mtime=0) as g:
        for x in [head] + keep:
            g.write((json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))
    rights.write_ledger(keep, LEDGER)
    for k, s in summary.items():
        print(k, dict(s))
    print("합계", len(keep), "성인", sum(r["adultOnly"] for r in keep), "나라 있음", sum(bool(r["country"]) for r in keep), "종류 있음", sum(bool(r["course"]) for r in keep), "인분 있음", sum(bool(r["servings"]) for r in keep), os.path.getsize(OUT))


def load(path: str = OUT) -> tuple[dict, list[dict]]:
    with gzip.open(path, "rt", encoding="utf-8") as f:
        head = json.loads(f.readline())
        return head, [json.loads(x) for x in f]


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1] == "extract":
        for code in sys.argv[4:]:
            extract(sys.argv[2], sys.argv[3], code)
    else:
        build(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
