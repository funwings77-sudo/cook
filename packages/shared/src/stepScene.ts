import type { Ingredient } from "./types";
import { ingredientEmoji } from "./dishArt";
import { localized } from "./i18n";

/**
 * 단계 그림(DESIGN §21): 단계 사진이 없는 레시피에서 완성 사진만 되풀이되지 않게, 단계 글(한국어)을 읽어
 * "무엇을 · 어떻게 · 얼마나"를 칸 그림으로 보여 준다. 사진을 지어내지 않는다 — 글에 있는 동작·재료·불·시간·온도만 그린다.
 * 웹·앱이 같은 규칙과 같은 그림(SVG 글자)을 쓴다. 재료 그림(이모지)은 화면이 spots 자리에 얹는다.
 */
export type StepAction =
  | "WASH" | "PEEL" | "TRIM" | "DRY" | "CUT" | "BLEND" | "MASH" | "MIX" | "KNEAD" | "SHAPE" | "MARINATE" | "SOAK" | "DRAIN" | "WAIT" | "COOL" | "FRIDGE"
  | "PREHEAT" | "OVEN" | "PAN" | "STIRFRY" | "FRY" | "HEAT" | "BOIL" | "BLANCH" | "SIMMER" | "STEAM" | "RICE" | "MICROWAVE" | "COOK"
  | "ADD" | "TOP" | "COAT" | "SPRINKLE" | "BRUSH" | "ROLL" | "FLIP" | "OFF" | "PLATE" | "PREP";

export interface SceneFood { index: number; name: string; amount?: string; emoji: string }
export interface ScenePanel {
  action: StepAction; art: SceneArt; foods: SceneFood[];
  /** 글에 재료가 없는 칸("노릇하게 구워요")에 그림으로만 얹는, 바로 앞에서 쓰던 재료 */
  carry: SceneFood[];
}
export interface StepScene {
  panels: ScenePanel[];
  /** 이 단계에서 쓰는 재료(재료 목록 순서의 index 포함, 겹치지 않게) */
  foods: SceneFood[];
  heat?: 1 | 2 | 3;
  temperature?: string;
  /** 글에 적힌 시간(초). 범위면 앞 숫자 · until 은 "…때까지" 같은 다 된 모습(한국어 원문 그대로) */
  time?: { from: number; to?: number; unit: "h" | "m" | "s" };
  until?: string;
}
export const SCENE_ARTS = [
  "tap", "peeler", "board", "blender", "masher", "whisk", "dough", "shape", "marinate", "soak", "sieve", "clock", "rack", "fridge", "oven", "pan", "stir", "fryer", "pot", "steamer",
  "cooker", "microwave", "pourBowl", "pourPan", "pourPot", "top", "stirPot", "flip", "off", "shaker", "brush", "plate", "tray",
] as const;
export type SceneArt = (typeof SCENE_ARTS)[number];

/** 동작 이름(한국어 = 번역 열쇠) */
export const STEP_ACTION_LABEL: Record<StepAction, string> = localized({
  WASH: "씻기", PEEL: "껍질 벗기기", TRIM: "손질하기", DRY: "말리기", CUT: "썰기", BLEND: "갈기", MASH: "으깨기", MIX: "섞기", KNEAD: "반죽하기", SHAPE: "모양 만들기", MARINATE: "재우기",
  SOAK: "물에 담그기", DRAIN: "물기 빼기", WAIT: "기다리기", COOL: "식히기", FRIDGE: "차갑게 두기", PREHEAT: "오븐 예열하기", OVEN: "오븐에 굽기", PAN: "팬에 굽기",
  STIRFRY: "볶기", FRY: "튀기기", HEAT: "팬 달구기", BOIL: "끓이기", BLANCH: "데치기", SIMMER: "졸이기", STEAM: "찌기", RICE: "밥 짓기", MICROWAVE: "전자레인지",
  COOK: "익히기", ADD: "넣기", TOP: "올리기", COAT: "골고루 묻히기", ROLL: "밀어 펴기", FLIP: "뒤집기", OFF: "불 끄기", SPRINKLE: "뿌리기", BRUSH: "바르기", PLATE: "담기", PREP: "준비하기",
} as const);

const ART: Record<StepAction, SceneArt> = {
  WASH: "tap", PEEL: "peeler", TRIM: "board", DRY: "rack", CUT: "board", BLEND: "blender", MASH: "masher", MIX: "whisk", KNEAD: "dough", SHAPE: "shape", MARINATE: "marinate", SOAK: "soak",
  DRAIN: "sieve", WAIT: "clock", COOL: "rack", FRIDGE: "fridge", PREHEAT: "oven", OVEN: "oven", PAN: "pan", STIRFRY: "stir", FRY: "fryer", HEAT: "pan", BOIL: "pot",
  BLANCH: "pot", SIMMER: "pot", STEAM: "steamer", RICE: "cooker", MICROWAVE: "microwave", COOK: "pan", ADD: "pourBowl", TOP: "top", COAT: "pourBowl", ROLL: "dough", FLIP: "flip", OFF: "off", SPRINKLE: "shaker", BRUSH: "brush", PLATE: "plate", PREP: "tray",
};

