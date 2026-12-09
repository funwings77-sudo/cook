/**
 * AI 도우미 '낱말로 알아듣기'의 다른 언어 낱말(2026-12-08: 화면 언어를 바꿔도 한국어만 알아듣던 문제).
 * 한국어 규칙(각 화면의 정규식)은 그대로 두고, 여기 낱말을 더해 본다. 화면 언어 + 영어를 함께 본다
 * (여러 언어를 다 섞으면 다른 말의 낱말과 우연히 겹쳐 잘못 알아듣기 쉬워서).
 * 띄어 쓰는 말은 낱말 앞부분이 맞으면(예: "sustitu" → sustituto·sustituir), 일본어·중국어·태국어는 글 안 어디든 맞으면 된다.
 */
import { getLocale } from "./i18n";

export type ChatIntent = "substitute" | "reheat" | "leftover" | "store" | "prep" | "quick" | "light";

type Table = Record<ChatIntent, string[]>;
const WORDS: Record<string, Table> = {
  en: {
    substitute: ["substitut", "replace", "instead of", "swap", "alternative", "don't have", "dont have", "out of"],
    reheat: ["reheat", "warm up", "warm it", "microwave"],
    leftover: ["fridge", "refrigerator", "what can i make", "what can i cook", "what to make", "what to cook", "with what i have", "ingredients i have"],
    store: ["store", "storage", "keep", "freez", "how long", "leftover"],
    prep: ["prep", "wash", "clean", "trim", "peel", "how to cut", "how to slice", "how to chop"],
    quick: ["quick", "fast", "easy", "simple"],
    light: ["light", "diet", "low calorie", "low-calorie", "healthy", "calorie"],
  },
  ja: {
    substitute: ["代わり", "かわり", "代用", "代替", "ない時", "ないとき", "なければ"],
    reheat: ["温め", "あたため", "レンジ"],
    leftover: ["冷蔵庫", "何が作れ", "何を作", "なにが作れ", "ある材料", "残った材料", "余った材料"],
    store: ["保存", "保管", "冷凍", "日持ち"],
    prep: ["下ごしらえ", "下処理", "洗", "切り方", "皮むき"],
    quick: ["簡単", "かんたん", "時短", "すぐ", "手早"],
    light: ["軽い", "軽め", "ダイエット", "低カロリー", "ヘルシー", "あっさり"],
  },
  zh: {
    substitute: ["代替", "替代", "替换", "代用", "换成"],
    reheat: ["加热", "热一下", "回热", "微波"],
    leftover: ["冰箱", "能做什么", "做什么", "剩下的食材", "现有食材"],
    store: ["保存", "储存", "存放", "冷冻", "保鲜"],
    prep: ["处理", "清洗", "洗", "切", "去皮"],
    quick: ["快手", "快速", "简单", "快"],
    light: ["清淡", "减肥", "低卡", "轻食", "低热量", "健康"],
  },
  es: {
    substitute: ["sustitu", "reemplaz", "en lugar de", "en vez de", "no tengo", "cambiar por"],
    reheat: ["recalent", "calentar", "microondas"],
    leftover: ["nevera", "frigorífico", "frigorifico", "refrigerador", "qué puedo hacer", "que puedo hacer", "qué puedo cocinar", "que puedo cocinar", "lo que tengo"],
    store: ["guardar", "conserv", "almacen", "congel", "sobras"],
    prep: ["preparar", "lavar", "limpiar", "pelar", "cortar"],
    quick: ["rápid", "rapid", "fácil", "facil", "sencill"],
    light: ["liger", "dieta", "bajo en calor", "saludable", "calorí", "calori"],
  },
  fr: {
    substitute: ["remplac", "substitu", "à la place", "a la place", "au lieu de", "je n'ai pas", "pas de"],
    reheat: ["réchauff", "rechauff", "micro-onde", "micro onde"],
    leftover: ["frigo", "réfrigérateur", "refrigerateur", "que faire avec", "que puis-je", "que cuisiner", "ce que j'ai"],
    store: ["conserv", "garder", "stocker", "congel", "restes"],
    prep: ["préparer", "preparer", "laver", "nettoyer", "éplucher", "couper"],
    quick: ["rapide", "facile", "simple", "vite"],
    light: ["léger", "légère", "leger", "legere", "régime", "regime", "peu calorique", "sain", "calori"],
  },
  it: {
    substitute: ["sostitu", "al posto di", "invece di", "non ho", "rimpiazz"],
    reheat: ["riscald", "microonde"],
    leftover: ["frigo", "cosa posso fare", "cosa posso cucinare", "cosa cucinare", "quello che ho"],
    store: ["conserv", "tenere", "congel", "avanzi"],
    prep: ["preparare", "lavare", "pulire", "sbucciare", "tagliare"],
    quick: ["veloc", "rapid", "facil", "sempli"],
    light: ["legger", "dieta", "ipocalor", "sano", "calori"],
  },
  de: {
    substitute: ["ersatz", "ersetz", "statt", "anstelle", "habe kein", "hab kein", "austausch"],
    reheat: ["aufwärm", "aufwarm", "erwärm", "erwarm", "mikrowelle"],
    leftover: ["kühlschrank", "kuhlschrank", "was kann ich", "was koche", "was ich habe", "resteverwertung"],
    store: ["aufbewahr", "lager", "haltbar", "einfrier", "reste"],
    prep: ["vorbereit", "waschen", "putzen", "schälen", "schneiden"],
    quick: ["schnell", "einfach", "fix"],
    light: ["leicht", "diät", "diat", "kalorienarm", "gesund", "kalorie"],
  },
  pt: {
    substitute: ["substitu", "no lugar de", "em vez de", "não tenho", "nao tenho", "trocar"],
    reheat: ["reaquec", "esquentar", "micro-ondas", "microondas"],
    leftover: ["geladeira", "o que posso fazer", "o que posso cozinhar", "o que fazer com", "o que eu tenho"],
    store: ["guardar", "conserv", "armazen", "congel", "sobras"],
    prep: ["preparar", "lavar", "limpar", "descascar", "cortar"],
    quick: ["rápid", "rapid", "fácil", "facil", "simples"],
    light: ["leve", "dieta", "pouca caloria", "saudável", "saudavel", "calori"],
  },
  ru: {
    substitute: ["замен", "вместо", "нет у меня", "у меня нет"],
    reheat: ["разогре", "подогре", "микроволн"],
    leftover: ["холодильник", "что приготовить", "что можно приготовить", "что сделать из"],
    store: ["хран", "замороз", "остатк"],
    prep: ["подготов", "мыть", "помыть", "почистить", "очистить", "нарез"],
    quick: ["быстр", "просто", "легко"],
    light: ["лёгк", "легк", "диет", "низкокалор", "полезн", "калори"],
  },
  tr: {
    substitute: ["yerine", "ikame", "alternatif", "yoksa", "yok"],
    reheat: ["ısıt", "isit", "mikrodalga"],
    leftover: ["buzdolab", "ne yapabilirim", "ne pişir", "ne pisir", "elimdeki"],
    store: ["sakla", "muhafaza", "dondur", "artan"],
    prep: ["hazırla", "hazirla", "yıka", "yika", "temizle", "soy", "doğra", "dogra"],
    quick: ["hızlı", "hizli", "kolay", "pratik", "çabuk", "cabuk"],
    light: ["hafif", "diyet", "düşük kalori", "dusuk kalori", "sağlıklı", "saglikli", "kalori"],
  },
  th: {
    substitute: ["แทน", "ทดแทน", "ไม่มี"],
    reheat: ["อุ่น", "ไมโครเวฟ"],
    leftover: ["ตู้เย็น", "ทำอะไรได้", "ทำอะไรดี", "วัตถุดิบที่มี"],
    store: ["เก็บ", "แช่แข็ง", "ถนอม"],
    prep: ["ล้าง", "หั่น", "ปอก", "เตรียม"],
    quick: ["เร็ว", "ง่าย", "ด่วน"],
    light: ["เบา", "ไดเอท", "แคลอรี่ต่ำ", "คลีน", "สุขภาพ"],
  },
  "zh-Hant": {
    substitute: ["代替", "替代", "取代", "沒有", "換成"],
    reheat: ["加熱", "微波", "回溫"],
    leftover: ["冰箱", "能做什麼", "做什麼", "剩下的", "現有的食材"],
    store: ["保存", "存放", "冷凍", "放多久"],
    prep: ["處理", "清洗", "洗", "切法", "去皮"],
    quick: ["快速", "簡單", "省時"],
    light: ["清淡", "減肥", "低卡", "健康", "熱量"],
  },
  hi: {
    substitute: ["बदले", "की जगह", "विकल्प", "नहीं है"],
    reheat: ["गर्म", "माइक्रोवेव"],
    leftover: ["फ्रिज", "क्या बना सकता", "क्या बना सकती", "क्या बनाऊं", "क्या बनाऊँ", "जो सामग्री"],
    store: ["स्टोर", "रखें", "रखना", "फ्रीज", "कितने दिन"],
    prep: ["धोना", "धो", "काटना", "छीलना", "तैयारी"],
    quick: ["जल्दी", "झटपट", "आसान", "सरल"],
    light: ["हल्का", "डाइट", "कम कैलोरी", "स्वस्थ", "कैलोरी"],
  },
  fil: {
    substitute: ["kapalit", "ipalit", "pamalit", "wala akong", "walang"],
    reheat: ["initin", "painitin", "microwave"],
    leftover: ["ref", "refrigerator", "anong pwedeng lutuin", "ano ang maluluto", "anong maluto", "natirang"],
    store: ["itabi", "imbak", "i-freeze", "ilang araw"],
    prep: ["hugasan", "linisin", "hiwain", "balatan", "paghahanda"],
    quick: ["mabilis", "madali", "simple"],
    light: ["magaan", "diet", "mababang calorie", "healthy", "calorie"],
  },
};