// 동사 줄기 → 동작. '썬 양파'·'볶은 고기'처럼 이미 끝난 꾸밈말은 넣지 않고, '썬 뒤/후/다음'만 넣는다.
const RULES: [StepAction, RegExp][] = [
  ["WASH", /씻(?!은 (?!뒤|후|다음))|헹(?:구|궈|군다)/g],
  ["PEEL", /(?:껍질|껍데기|꼭지|씨)[을를과은는]?\s?(?:모두 |살살 |얇게 )?(?:벗기|벗겨|벗긴다|까|제거하|제거해|깎)|벗(?:기고|겨|긴다|기거)|깎(?:아|고|는다)/g],
  ["CUT", /썰(?!린)|썬(?=다| ?뒤| ?후| ?다음)|자르|잘라(?!진)|자른(?=다| ?뒤| ?후)|저(?:며|민다|미고)|채 ?(?:치|쳐|친다)|토막 ?(?:내|낸다|치|쳐)|칼집|다지(?!기)|다져|다진(?=다| ?뒤| ?후)|[0-9]등분(?:하|해|한다)|찢(?:어|고|는다)|쪼개|쪼갠다/g],
  ["TRIM", /손질(?!한 (?!뒤|후|다음))|다듬|(?<![가-힣])떼(?:고|어|낸|내)|내장을|씨[를을] ?(?:빼|뺀|발라)|(?<![가-힣])가른(?=다| ?뒤)|갈라|파내|파낸|정리하/g],
  ["DRY", /말(?:린다|려(?! ?(?:둔|놓은)))|말린(?= ?뒤| ?후)/g],
  ["BLEND", /믹서|블렌더|푸드 ?프로세서|핸드 ?블렌|(?<!번)갈아(?!입)|(?<!번)갈고|(?<![가-힣])간다(?=\.|$|\()|곱게 간(?= ?뒤| ?후)|강판|채칼에/g],
  ["MASH", /으깨|으깬(?=다| ?뒤| ?후)|빻|찧/g],
  ["KNEAD", /치대|치댄다|주무(?:르|른)(?!고 씻|며 씻)|주물러(?! ?(?:가며 ?)?(?:씻|헹|빨))|반죽(?:하고|해|한다|하며)|한 덩어리로/g],
  ["ROLL", /밀대|(?<![가-힣])밀(?:어|고|면)|(?<![가-힣])민(?=다| ?뒤)|납작하게|눌러 ?(?:펴|편)/g],
  ["SHAPE", /빚(?!은 (?!뒤|후))|모양(?:을|으로)? ?(?:만들|빚|잡)|동그랗게|둥글(?:게|려)|돌돌|말아|만다(?=\.|$)|(?:속|소)[을를에]? ?[^.]{0,14}(?:채우|채워)|감싸|감싼다|싸서|싸요|꽂|꿰|찍어 ?내|접(?:어|고|는다)|나(?:눠|누|눈다)|뭉(?:치|쳐|친다)|(?<![가-힣])눌러|(?<![가-힣])누르|모양을/g],
  ["MARINATE", /재우|재워|재운(?=다| ?뒤| ?후)|재(?:어 둔|어 두)|절이|절여(?!진|지)|절인(?=다| ?뒤| ?후)|밑간(?!한 (?!뒤|후|다음))/g],
  ["SOAK", /불리|불려(?! ?(?:둔|놓은))|불린(?=다| ?뒤| ?후)|담(?:그|가|근(?=다| ?뒤| ?후))|우려|우린(?=다| ?뒤| ?후)/g],
  ["DRAIN", /물기[를을]? ?(?:잘 |꼭 |완전히 )?(?:빼|뺀(?=다| ?뒤| ?후)|짜|짠(?=다| ?뒤)|제거|닦|털)|체에|체로|(?:핏물|수분|국물|즙|물기?|간수)[를을]? ?[^. ]{0,5} ?(?:빼|뺀다|따라 ?내|제거|닦)|(?<![가-힣])닦|꼭 짜|꼭 짠다|털어|건(?:지|져)|거르|걸러|거른다/g],
  ["PREHEAT", /(?:오븐|에어 ?프라이어)[을를] ?[^.,]{0,18}(?:데우|데워|달구|달궈|예열|켜)|예열/g],
  ["MICROWAVE", /전자 ?레인지|(?<![가-힣])렌지(?:에|로)(?=[^.]{0,14}돌)/g],
  ["OVEN", /오븐|에어 ?프라이|굽|구워(?! ?(?:둔|놓은))|구운(?= ?뒤| ?후)/g],
  ["FRY", /튀(?:기(?!지)|겨|긴(?=다| ?뒤| ?후))/g],
  ["STIRFRY", /볶(?!은|음)|볶은(?= ?뒤| ?후| ?다음)/g],
  ["PAN", /부(?:치(?!지)|쳐|친(?=다| ?뒤))|(?<![가-힣])지(?:지(?!기)|져|진다)|(?:노릇|갈색)[^.]{0,8}(?:지지|지져|굽|구워)/g],
  ["OFF", /불에서 ?내(?:리|려|린)|불을 ?(?:끄|꺼|끈)|불 ?끄/g],
  ["FLIP", /뒤집/g],
  ["BLANCH", /데(?:치|쳐(?! ?(?:둔|놓은))|친(?=다| ?뒤| ?후))/g],
  ["SIMMER", /졸(?:이|여|아들|인(?=다| ?뒤| ?후))|조(?:리(?!대|개|기|법|고)|려|린다)|자작/g],
  ["STEAM", /찜기|찜통|찜솥|찌(?:고|면|기|듯)|쪄|찐(?=다| ?뒤| ?후)|김이 오른|중탕/g],
  ["RICE", /밥을? ?(?:짓|지어|지은(?=다| ?뒤)|안치)|안(?:치|쳐)|밥솥/g],
  ["BOIL", /끓(?!인|는|은)|끓인(?=다| ?뒤| ?후)|끓는(?=다)|삶(?!은)|삶은(?= ?뒤| ?후)|달이|달인다|달여/g],
  ["HEAT", /불에 ?(?:올|얹)|불을 ?켜|달구|달궈|달군(?=다| ?뒤| ?후)|녹이|녹여|데우|데워|데운(?=다| ?뒤)/g],
  ["COOK", /익히|익혀|익힌(?=다| ?뒤| ?후)|뜸/g],
  ["FRIDGE", /냉장|냉동(?:실|고|해|하|칸)|차갑게|얼(?:리|려|린다)|얼음 위/g],
  ["COOL", /식(?:히|혀|힌(?=다| ?뒤| ?후))|한 김/g],
  ["WAIT", /휴지|발효|숙성|부풀|쉬게|그대로 (?:둬|두|둔)|실온에|상온에|따뜻한 곳|(?:시간|분|하룻밤|동안)[^.,]{0,8}(?:둬요|두어요|둔다|놔둬|놓아)|재어/g],
  ["MIX", /섞(?!은|이)|비벼(?! ?(?:씻|껍질|벗|빤|빨))|비비(?:고|며|면서|는다|기(?!밥))|섞은(?= ?뒤| ?후| ?다음)|버무(?!린)|버무린(?=다| ?뒤)|무(?:치고|쳐|친다)|(?<![가-힣])저(?:어|으|은(?=다| ?뒤))|젓(?:고|는다|지|기)|휘(?:저|젓)|휘핑|거품(?:을|기)|풀(?:어|고)(?! ?(?:둔|놓은))|푼(?=다| ?뒤)|개(?:어|고)(?=요|서| |$)|간(?:을|은)? ?(?:해|한다|하|맞)|(?:양념장|양념|소스|드레싱|시럽|단촛물)[을를]? ?(?:만들|만든다)|흔들|양념(?:하|해|한)/g],
  ["SPRINKLE", /뿌(?:리|려|린(?=다| ?뒤))|솔솔/g],
  ["COAT", /입(?:히|혀|힌(?=다| ?뒤))|묻(?:히|혀|힌(?=다| ?뒤))|굴(?:려|리|린다)/g],
  ["BRUSH", /(?<!뼈를 |뼈 |살을 |살 )바르|(?<!뼈를 |뼈 |살을 |살 )발라(?! ?내| ?낸)|바른(?=다| ?뒤)|칠(?:하|해|한다)|끼얹/g],
  ["PLATE", /(?:그릇|접시|잔|컵|도시락|유리병|병)(?:에|마다)[^.]{0,24}?(?:담|놓|올|붓|부어|나눠)|곁들(?!임)|(?<!(?:떼어|씻어|걸러|건져|벗겨|발라|도려|잘라|덜어|밀어|닦아|긁어|골라|털어|뽑아|베어|삶아|데쳐|파|짜|빼|찍어|갈라|말아|구워|볶아|튀겨|끓여|쪄|뜯어|걷어|우려|받쳐|펴|만들어|풀어|따라|뜯|꺼|빚어) ?)(?<!(?:육수|국물|즙|맛|향|거품|모양|칼집|구멍|소리|색|윤기|기름|물|홈|틈|단맛|감칠맛|진액)(?: ?[\d/.~]+[가-힣a-zA-Z]*)?(?:[를을도]|이)? ?(?:충분히 |살짝 |잘 |진하게 )?)(?:내요|낸다(?=\.|$))|(?:상|식탁)에 ?(?:내|올)|완성|먹어요|먹는다/g],
  ["TOP", /얹|(?<!불에 )올(?:려|리고|린(?=다| ?뒤))|(?<![가-힣])놓(?:고|아|는다)|쌓|깔(?:아|고|아요)|펴(?:요|서|고|준다)|펼|장식|두른다/g],
  ["ADD", /넣(?!은)|넣은(?= ?뒤| ?후| ?다음)|붓|부어|부은(?=다| ?뒤)|더해|더한다|두르(?!고 |ㄴ)|둘러|채우|채워|옮(?:겨|기)|합(?:쳐|치)|타서|보충|떨어뜨|섞어 넣|담(?:아|고|는다)/g],
];
/** 세 칸을 넘을 때 남길 차례(큰 것이 남는다) */
const WEIGHT: Partial<Record<StepAction, number>> = { ADD: 1, TOP: 2, HEAT: 2, DRAIN: 3, PLATE: 3, WASH: 4, SPRINKLE: 4, PEEL: 4, TRIM: 4, MIX: 5 };
const HOT = new Set<StepAction>(["PAN", "STIRFRY", "HEAT", "COOK", "FRY"]);
const WET = new Set<StepAction>(["BOIL", "BLANCH", "SIMMER", "STEAM"]);
/** 불 위의 같은 그릇에서 이어지는 동작 — 앞의 약한 동작은 뒤의 것에 합친다 */
const ABSORB: Partial<Record<StepAction, StepAction[]>> = { MIX: ["STIRFRY"], SPRINKLE: ["STIRFRY", "BOIL", "SIMMER"], HEAT: ["BOIL", "SIMMER", "STEAM", "BLANCH", "MIX", "STIRFRY", "PAN", "FRY", "COOK"], COOK: ["OVEN", "PAN", "STEAM", "BOIL", "STIRFRY", "MICROWAVE", "SIMMER"] };

// ---- 재료 찾기 ----
const AFTER = "(?:을|를|과|와|에|은|는|이|가|도|로|으로|의|랑|만|까지|부터|이나|나|씩|즙을?)?(?![가-힣])";
/** 재료 이름 끝말만 글에 나와도 알아보는 것(새송이버섯 → 버섯). 뜻이 갈리는 말은 넣지 않는다 */
const HEADS = ["버섯", "닭고기", "소고기", "쇠고기", "돼지고기", "고기", "간장", "식초", "설탕", "소금", "후추", "고추", "치즈", "밀가루", "버터", "우유", "달걀", "마늘", "양파", "대파", "생크림", "국수", "면", "새우", "두부", "감자", "토마토", "올리브유", "육수", "전분", "이스트", "파슬리", "초콜릿", "콩", "쌀", "밥", "생선"];
const SAME: [RegExp, string][] = [
  [/계란|달걀/, "(?:(?:계란|달걀)? ?(?:노른자|흰자)|계란물?|달걀물?)"], [/식용유|올리브유|카놀라유|포도씨유|콩기름|올리브 ?오일/, "(?:식용유|올리브유|기름|오일)"], [/소고기|쇠고기/, "(?:소고기|쇠고기|고기)"],
  [/돼지|삼겹|목살/, "(?:돼지고기|고기)"], [/^닭(?!.*(?:육수|국물|스톡))|닭(?:고기|가슴|다리|안심|날개|봉)/, "(?:닭고기|닭)"], [/커민|쿠민/, "(?:커민|쿠민)(?: ?(?:가루|파우더))?"], [/녹말|전분/, "(?:물녹말|녹말물|전분물|녹말가루|전분가루|녹말|전분)"], [/후추|후춧/, "(?:후추|후춧가루)"], [/고춧가루|고추가루/, "(?:고춧가루|고추가루)"], [/^(?:대파|쪽파|실파)$/, "(?:대파|쪽파|실파|파)"],
  [/스파게티|파스타|펜네|마카로니|라자냐/, "(?:파스타|면|스파게티)"], [/다시마/, "다시마"], [/미소$/, "(?:미소|된장)"], [/^(?:우육|돈육|계육)/, "고기"], [/밀가루|중력분|박력분|강력분/, "(?:밀가루|가루 재료)"],
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TAIL_SKIP = /^(?:가루|분말|조각|잎|것|소스|즙|기름|오일|껍질|줄기|뿌리|가슴살|파우더|페이스트|물|국물|믹스|크림|시럽|반죽|재료|고명|양념|토핑|적당량|약간|씨|씨앗|살|알)$/;
const cache = new Map<string, { exact: RegExp; any: RegExp } | null>();
/** 재료 이름 → 글에서 찾는 식. exact 는 온 이름, any 는 끝말 · 같은 말까지("씨 없는 건포도" → 건포도, "청피망" → 피망) */
export function foodPatterns(raw: string): { exact: RegExp; any: RegExp } | null {
  const had = cache.get(raw);
  if (had !== undefined) return had;
  const name = raw.replace(/\([^)]*\)|\[[^\]]*\]/g, "").replace(/^(?:다진|썬|간|삶은|불린|마른|말린|건|생|볶은|통|채 ?썬|으깬|녹인|저염|무염|신선한|냉동)\s+/, "").replace(/^다진(?=[가-힣]{1,3}$)/, "").trim();
  let out: { exact: RegExp; any: RegExp } | null = null;
  if (/[가-힣]/.test(name)) {
    const full = /^[가-힣]{4,}$/.test(name) ? [...name].join("\\s?") : esc(name).replace(/\s+/g, "\\s*");
    const alts = [full];
    for (const h of HEADS) if (name.length > h.length && name.endsWith(h)) { alts.push(h); break; }
    const ws = name.split(/\s+/), tail = ws[ws.length - 1];
    if (ws.length > 1 && tail.length > 1 && !TAIL_SKIP.test(tail)) alts.push(esc(tail));
    if (/ ?(?:가루|파우더)$/.test(name)) { const b = name.replace(/ ?(?:가루|파우더)$/, "").split(/\s+/).pop()!; if (b.length > 1 && !/^(?:밀|쌀|콩|찹쌀|멥쌀|감자|옥수수|아몬드|메밀|통밀|빵|고추|고춧|마늘|양파|생강|녹차|코코넛)$/.test(b)) alts.push(esc(b)); }
    if (/^(?:청|홍|생|햇|풋|적|깐)[가-힣]{2,}$/.test(tail)) alts.push(esc(tail.slice(1)));
    for (const [re, a] of SAME) if (re.test(name)) alts.push(a);
    // 다진 마늘 · 후춧가루는 글의 통마늘 · 통후추가 아니다
    const whole = /^다진|가루$|^후추$/.test(raw.replace(/\([^)]*\)/g, "").trim());
    const mk = (x: string[]) => new RegExp(`(?<![가-힣])(?:다진|채썬|썬|${whole ? "" : "통|"}생|마른|건|갈은)?(?:${x.join("|")})${AFTER}`, "g");
    out = { exact: mk([full]), any: mk([...new Set(alts)]) };
  }
  cache.set(raw, out);
  return out;
}
export const foodPattern = (raw: string): RegExp | null => foodPatterns(raw)?.any ?? null;

export const toFood = (g: Pick<Ingredient, "name" | "household">, index: number): SceneFood =>
  ({ index, name: g.name.replace(/\s*\([^)]*\)/g, "").trim() || g.name, amount: g.household || undefined, emoji: ingredientEmoji(g.name) });

export interface Hit { at: number; end: number; action: StepAction }
export function actionsOf(text: string): Hit[] {
  const hits: Hit[] = [];
  const mortar = /절구/.test(text);
  for (const [action, re] of RULES) for (const m of text.matchAll(re)) {
    const end = m.index + m[0].length;
    const rest = text.slice(end, end + 8);
    if (/^[가-힣]{0,2}지 (?:말|않|못)/.test(rest)) continue; // 하지 않기
    if (/^[가-힣]?(?: ?(?:둔|놓은|두었던|놓았던|낸)) /.test(rest) && !/^[가-힣]? ?(?:둔|놓은)다/.test(rest)) continue; // 앞 단계에서 끝난 것
    hits.push({ at: m.index, end, action: mortar && action === "BLEND" ? "MASH" : action });
  }
  hits.sort((a, b) => a.at - b.at || b.end - a.end);
  // 같은 자리에서 두 규칙이 겹치면 먼저 시작한 긴 것만
  const out: Hit[] = [];
  for (const h of hits) if (!out.length || h.at >= out[out.length - 1].end) out.push(h);
  return out;
}