/** 요리 이름만 남기려고 빼는 말(정확히 같은 낱말만). 일본어·중국어·태국어는 글 안에서 뺀다 */
const FILLERS: Record<string, string[]> = {
  en: ["a", "an", "the", "for", "of", "with", "in", "under", "within", "to", "me", "i", "my", "can", "could", "what", "which", "how", "do", "use", "is", "are", "it",
    "recipe", "recipes", "dish", "dishes", "meal", "food", "something", "recommend", "suggest", "please", "show", "give", "want", "make", "cook", "today", "tonight",
    "dinner", "lunch", "breakfast", "minutes", "minute", "mins", "min", "ready", "instead", "ingredient", "ingredients", "idea", "ideas", "some"],
  ja: ["料理", "レシピ", "おすすめ", "教えて", "ください", "作り方", "の", "で", "を", "は", "が", "に", "分以内", "分で", "分", "材料", "今日", "夕食", "晩ご飯", "ランチ", "朝食", "何", "?", "？"],
  zh: ["菜", "菜谱", "食谱", "推荐", "请", "一下", "怎么", "什么", "的", "了", "用", "分钟内", "分钟", "食材", "今天", "晚饭", "午饭", "早餐", "?", "？"],
  es: ["un", "una", "el", "la", "los", "las", "de", "del", "para", "con", "en", "por", "me", "mi", "qué", "que", "cómo", "como", "puedo", "usar", "receta", "recetas",
    "plato", "platos", "comida", "cena", "almuerzo", "desayuno", "recomienda", "recomiéndame", "quiero", "hacer", "cocinar", "hoy", "minutos", "minuto", "min", "menos", "algo", "ingrediente", "ingredientes", "idea"],
  fr: ["un", "une", "le", "la", "les", "de", "du", "des", "pour", "avec", "en", "par", "moins", "je", "me", "mon", "quoi", "que", "comment", "puis", "utiliser", "recette",
    "recettes", "plat", "plats", "repas", "dîner", "diner", "déjeuner", "dejeuner", "propose", "veux", "faire", "cuisiner", "aujourd'hui", "minutes", "minute", "min", "quelque", "chose", "ingrédient", "ingrédients", "idée"],
  it: ["un", "uno", "una", "il", "lo", "la", "i", "gli", "le", "di", "del", "della", "per", "con", "in", "meno", "mi", "cosa", "che", "come", "posso", "usare", "ricetta",
    "ricette", "piatto", "piatti", "pasto", "cena", "pranzo", "colazione", "consiglia", "voglio", "fare", "cucinare", "oggi", "minuti", "minuto", "min", "qualcosa", "ingrediente", "ingredienti", "idea"],
  de: ["ein", "eine", "einen", "der", "die", "das", "den", "dem", "für", "fur", "mit", "in", "unter", "von", "ich", "mir", "mein", "was", "wie", "kann", "verwenden", "rezept",
    "rezepte", "gericht", "gerichte", "essen", "mahlzeit", "abendessen", "mittagessen", "frühstück", "empfiehl", "will", "möchte", "machen", "kochen", "heute", "minuten", "minute", "min", "etwas", "zutat", "zutaten", "idee"],
  pt: ["um", "uma", "o", "a", "os", "as", "de", "do", "da", "para", "com", "em", "por", "menos", "me", "meu", "que", "como", "posso", "usar", "receita", "receitas",
    "prato", "pratos", "refeição", "refeicao", "jantar", "almoço", "almoco", "café", "recomende", "quero", "fazer", "cozinhar", "hoje", "minutos", "minuto", "min", "algo", "ingrediente", "ingredientes", "ideia"],
  ru: ["для", "с", "в", "на", "из", "за", "мне", "я", "что", "как", "можно", "использовать", "рецепт", "рецепты", "блюдо", "блюда", "еда", "ужин", "обед", "завтрак",
    "посоветуй", "хочу", "сделать", "приготовить", "сегодня", "минут", "минуты", "мин", "что-нибудь", "ингредиент", "ингредиенты", "идея"],
  tr: ["bir", "için", "icin", "ile", "de", "da", "bana", "ben", "ne", "nasıl", "nasil", "kullan", "tarif", "tarifi", "tarifler", "yemek", "yemeği", "akşam", "öğle", "kahvaltı",
    "öner", "istiyorum", "yap", "pişir", "bugün", "dakika", "dk", "içinde", "malzeme", "malzemeler", "fikir"],
  th: ["อาหาร", "เมนู", "สูตร", "แนะนำ", "หน่อย", "ช่วย", "อะไร", "ยังไง", "อย่างไร", "ใช้", "นาที", "วัตถุดิบ", "วันนี้", "มื้อเย็น", "มื้อเที่ยง", "อาหารเช้า", "ค่ะ", "ครับ", "?"],
  "zh-Hant": ["菜", "食譜", "推薦", "請", "一下", "怎麼", "什麼", "的", "了", "用", "分鐘內", "分鐘", "食材", "今天", "晚餐", "午餐", "早餐", "?", "？"],
  hi: ["के", "की", "का", "लिए", "से", "में", "मुझे", "मैं", "क्या", "कैसे", "रेसिपी", "व्यंजन", "खाना", "डिनर", "लंच", "नाश्ता", "बताओ", "बताइए", "चाहिए",
    "बनाना", "बनाएं", "आज", "मिनट", "सामग्री", "आइडिया", "कुछ"],
  fil: ["ang", "ng", "sa", "para", "na", "ko", "ako", "mo", "ano", "paano", "recipe", "luto", "ulam", "pagkain", "hapunan", "tanghalian", "almusal",
    "magmungkahi", "gusto", "gumawa", "magluto", "ngayon", "minuto", "min", "sangkap", "ideya", "po"],
};