/** 섞는 일이 아니라 간만 맞추는 글 */
export const isTaste = (s: string) => /간[을은]? ?(?:해|한다|하|맞)|입맛/.test(s) && !/섞|버무|저어|젓|무[치쳐]|양념장|휘/.test(s);

/** 단계 글(한국어)과 재료 목록 → 칸 그림. previous: 앞 단계 글(‘넣기’를 냄비·팬 가운데 어디에 넣는지 이어받는다) */
export function stepScene(text: string, ingredients: Pick<Ingredient, "name" | "household">[] = [], previous: string[] = []): StepScene {
  const src = text.replace(/\s+/g, " ");
  const oven = /오븐|에어 ?프라이/.test(src) || (!/팬|석쇠|그릴|프라이/.test(src) && /오븐|에어 ?프라이/.test(previous.slice(-1)[0] ?? ""));
  let hits = actionsOf(src).map((h) => (h.action === "OVEN" && !oven ? { ...h, action: "PAN" as StepAction } : h));
  // '오븐'이라는 낱말만 있고 굽는 말이 없으면(꺼내기) 굽기 칸을 만들지 않는다
  if (hits.some((h) => h.action === "OVEN") && /오븐에서 (?:꺼내|빼)/.test(src) && !/굽|구워|구운/.test(src)) hits = hits.filter((h) => h.action !== "OVEN");
  if (hits.some((h) => h.action === "PREHEAT")) hits = hits.filter((h) => h.action !== "OVEN" || /굽|구워/.test(src));

  // 재료: 글에 나온 자리
  const found: { at: number; food: SceneFood }[] = [];
  // 온 이름이 맞는 재료가 먼저, 다음에 끝말. 같은 끝말을 쓰는 재료(청피망 · 홍피망 → "피망")는 함께 잡는다
  const taken: { s: number; e: number; loose: boolean }[] = [];
  const order = ingredients.map((g, index) => ({ g, index })).sort((a, b) => b.g.name.length - a.g.name.length);
  const got = new Set<number>();
  for (const loose of [false, true]) for (const { g, index } of order) {
    if (got.has(index)) continue;
    const re = foodPatterns(g.name)?.[loose ? "any" : "exact"];
    if (!re) continue;
    for (const m of src.matchAll(re)) {
      const s = m.index, e = s + m[0].length;
      if (taken.some((x) => s < x.e && e > x.s && !(loose && x.loose && x.s === s && x.e === e))) continue;
      taken.push({ s, e, loose });
      got.add(index);
      found.push({ at: s, food: toFood(g, index) });
      break;
    }
  }
  const every = src.match(/(?:모든|전체) ?재료|재료(?:를|는)? ?(?:모두|전부|다 )|(나머지|남은) ?(?:모든 )?재료/);
  if (every && ingredients.length) {
    const past = every[1] ? previous.join(" ") : "";
    ingredients.forEach((g, index) => {
      if (found.some((f) => f.food.index === index) || (past && foodPattern(g.name)?.test(past))) return;
      found.push({ at: every.index!, food: toFood(g, index) });
    });
  }
  found.sort((a, b) => a.at - b.at);

  // 동작마다 앞 동작 뒤부터 그 동작까지의 재료를 붙인다
  type Draft = { action: StepAction; foods: SceneFood[] };
  let list: Draft[] = [];
  let from = 0;
  for (const h of hits) {
    list.push({ action: h.action, foods: found.filter((f) => f.at >= from && f.at < h.end).map((f) => f.food) });
    from = h.end;
  }
  if (list.length) list[list.length - 1].foods.push(...found.filter((f) => f.at >= from).map((f) => f.food));
  else list = [{ action: "PREP", foods: found.map((f) => f.food) }];
  // 합치기: 같은 동작이 이어지면 하나로, 약한 동작은 바로 뒤의 큰 동작으로
  for (let i = 0; i < list.length - 1; ) {
    const a = list[i], b = list[i + 1], into = ABSORB[a.action];
    if (a.action === b.action || into?.includes(b.action) || (a.action === "ADD" && b.action !== "PLATE" && b.action !== "DRAIN")) {
      b.foods = [...a.foods, ...b.foods]; list.splice(i, 1); if (i) i--;
    } else i++;
  }
  // 냉장고·양념 재우기 뒤의 '그대로 둬요'는 같은 칸
  list = list.filter((d, i) => {
    const prev = list[i - 1];
    if (prev && ["WAIT", "COOL", "ADD", "TOP"].includes(d.action) && ["FRIDGE", "MARINATE", "SOAK", "COOL"].includes(prev.action) && !d.foods.length) return false;
    return true;
  });
  while (list.length > 3) {
    let k = 0;
    list.forEach((d, i) => { if ((WEIGHT[d.action] ?? 6) < (WEIGHT[list[k].action] ?? 6)) k = i; });
    const [gone] = list.splice(k, 1);
    const next = list[Math.min(k, list.length - 1)];
    next.foods = [...gone.foods, ...next.foods];
  }

  // 불 위에 있던 그릇을 이어받는다. 다른 그릇으로 옮기거나 불을 끄면 거기서 끊긴다
  let before: Hit[] | undefined;
  for (const p of [...previous].reverse()) {
    if (/(?<![가-힣])볼에|그릇에|접시에|건져|건지|꺼내|불을 ?(?:끄|꺼|끈)|불에서 ?내|식혀|식히|식힌/.test(p)) break;
    const h = actionsOf(p).map((x) => (x.action === "OVEN" && !/오븐|에어 ?프라이/.test(p) ? { ...x, action: "PAN" as StepAction } : x));
    if (h.some((x) => HOT.has(x.action) || WET.has(x.action))) { before = h; break; }
  }
  const lastHot = before?.filter((x) => HOT.has(x.action) || WET.has(x.action)).pop();
  // 앞 화면에서 이름으로 부른 그릇(가장 가까운 것)이 동작으로 짐작한 것보다 먼저다
  const called = [...previous].reverse().map((p) => (/냄비(?! ?받침)|솥/.test(p) ? "pourPot" : /프라이팬|(?<![가-힣])팬|웍/.test(p) ? "pourPan" : undefined)).find(Boolean) as SceneArt | undefined;
  const vessel: SceneArt = /냄비|솥|국물|육수(?! ?(?:큐브|가루))/.test(src) ? "pourPot" : /팬|웍/.test(src) ? "pourPan" : /볼에|그릇에/.test(src) ? "pourBowl" : lastHot && called ? called : lastHot ? (WET.has(lastHot.action) ? "pourPot" : "pourPan") : "pourBowl";
  let carry: SceneFood[] = [];
  for (let k = previous.length - 1; k >= 0 && k >= previous.length - 3 && !carry.length && !found.length; k--)
    carry = ingredients.map((g, index) => ({ g, index })).filter(({ g }) => foodPattern(g.name)?.test(previous[k])).map(({ g, index }) => toFood(g, index));
  const heatNow = /불(?:에|을|로)|끓/.test(src) || list.some((d) => HOT.has(d.action) || WET.has(d.action));
  const panels = list.map((d, i): ScenePanel => {
    const seen = new Set<number>();
    const foods = d.foods.filter((f) => !seen.has(f.index) && !!seen.add(f.index));
    const prev = i ? list[i - 1].action : undefined;
    const hotNow = heatNow || (!!lastHot && (!foods.length || /넣/.test(src)) && !/소스|양념장|드레싱|반죽/.test(src)) || (prev && (HOT.has(prev) || WET.has(prev)));
    const boiling = vessel === "pourPot";
    const art: SceneArt = d.action === "BLEND" && /강판|채칼/.test(src) ? "peeler"
      : d.action === "MIX" && isTaste(src) ? (/팬|웍/.test(src) || vessel === "pourPan" ? "stir" : boiling ? "stirPot" : "shaker")
      : d.action === "MIX" ? (hotNow && vessel === "pourPot" ? "stirPot" : hotNow && vessel === "pourPan" ? "stir" : "whisk")
      : d.action === "HEAT" && /냄비|솥/.test(src) ? "pot" : d.action === "ADD" ? (prev && HOT.has(prev) ? "pourPan" : prev && WET.has(prev) ? "pourPot" : vessel) : d.action === "COOK" && (boiling || (called === "pourPot" && !/팬|웍/.test(src))) ? "pot" : ART[d.action];
    if (foods.length) carry = foods;
    return { action: d.action, art, foods, carry: foods.length || d.action === "PREHEAT" || d.action === "OFF" ? [] : carry };
  });
  const all = new Set<number>();
  const foods = found.map((f) => f.food).filter((f) => !all.has(f.index) && !!all.add(f.index));

  // 글에 적힌 불이 먼저다("중불에서 뭉근히"는 중불). 둘 이상이면 먼저 나온 것
  const said = src.match(/(센 ?불|강불|강한 불)|(중(?:간|약|강)? ?불)|(약(?:한)? ?불)/);
  const heat = said ? (said[1] ? 3 : said[2] ? 2 : 1) : /뭉근|불을 (?:약하게|줄)/.test(src) ? 1 : undefined;
  const temp = src.match(/(\d{2,3})(?:\s*[~–-]\s*\d{2,3})?\s*(?:°C|℃|도(?=로|에서|의 오븐))/);
  const tm = src.match(/(\d+)(?:\s*[~–-]\s*(\d+))?\s*(시간|분|초)(?![가-힣]*의 )/);
  const until = doneness(src);
  return {
    panels, foods, heat,
    temperature: temp ? `${temp[1]}°C` : undefined,
    time: tm ? { from: +tm[1], to: tm[2] ? +tm[2] : undefined, unit: tm[3] === "시간" ? "h" : tm[3] === "분" ? "m" : "s" } : undefined,
    until,
  };
}

/** "양파가 투명해질 때까지"처럼 다 된 모습만 짧게(앞의 다른 동작은 잘라 낸다) */
function doneness(src: string): string | undefined {
  const words = src.match(/([^.,;·()]*?때까지)/)?.[1].trim().split(" ");
  if (!words || words.length < 2) return undefined;
  const from = words.findLastIndex((w) => /[0-9](?:시간|분|초)$/.test(w));
  if (from >= 0 && from < words.length - 2) words.splice(0, from + 1);
  const out = words.slice(-2);
  if (/^(?:쓸|먹을|낼|사용할)$/.test(out[0])) return undefined;
  for (let i = words.length - 3; i >= 0 && out.length < 5; i--) {
    if (/(?:[고서며면어아를을]|불에서?|채)$/.test(words[i]) && !/않고$/.test(words[i])) break;
    out.unshift(words[i]);
  }
  return out.join(" ");
}

// ---- 그림(200×200) ----
const W = "#ffffff", K = "#4a3524", ST = "#c9ced3", SD = "#8f979e", WD = "#d9a566", WE = "#b97f3f", BL = "#a8d8f0", RD = "#e4572e", OR = "#ffb020";
const el = (tag: string, a: Record<string, string | number>) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`;
const p = (d: string, fill: string, extra: Record<string, string | number> = {}) => el("path", { d, fill, ...extra });
const line = (d: string, stroke: string, w = 5) => el("path", { d, fill: "none", stroke, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round" });
const oval = (cx: number, cy: number, rx: number, ry: number, fill: string) => el("ellipse", { cx, cy, rx, ry, fill });
const box = (x: number, y: number, width: number, height: number, rx: number, fill: string) => el("rect", { x, y, width, height, rx, fill });
const flame = (x: number, y: number, s = 1) => p(`M${x} ${y - 22 * s}c${10 * s} ${10 * s} ${12 * s} ${15 * s} ${8 * s} ${22 * s}a${9 * s} ${9 * s} 0 0 1 ${-17 * s} 0c${-3 * s} ${-8 * s} ${5 * s} ${-12 * s} ${9 * s} ${-22 * s}z`, RD) + p(`M${x} ${y - 9 * s}c${5 * s} ${5 * s} ${5 * s} ${8 * s} ${2 * s} ${11 * s}h${-6 * s}c${-3 * s} ${-3 * s} 0 ${-7 * s} ${4 * s} ${-11 * s}z`, OR);
const flames = (n: 1 | 2 | 3) => { const xs = n === 1 ? [100] : n === 2 ? [80, 120] : [66, 100, 134]; return box(52, 186, 96, 6, 3, SD) + xs.map((x) => flame(x, 182, n === 1 ? 0.85 : 1)).join(""); };
const steam = (x: number, y: number) => line(`M${x} ${y}q-8 -10 0 -19t0 -19`, "#b9c4cc", 5);
const arrow = (d: string, x: number, y: number, r: number) => line(d, RD, 6) + `<g transform="translate(${x} ${y}) rotate(${r})">${p("M0 -10L13 0L0 10z", RD)}</g>`;
const fry = (inside: string) => oval(94, 142, 74, 22, "#33383d") + oval(94, 136, 74, 21, "#5b6268") + oval(94, 136, 62, 16, inside) + p("M164 128l32 -9q6 0 4 8l-34 12z", "#33383d");
const potBack = (water: string) => box(38, 92, 124, 78, 16, SD) + box(22, 104, 20, 12, 6, K) + box(158, 104, 20, 12, 6, K) + oval(100, 94, 62, 18, ST) + oval(100, 96, 54, 14, water);
const bowl = (inside: string, c = "#7fb7d6", d = "#5e9abb") => p("M30 104h140q-4 66 -48 72h-44q-44 -6 -48 -72z", c) + p("M140 104h30q-4 66 -48 72q20 -20 18 -72z", d) + oval(100, 104, 70, 20, W) + oval(100, 105, 62, 16, inside);
const down = (y: number) => arrow(`M100 ${y}v22`, 100, y + 24, 90);
const dial = (cx: number, cy: number, r: number) => oval(cx, cy, r, r, K) + oval(cx, cy, r - 7, r - 7, W) + line(`M${cx} ${cy}V${cy - r * 0.55}M${cx} ${cy}L${cx + r * 0.38} ${cy + r * 0.2}`, RD, 6) + [0, 90, 180, 270].map((a) => `<g transform="rotate(${a} ${cx} ${cy})">${line(`M${cx} ${cy - r + 12}v5`, K, 4)}</g>`).join("");

/** 그림 → SVG 안쪽 글자. heat: 불꽃 수 */
const DRAW: Record<SceneArt, (heat: 1 | 2 | 3) => string> = {
  tap: () => p("M58 20h54q22 0 22 24v14h-24v-10q0 -6 -8 -6h-44z", SD) + box(66, 10, 30, 12, 5, K) + p("M112 58h20v60h-20z", BL) + bowl(BL) + line("M62 92l-10 -9M150 92l10 -9", "#6fb8dc", 5),
  peeler: () => box(20, 142, 160, 24, 10, WD) + box(20, 158, 160, 10, 5, WE) + `<g transform="rotate(35 140 60)">${box(130, 14, 18, 56, 9, RD) + line("M126 74h26v18h-26z", SD, 5)}</g>` + line("M118 112q16 -4 22 10t16 4", "#8bbf5a", 7),
  board: () => box(14, 132, 172, 30, 12, WD) + box(14, 152, 172, 12, 6, WE) + `<g transform="rotate(12 140 70)">${p("M128 40h26v78q-26 -6 -26 -40z", ST) + p("M146 40h8v78q-6 -2 -8 -5z", W) + box(130, 2, 22, 42, 9, K)}</g>` + line("M108 124v10M98 124v10", RD, 4),
  blender: () => box(62, 148, 76, 34, 10, K) + oval(100, 165, 8, 8, OR) + p("M56 44h88l-12 104h-64z", "#d8eef8") + p("M62 92h76l-6 56h-64z", "#f3c98b") + box(52, 32, 96, 14, 6, K) + line("M84 138l16 -8l16 8", SD, 6) + arrow("M72 66q28 -20 54 0", 128, 67, 50),
  masher: () => bowl("#f6dfa8", "#e9a15b", "#cf8540") + `<g transform="rotate(14 132 60)">${box(126, 6, 14, 60, 7, K) + line("M112 72h42M112 72v18h42v-18M126 72v18M140 72v18", SD, 5)}</g>`,
  whisk: () => bowl("#fdeec6") + `<g transform="rotate(22 142 56)">${box(136, 0, 13, 46, 6, K) + line("M142 46q-22 26 0 54q22 -28 0 -54M142 46v54", SD, 4)}</g>` + arrow("M52 74q30 -28 62 -8", 114, 67, 40),
  dough: () => box(10, 158, 180, 14, 7, WE) + p("M32 158q-4 -52 40 -54q30 -14 56 2q42 4 40 52z", "#f7dfb0") + p("M52 138q12 -18 32 -14", "none", { stroke: W, "stroke-width": 5, "stroke-linecap": "round" }) + `<g transform="rotate(-10 100 70)">${box(44, 54, 112, 30, 13, WD) + box(20, 62, 26, 14, 7, WE) + box(154, 62, 26, 14, 7, WE)}</g>` + arrow("M74 30h48", 124, 30, 0),
  shape: () => box(10, 158, 180, 14, 7, WE) + oval(52, 138, 26, 20, "#f7dfb0") + oval(100, 138, 26, 20, "#f3cf92") + oval(148, 138, 26, 20, "#f7dfb0") + arrow("M66 58a36 26 0 1 1 26 22", 90, 81, 175),
  marinate: () => bowl("#a8622f", "#c98a4b", "#a96d33") + p("M34 94q66 -34 132 0", "none", { stroke: "#9ccfe6", "stroke-width": 7, "stroke-linecap": "round" }) + dial(156, 42, 30),
  soak: () => bowl(BL) + line("M60 104q10 -7 20 0t20 0t20 0t20 0", W, 4) + p("M100 20q18 24 18 36a18 18 0 0 1 -36 0q0 -12 18 -36z", "#6fb8dc"),
  sieve: () => p("M24 66h128q-4 52 -64 52t-64 -52z", ST) + line("M44 78l64 34M72 72l52 32M64 112l52 -40M42 96l34 -26", SD, 3) + box(20, 60, 136, 10, 5, SD) + box(150, 58, 46, 13, 6, K) + [64, 88, 112].map((x) => line(`M${x} 128v12M${x} 152v10`, "#6fb8dc", 6)).join("") + oval(88, 180, 62, 9, BL),
  clock: () => dial(100, 94, 72) + box(62, 170, 76, 10, 5, WD),
  rack: () => box(18, 146, 164, 8, 4, SD) + [38, 70, 102, 134, 162].map((x) => line(`M${x} 150v20`, SD, 5)).join("") + steam(70, 62) + steam(100, 54) + steam(130, 62) + arrow("M170 60v36", 170, 98, 90),
  fridge: () => box(44, 10, 112, 172, 14, "#8cc3dc") + box(52, 18, 96, 58, 8, "#d9f0fa") + box(52, 84, 96, 90, 8, "#d9f0fa") + box(136, 34, 6, 26, 3, K) + box(136, 98, 6, 34, 3, K) + line("M88 32v30M75 39l26 16M101 39l-26 16", "#4b9cc2", 5) + box(56, 160, 76, 5, 2, "#8cc3dc"),
  oven: () => box(20, 20, 160, 160, 16, "#6b5a4b") + box(34, 62, 132, 100, 10, K) + box(42, 70, 116, 84, 6, "#ffcf7a") + line("M48 138h104", SD, 5) + line("M52 78h96", RD, 6) + [52, 80, 120, 148].map((x) => oval(x, 41, 8, 8, W)).join("") + box(56, 54, 88, 6, 3, ST),
  pan: (h) => fry("#f4c25b") + steam(58, 76) + steam(130, 76) + flames(h),
  stir: (h) => fry("#f4c25b") + `<g transform="rotate(28 146 70)">${box(140, 8, 12, 76, 6, WE) + box(132, 78, 28, 34, 9, WD)}</g>` + arrow("M44 86q30 -26 62 -8", 107, 79, 38) + flames(h),
  fryer: (h) => box(34, 96, 132, 74, 14, "#5b6268") + oval(100, 96, 66, 19, "#33383d") + oval(100, 97, 57, 15, "#f2b233") + [58, 74, 128, 144].map((x, i) => oval(x, 78 - (i % 2) * 14, 6, 6, "#f7d374")).join("") + flames(h),
  pot: (h) => potBack("#f3d9a4") + steam(66, 70) + steam(136, 70) + [72, 128].map((x) => oval(x, 98, 6, 4, W)).join("") + flames(h),
  steamer: (h) => box(40, 120, 120, 50, 12, SD) + box(34, 70, 132, 52, 8, WD) + line("M34 86h132M34 106h132", WE, 4) + oval(100, 70, 66, 16, WE) + oval(100, 70, 57, 12, "#f8e6c2") + steam(48, 52) + steam(152, 52) + flames(h),
  cooker: () => box(30, 60, 140, 112, 30, W) + box(30, 60, 140, 112, 30, "#f1ece6") + p("M34 92q0 -46 66 -46t66 46z", "#d5cbc0") + box(84, 34, 32, 14, 7, K) + box(66, 122, 68, 34, 8, K) + oval(84, 139, 7, 7, OR) + line("M100 139h22", W, 5) + steam(100, 28),
  microwave: () => box(12, 44, 176, 118, 14, "#6b5a4b") + box(24, 56, 116, 94, 8, "#ffe5a8") + oval(82, 140, 48, 7, "#d9b765") + oval(164, 74, 9, 9, OR) + [100, 116, 132].map((y) => box(152, y, 24, 8, 4, ST)).join("") + line("M36 68q6 6 0 12t0 12M128 68q6 6 0 12t0 12", RD, 4),
  pourBowl: () => bowl("#fdeec6") + down(58),
  pourPan: (h) => fry("#f4c25b") + down(84) + flames(h),
  pourPot: (h) => potBack("#f3d9a4") + down(48) + flames(h),
  top: () => oval(100, 156, 84, 24, ST) + oval(100, 151, 84, 23, W) + oval(100, 151, 58, 13, "#f3d9a4") + down(84),
  stirPot: (h) => potBack("#f3d9a4") + `<g transform="rotate(24 132 60)">${box(128, 6, 11, 78, 5, WE) + box(120, 78, 27, 20, 9, WD)}</g>` + arrow("M56 82q26 -22 50 -6", 107, 77, 38) + flames(h),
  flip: (h) => fry("#f4c25b") + arrow("M54 104q0 -70 44 -70t44 62", 142, 98, 95) + flames(h),
  off: () => box(38, 74, 124, 74, 16, SD) + box(22, 88, 20, 12, 6, K) + box(158, 88, 20, 12, 6, K) + oval(100, 74, 66, 14, ST) + box(88, 50, 24, 12, 6, K) + box(48, 166, 104, 7, 3, SD) + flame(100, 170, 1) + line("M78 146l44 42M122 146l-44 42", "#b3261e", 7),
  shaker: () => oval(100, 156, 80, 20, ST) + oval(100, 152, 80, 19, W) + oval(100, 152, 56, 12, "#f3ede4") + `<g transform="rotate(150 140 48)">${box(120, 28, 40, 50, 8, "#d8eef8") + box(118, 14, 44, 18, 8, SD)}</g>` + [[104, 84], [92, 98], [116, 102], [100, 116], [84, 118], [120, 122]].map(([x, y]) => oval(x, y, 4, 4, WE)).join(""),
  brush: () => box(20, 146, 160, 18, 9, ST) + box(20, 156, 160, 10, 5, SD) + `<g transform="rotate(35 140 60)">${box(133, 4, 16, 56, 8, WD) + box(126, 56, 30, 12, 3, SD) + p("M127 68h28l-4 30h-20z", "#f3d9a4")}</g>` + line("M40 134h52", OR, 7),
  plate: () => oval(100, 146, 88, 26, ST) + oval(100, 141, 88, 25, W) + oval(100, 141, 88, 25, "none").replace("/>", ` stroke="${SD}" stroke-width="3"/>`) + oval(100, 141, 58, 14, "#f3ede4") + line("M22 30v24q0 9 8 9t8 -9v-24M30 30v78", SD, 6) + line("M174 30q-14 8 -10 42h10M174 30v78", SD, 6),
  tray: () => box(16, 140, 168, 24, 12, WD) + box(16, 154, 168, 10, 5, WE),
};
/** 재료 그림 자리(칸 너비 대비 %): 가운데 x · y · 크기 — 최대 3개 */
const SPOT: Record<SceneArt, [number, number, number][]> = {
  tap: [[50, 52, 20], [30, 50, 16], [70, 50, 16]], peeler: [[38, 58, 34], [18, 62, 18], [84, 62, 18]], board: [[32, 54, 30], [14, 60, 16], [48, 60, 16]],
  blender: [[50, 60, 20], [40, 48, 14], [61, 48, 14]], masher: [[42, 50, 24], [24, 50, 16], [60, 52, 16]], whisk: [[40, 50, 23], [22, 51, 16], [57, 52, 16]],
  dough: [[36, 66, 13], [52, 64, 13], [68, 67, 13]], shape: [[50, 68, 14], [26, 68, 14], [74, 68, 14]], marinate: [[42, 51, 25], [24, 52, 16], [62, 53, 17]], soak: [[50, 53, 22], [30, 53, 16], [70, 53, 16]],
  sieve: [[44, 28, 24], [24, 30, 16], [64, 30, 16]], clock: [], rack: [[50, 60, 26], [27, 64, 18], [73, 64, 18]], fridge: [[50, 71, 24], [36, 73, 14], [64, 73, 14]],
  oven: [[50, 58, 26], [31, 61, 17], [69, 61, 17]], pan: [[47, 61, 24], [28, 65, 17], [66, 65, 17]], stir: [[44, 61, 23], [25, 65, 17], [61, 66, 16]], fryer: [[50, 45, 24], [32, 47, 17], [68, 47, 17]],
  pot: [[50, 45, 24], [33, 47, 17], [67, 47, 17]], steamer: [[50, 32, 24], [32, 33, 17], [68, 33, 17]], cooker: [], microwave: [[41, 57, 28], [23, 62, 16], [59, 62, 16]],
  pourBowl: [[50, 17, 24], [27, 19, 19], [73, 19, 19]], pourPan: [[50, 25, 26], [26, 28, 20], [74, 28, 20]], pourPot: [[50, 13, 24], [27, 15, 19], [73, 15, 19]],
  top: [[50, 24, 28], [25, 29, 20], [75, 29, 20]], stirPot: [[42, 45, 22], [28, 47, 15], [56, 47, 15]], flip: [[48, 60, 26], [28, 65, 16], [67, 65, 16]], off: [],
  shaker: [[28, 66, 20], [50, 70, 20], [72, 66, 18]], brush: [[38, 58, 26], [18, 62, 18], [84, 62, 16]], plate: [[50, 60, 26], [35, 66, 17], [65, 66, 17]], tray: [[50, 56, 32], [22, 60, 22], [78, 60, 22]],
};

/** 칸 그림 한 장(완전한 SVG 글자). 웹은 그대로 넣고, 앱은 data URI 로 그린다 */
/** 불꽃을 그리는 그림(앱은 불 세기별 그림을 따로 둔다) */
export const HEATED_ARTS: readonly SceneArt[] = ["pan", "stir", "fryer", "pot", "steamer", "pourPan", "pourPot", "stirPot", "flip"];
export function sceneSvg(art: SceneArt, heat: 1 | 2 | 3 = 2): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" aria-hidden="true">${DRAW[art](heat)}</svg>`;
}
const DRY_ARTS = new Set<SceneArt>(["board", "peeler", "rack", "tray", "dough", "shape"]);
const WET_EMOJI = new Set(["🍲", "🥣", "🍶", "💧", "🧂", "🥛"]);
export function sceneSpots(panel: ScenePanel): { emoji: string; x: number; y: number; size: number }[] {
  const seen = new Set<string>();
  const emojis = (panel.foods.length ? panel.foods : panel.carry).map((f) => f.emoji).filter((e) => e !== "🥄" && !(DRY_ARTS.has(panel.art) && WET_EMOJI.has(e)) && !seen.has(e) && !!seen.add(e));
  return SPOT[panel.art].slice(0, emojis.length).map(([x, y, size], i) => ({ emoji: emojis[i], x, y, size }));
}