const NO_SPACE = new Set(["ja", "zh", "zh-Hant", "th"]);
const PUNCT = /[\s.,!?¿¡'"“”‘’()\[\]\-:;/。、，！？]/;

/** 지금 볼 언어들: 화면 언어 + 영어(한국어는 각 화면의 정규식이 본다) */
function langs(): string[] {
  const l = getLocale();
  return l === "ko" || l === "en" ? ["en"] : [l, "en"];
}

function contains(text: string, word: string, lang: string): boolean {
  if (NO_SPACE.has(lang) || !/^[\p{L}]/u.test(word)) return text.includes(word);
  let at = text.indexOf(word);
  while (at >= 0) {
    if (at === 0 || PUNCT.test(text[at - 1])) return true;
    at = text.indexOf(word, at + 1);
  }
  return false;
}

/** 이 말이 그 주제를 묻는가(화면 언어·영어 낱말) */
export function hasIntent(text: string, intent: ChatIntent): boolean {
  const said = text.toLocaleLowerCase();
  return langs().some((l) => (WORDS[l]?.[intent] ?? []).some((w) => contains(said, w, l)));
}

/** "15 minutes" · "15分" · "15 минут" … 의 숫자(한국어 "15분"도) */
export function minutesIn(text: string): number | null {
  const m = text.match(/(\d+)\s*(분|min|минут|мин|dakika|dk|分|นาที|मिनट|minuto)/i);
  return m ? Number(m[1]) : null;
}

/** 주제 낱말·군말을 빼고 남은 말(재료·요리 이름). 한국어 군말은 각 화면에서 따로 뺀다 */
export function stripIntentWords(text: string): string {
  let out = text;
  for (const l of langs()) {
    const intentWords = Object.values(WORDS[l] ?? {}).flat().sort((a, b) => b.length - a.length);
    const fillers = FILLERS[l] ?? [];
    if (NO_SPACE.has(l)) {
      for (const w of [...intentWords, ...fillers].sort((a, b) => b.length - a.length)) out = out.split(w).join(" ");
      continue;
    }
    // 여러 낱말로 된 말("instead of")은 먼저 통째로 뺀다
    const lower = () => out.toLocaleLowerCase();
    for (const w of intentWords.filter((x) => x.includes(" "))) {
      let at = lower().indexOf(w);
      while (at >= 0) {
        out = out.slice(0, at) + " " + out.slice(at + w.length);
        at = lower().indexOf(w);
      }
    }
    const stems = intentWords.filter((x) => !x.includes(" "));
    out = out
      .split(/\s+/)
      .filter((tok) => {
        const w = tok.toLocaleLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
        if (!w) return false;
        if (fillers.includes(w)) return false;
        if (/^\d+$/.test(w)) return false;
        return !stems.some((s) => w.startsWith(s));
      })
      .join(" ");
  }
  return out.replace(/[?？!.,~]/g, " ").replace(/\s+/g, " ").trim();
}
