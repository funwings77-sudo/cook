import type { Ingredient, SafetyTag, Step } from "./types";
import { tk } from "./i18n";
import { isRealRecipe, type RecipeSource } from "./v6";
import { clausesOf, politeEnd, sentencesOf } from "./koVerb";
import { actionsOf, foodPattern, isTaste, stepScene, toFood, type SceneArt, type SceneFood, type StepAction, type StepScene } from "./stepScene";

/**
 * 요리하기 화면의 차례(DESIGN §22): 재료 재기 → 재료 손질 → 양념 만들기 → 조리 단계(한 화면에 한 동작).
 * 레시피 글을 바꾸지 않고 화면에서만 나눈다. 분량 · 시간 · 불은 글에 있는 것만 쓰고, '이렇게 해요'는 그 동작의 일반적인 손놀림이다.
 */
export type CookKind = "GATHER" | "PREP" | "SEASON" | "STEP";
export interface CookLine { key: string; vars?: Record<string, string | number> }
export interface CookUse { step: number; text: string; action: StepAction }
export interface CookItem { index: number; food: SceneFood; seasoning: boolean; now: CookLine[]; later: CookUse[] }
export interface CookFood extends SceneFood { /** 앞 단계에서 이미 쓴 재료(손질해 둔 것) · 여러 번 나눠 넣는 양념 */ use: "ALL" | "READY" | "SHARE" }
export interface CookCard {
  id: string; kind: CookKind;
  /** 화면과 음성이 쓰는 단계(글 · 타이머 · 안전 표시는 이 화면 것만) */
  step: Step;
  stepIndex: number; part: number; parts: number; sentence: number; sentences: number;
  scene?: StepScene; foods: CookFood[]; lines: CookLine[]; tools: string[];
  /** "2단계에서 만든 것"처럼 가리키는 앞 단계 */
  refs: { step: number; text: string }[];
  items: CookItem[]; mix?: boolean; unused: number[];
}

const SEASONING = /소금|설탕|간장|된장|고추장|쌈장|춘장|미소|고춧가루|고추가루|식초|후추|후춧|기름$|식용유|올리브유|카놀라유|오일|맛술|미림|청주|요리술|참깨|통깨|깨소금|꿀|물엿|올리고당|시럽|소스|케첩|마요네즈|머스터드|겨자|와사비|고추냉이|액젓|새우젓|매실청|조청|카레 ?가루|커민|쿠민|오레가노|타임|바질|월계수|정향|팔각|계피|계핏|강황|파프리카 ?가루|시즈닝|향신료|엑스트랙트|다시다|육수 ?큐브|^다진 ?(?:마늘|파|대파|생강)|(?:마늘|생강|배|양파|사과|레몬|라임) ?즙$|^(?:마늘|생강|양파) ?가루|^(?:전분|녹말)/;
const isSeasoning = (g: Ingredient) => (SEASONING.test(g.name) && !/기름기|오일 ?파스타/.test(g.name)) || (g.role === "SEASONING" && !/물$|육수|밀가루|가루$|버터|우유/.test(g.name));

// ── 재료마다 먼저 할 일 ──
const R = (re: RegExp, ...lines: string[]): [RegExp, string[]] => [re, lines];
const CARE: [RegExp, string[]][] = [
  R(/장$|말린|건표고|마른|건포도|건새우|황태|북어|통조림|캔|가루|즙|주스|소스|페이스트|퓌레|육수|국물|잼|피클|김치|절임|장아찌|햄|소시지|베이컨|맛살|어묵|떡|빵|면$|국수|당면|파스타|치즈|두유|우유|크림|요거트|요구르트|칩|과자|초콜릿|시럽|식초|기름|오일/),
  R(/양파|샬롯/, tk("위아래 끝을 조금 잘라요."), tk("갈색 껍질을 벗기고 물에 헹궈요.")),
  R(/마늘쫑|마늘종/, tk("흐르는 물에 흔들어 씻고 물기를 털어요.")),
  R(/마늘/, tk("단단한 밑동 끝을 잘라요."), tk("껍질을 벗기고 물에 헹궈요.")),
  R(/생강/, tk("흙을 씻고 숟가락으로 긁어 껍질을 벗겨요.")),
  R(/감자|당근|고구마|우엉|연근|비트|토란|^무$|^무\s|순무|도라지|더덕|참마|^마$/, tk("흐르는 물에 문질러 흙을 씻어요."), tk("필러로 껍질을 얇게 벗겨요(껍질째 쓰는 요리면 씻기만 해요).")),
  R(/버섯|표고|양송이|새송이|느타리|팽이/, tk("단단한 밑동 끝을 잘라요."), tk("젖은 키친타월로 먼지를 살살 닦아요.")),
  R(/대파|쪽파|실파|^파$|부추|미나리|쑥갓|시금치|상추|양상추|깻잎|배추|양배추|청경채|케일|나물|고수|파슬리|바질|루콜라|셀러리|콩나물|숙주|열무|근대|아욱|허브|민트|딜|로즈마리/, tk("시들거나 누런 잎과 뿌리 끝을 떼요."), tk("흐르는 물에 흔들어 씻고 물기를 털어요.")),
  R(/파프리카|피망/, tk("흐르는 물에 씻어요."), tk("꼭지를 떼고 반으로 갈라 씨를 털어요.")),
  R(/브로콜리|콜리플라워/, tk("물에 거꾸로 담가 흔들어 송이 사이까지 씻어요."), tk("먹기 좋은 작은 송이로 떼어요.")),
  R(/오이|가지|호박|토마토|고추|옥수수|아스파라거스|오크라/, tk("흐르는 물에 씻어요."), tk("꼭지나 단단한 끝을 떼요.")),
  R(/사과|^배$|레몬|라임|오렌지|귤|딸기|포도|복숭아|자두|블루베리|베리|망고|키위|유자|매실|감$|체리/, tk("흐르는 물에 껍질까지 문질러 씻고 물기를 닦아요.")),
  R(/오징어|한치|문어|낙지|주꾸미/, tk("내장이 남아 있으면 떼고, 흐르는 물에 씻어요."), tk("키친타월로 물기를 닦아요.")),
  R(/새우/, tk("등 쪽 마디에 이쑤시개를 넣어 검은 내장을 빼요."), tk("흐르는 물에 헹구고 물기를 닦아요.")),
  R(/조갯살|굴$|관자|홍합살/, tk("옅은 소금물에 살살 흔들어 씻고 체에 밭쳐요.")),
  R(/바지락|모시조개|조개|백합|재첩|가리비|꼬막/, tk("껍데기를 문질러 씻어요."), tk("해감이 안 된 것이면 옅은 소금물에 담가 어두운 곳에 1시간 넘게 두어 모래를 빼요.")),
  R(/홍합/, tk("껍데기를 문질러 씻고 삐져나온 수염을 당겨 떼요.")),
  R(/전복/, tk("솔로 살을 문질러 씻고, 숟가락으로 껍데기에서 떼어 내장과 이빨을 빼요.")),
  R(/생선|고등어|갈치|연어|참치|도미|대구|삼치|조기|가자미|꽁치|명태|동태|광어|방어|송어|장어|전갱이|정어리|농어|틸라피아|메기/, tk("비늘이나 내장, 가시가 남아 있는지 보고 떼요."), tk("키친타월로 물기를 닦아요.")),
  R(/소고기|쇠고기|돼지|삼겹|목살|갈비|등심|안심|사태|양지|닭|오리|칠면조|양고기|다짐육|차돌|우둔|홍두깨|스테이크|고기$/, tk("키친타월로 겉의 물기와 핏물을 눌러 닦아요."), tk("날고기를 만진 손과 칼, 도마는 바로 비누로 씻어요.")),
  R(/순두부|연두부/, tk("봉지를 뜯어 물을 따라 버려요.")),
  R(/두부/, tk("물에 살짝 헹구고 키친타월로 물기를 닦아요.")),
  R(/달걀|계란/, tk("껍데기에 금이 간 것이 없는지 살펴봐요.")),
  R(/^(?:멥쌀|찹쌀|현미|흑미|쌀|백미|맵쌀|잡곡)/, tk("물을 갈아 가며 2~3번 살살 씻어요.")),
];
const SOAKABLE: [RegExp, string][] = [
  [/(?:건|마른|말린) ?표고/, tk("찬물에 30분 넘게 담가 부드럽게 불려요. 불린 물은 버리지 말고 육수로 써도 좋아요.")],
  [/(?:건|마른|말린|자른) ?미역|^미역$/, tk("찬물에 10분쯤 담가 불린 다음 바락바락 주물러 씻어요.")],
  [/당면/, tk("찬물에 30분쯤 담가 부드럽게 불려요.")],
  [/(?:말린|마른).*(?:콩|팥)|(?:콩|팥).*(?:말린|마른)/, tk("찬물에 넉넉히 담가 8시간쯤 불려요.")],
];
const SHAPE: [RegExp, string][] = [
  [/씻은|씻어|헹군|씻기/, tk("흐르는 물에 씻어요.")], [/껍질 ?(?:을 )?벗/, tk("껍질을 벗기고 물에 헹궈요.")], [/씨 ?(?:를 )?(?:뺀|제거|빼)/, tk("씨를 빼요.")],
  [/불린|불려/, tk("미리 물에 담가 부드럽게 불려 둬요.")], [/삶은|삶아/, tk("미리 삶아서 준비해요.")],
  [/다진|다져|다지|다짐$/, tk("아주 잘게 다져요. 다진 것을 샀으면 그대로 써요.")], [/채 ?썬|채 ?썰|채 ?친/, tk("얇게 썬 다음 겹쳐 놓고 가늘게 채 썰어요.")],
  [/깍둑/, tk("막대 모양으로 자른 다음 주사위 모양으로 썰어요.")], [/송송/, tk("끝에서부터 동그란 모양이 나오게 얇게 썰어요.")], [/어슷/, tk("칼을 비스듬히 눕혀 길쭉한 모양이 나오게 썰어요.")],
  [/얇게 ?(?:썬|썰|저)|슬라이스|편 ?썬|편으로/, tk("같은 두께로 얇게 썰어요.")], [/한 ?입/, tk("한입에 쏙 들어가는 크기(약 3cm)로 썰어요.")], [/4등분|네 ?등분/, tk("크기가 같게 네 조각으로 잘라요.")], [/반으로|2등분/, tk("반으로 잘라요.")],
  [/(?:^|곱게 |갓 )(?:간 것|갈아서|갈기|간$)|^간 /, tk("강판이나 믹서로 곱게 갈아요.")], [/으깬|으깨/, tk("포크나 숟가락 뒷면으로 눌러 으깨요.")], [/녹인|녹여|녹이/, tk("작은 그릇에 담아 전자레인지에 10초씩 돌려 녹여요.")],
  [/^푼|풀어서|풀기|풀어 둔/, tk("그릇에 깨어 젓가락으로 노른자와 흰자를 골고루 풀어요.")], [/^(?:잘게 |굵게 |곱게 )?부(?:순|수)/, tk("손이나 숟가락으로 잘게 부숴요.")], [/물기 ?(?:를 )?(?:뺀|빼)/, tk("체에 밭쳐 물기를 빼요.")], [/갓 ?짠|즙을/, tk("반으로 잘라 즙을 짜요.")],
  [/실온|상온/, tk("쓰기 30분 전에 냉장고에서 꺼내 둬요.")], [/(?:^|[^가-힣])(?:썬 것|썰기|썰어서)/, tk("먹기 좋은 크기로 썰어요.")],
];
const KNIFE = /잘라|잘게|썰어|다져|갈라|벗겨/;

function careFor(g: Ingredient, all: string, seasoning: boolean): CookLine[] {
  if (seasoning && !/마늘|생강|파$|양파/.test(g.name.replace(/가루|즙|기름/g, ""))) return [];
  const bare = g.name.replace(/\([^)]*\)/g, " ").trim();
  const form = `${g.name.match(/\(([^)]*)\)/)?.[1] ?? ""} ; ${g.note ?? ""}`.split(/\s*[;,]\s*/).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  const soak = /불리|불려|불린/.test(all + g.name + (g.note ?? "")) ? undefined : SOAKABLE.find(([re]) => re.test(g.name))?.[1];
  if (soak) out.push(soak);
  const ready = /^(?:다진|간|썬|채 ?썬|삶은|데친|구운|볶은|익힌|찐|튀긴|으깬|불린|손질한|절인|냉동|훈제) ?/.test(bare);
  if (!soak && !/데친|구운|볶은|익힌|찐 |튀긴|손질|냉동|훈제|삶은|통조림|캔|말린|마른/.test(g.name + (g.note ?? ""))) {
    const care = CARE.find(([re]) => re.test(bare))?.[1] ?? [];
    // 다진 고기 · 간 고기처럼 이미 손질된 것은 씻거나 닦지 않는다
    if (!(ready && /고기|돼지|소|닭|육/.test(bare))) out.push(...care.filter((x) => !(/내장|수염|해감/.test(x) && /내장|해감|수염/.test(all))));
  }
  for (const [re, line] of SHAPE) if ((re.test(bare) && ready) || form.some((f) => re.test(f))) { if (!(/고기|돼지|소고|쇠고|닭/.test(bare) && /다져요/.test(line)) && !out.includes(line)) out.push(line); }
  // 손 씻기는 자르기까지 끝난 다음
  const hygiene = out.findIndex((x) => /날고기를/.test(x));
  if (hygiene >= 0) out.push(...out.splice(hygiene, 1));
  return out.map((key) => ({ key }));
}

// ── 동작마다 손을 어떻게 움직이는지 ──
const CUTS: [RegExp, string[]][] = [
  [/채 ?(?:썰|치|쳐|친)|채썰/, [tk("먼저 얇게 썰어요."), tk("썬 것을 여러 장 겹쳐 놓고 가늘게 썰어요.")]],
  [/깍[둑뚝]|주사위/, [tk("먼저 두툼하게 썰고, 다시 막대 모양으로 잘라요."), tk("막대를 돌려 놓고 주사위 모양으로 썰어요.")]],
  [/다지|다져|다진|잘게/, [tk("먼저 가늘게 썰어요."), tk("방향을 돌려 놓고 잘게 썰고, 칼을 위아래로 움직이며 더 다져요.")]],
  [/송송/, [tk("끝에서부터 동그란 모양이 나오게 얇게 썰어요.")]], [/어슷/, [tk("칼을 비스듬히 눕혀 길쭉한 모양이 나오게 썰어요.")]],
  [/반달/, [tk("길게 반으로 잘라 평평한 면을 바닥에 놓아요."), tk("끝에서부터 같은 두께로 썰어 반달 모양을 만들어요.")]], [/나박|납작/, [tk("네모난 토막으로 자른 다음, 얇고 납작하게 썰어요.")]],
  [/칼집/, [tk("끝까지 자르지 말고 겉에만 얕게 칼집을 내요.")]], [/등분|토막|반으로/, [tk("자를 자리를 눈으로 먼저 나눠 보고, 크기가 같게 잘라요.")]],
  [/한 ?입/, [tk("한입에 쏙 들어가는 크기(약 3cm)로 썰어요.")]], [/얇게|저미|저며|편/, [tk("같은 두께로 얇게 썰어요.")]], [/찢/, [tk("결을 따라 손으로 길게 찢어요.")]],
  [/cm/, [tk("손가락 한 마디가 약 2~3cm예요. 첫 조각에 맞춰 같은 크기로 썰어요.")]], [/./, [tk("크기를 비슷하게 맞춰 썰어야 고르게 익어요.")]],
];
const DETAIL: Record<StepAction, string[]> = {
  WASH: [tk("흐르는 찬물에서 살살 문질러 씻어요."), tk("맑은 물이 나올 때까지 헹구고 물기를 털어요.")],
  PEEL: [tk("필러나 작은 칼을 몸 바깥쪽으로 밀며 껍질을 얇게 벗겨요.")],
  TRIM: [tk("먹지 못하는 부분(뿌리, 꼭지, 상한 곳)을 먼저 떼요."), tk("떼어 낸 것은 바로 버리고 먹을 것만 그릇에 모아요.")],
  DRY: [tk("서로 겹치지 않게 넓게 펴 놓아요."), tk("겉을 만져 물기가 없으면 다 마른 거예요.")],
  CUT: [], BLEND: [tk("큰 덩어리는 먼저 작게 잘라 넣고 뚜껑을 꼭 닫아요."), tk("짧게 끊어 돌리다가 덩어리가 안 보일 때까지 갈아요.")],
  MASH: [tk("넓은 그릇에 담고 포크나 매셔로 눌러요."), tk("큰 덩어리가 안 보일 때까지 골고루 으깨요.")],
  MIX: [tk("넉넉한 그릇에 담아요."), tk("바닥에 가라앉은 것까지 퍼 올리며 골고루 섞어요.")],
  KNEAD: [tk("손바닥으로 밀고 접기를 되풀이하며 치대요."), tk("겉이 매끈해지고 손에 덜 달라붙으면 된 거예요.")],
  SHAPE: [tk("한 번에 만들 양을 같은 크기로 나눠요."), tk("손으로 살살 눌러 모양을 잡고, 벌어진 틈이 없는지 봐요.")],
  MARINATE: [tk("양념이 모든 면에 닿게 골고루 주물러요."), tk("뚜껑이나 랩으로 덮어요. 오래 두면 냉장고에 넣어요.")],
  SOAK: [tk("재료가 푹 잠기게 물을 넉넉히 부어요."), tk("시간이 되면 눌러 보고, 덜 되었으면 조금 더 둬요.")],
  DRAIN: [tk("싱크대에 체를 놓고 쏟아 밭쳐요."), tk("체를 가볍게 흔들어 남은 물기를 털어요.")],
  WAIT: [tk("마르지 않게 덮개를 덮어 둬요."), tk("기다리는 동안 쓴 그릇을 치우고 다음 재료를 꺼내 둬요.")],
  COOL: [tk("넓게 펴 놓으면 빨리 식어요."), tk("그릇 바깥을 만져 뜨겁지 않은지 살펴요.")],
  FRIDGE: [tk("뚜껑이나 랩으로 덮어 냄새가 배지 않게 해요."), tk("평평한 자리에 놓아 쏟아지지 않게 해요.")],
  PREHEAT: [tk("적힌 온도로 맞추고 미리 켜 둬요."), tk("다 데워졌다는 표시가 나올 때까지 기다려요(보통 10~15분).")],
  OVEN: [tk("오븐이 데워졌는지 보고 가운데 칸에 넣어요."), tk("꺼낼 때는 두꺼운 오븐 장갑을 꼭 껴요."), tk("끝나기 5분 전부터 색을 살펴 타지 않게 해요.")],
  PAN: [tk("팬에서 '치익' 소리가 나면 서로 붙지 않게 올려요."), tk("자꾸 건드리지 말고, 바닥 면이 노릇해지면 뒤집어요.")],
  STIRFRY: [tk("팬이 따뜻해진 다음 재료를 넣어요."), tk("바닥에 눌어붙지 않게 주걱으로 계속 저으며 볶아요.")],
  FRY: [tk("기름에 빵가루를 조금 떨어뜨려 바로 떠오르면 알맞은 온도예요."), tk("한꺼번에 많이 넣지 말고 조금씩 살며시 넣어요."), tk("건져서 키친타월이나 망에 올려 기름을 빼요.")],
  HEAT: [tk("불을 켜고 잠깐 기다려요."), tk("손바닥을 멀찍이 대 보아 따뜻한 기운이 올라오면 된 거예요.")],
  BOIL: [tk("냄비 가운데에서 큰 방울이 보글보글 올라오면 끓는 거예요."), tk("넘칠 것 같으면 불을 줄이고 뚜껑을 살짝 열어요.")],
  BLANCH: [tk("물이 팔팔 끓을 때 넣고 짧게 익혀요."), tk("오래 두면 물러지니 시간을 꼭 지켜요.")],
  SIMMER: [tk("작은 방울이 천천히 올라오는 세기를 지켜요."), tk("눌어붙지 않게 가끔 바닥까지 저어요.")],
  STEAM: [tk("물이 끓어 김이 오르면 찜기를 올려요."), tk("뚜껑을 덮고, 물이 마르지 않는지 가끔 봐요."), tk("다시 열 때는 뜨거운 김이 얼굴에 닿지 않게 반대쪽으로 열어요.")],
  RICE: [tk("쌀을 평평하게 펴고 물 높이를 맞춰요."), tk("다 되면 바로 열지 말고 뜸을 들인 뒤 주걱으로 살살 섞어요.")],
  MICROWAVE: [tk("전자레인지에 써도 되는 그릇에 담고 덮개를 살짝 열어 둬요."), tk("그릇이 뜨거우니 장갑을 끼고 꺼내요.")],
  COOK: [tk("가장 두꺼운 곳을 잘라 보아 속까지 익었는지 살펴요.")],
  ADD: [],
  TOP: [tk("한곳에 몰리지 않게 골고루 올려요.")],
  COAT: [tk("모든 면에 묻도록 굴리고, 너무 많이 묻은 것은 톡톡 털어요.")],
  SPRINKLE: [tk("조금 높은 곳에서 솔솔 뿌리면 골고루 퍼져요.")],
  BRUSH: [tk("솔이나 숟가락 뒷면으로 얇고 고르게 펴 발라요.")],
  ROLL: [tk("바닥과 밀대에 가루를 조금 뿌려 달라붙지 않게 해요."), tk("가운데에서 바깥쪽으로 밀어 두께를 고르게 해요.")],
  FLIP: [tk("뒤집개를 바닥까지 깊이 넣어 한 번에 뒤집어요.")],
  OFF: [tk("불이 꺼졌는지 눈으로 꼭 확인해요."), tk("냄비 받침 위로 옮겨 놓아요.")],
  PLATE: [tk("그릇 가장자리에 묻은 것을 닦으면 더 깔끔해요.")],
  PREP: [],
};
/** 같은 동작이라도 글과 재료에 따라 달라지는 손놀림(먼저 맞는 것) */
type Ctx = { text: string; foods: string; hot: boolean; heat?: 1 | 2 | 3; adding: boolean };
const VARIANT: Partial<Record<StepAction, [(c: Ctx) => boolean, string[]][]>> = {
  TRIM: [[(c) => /새우|오징어|생선|조개|전복|게|고기|갈비|닭/.test(c.foods), [tk("먹지 못하는 부분(내장, 힘줄, 껍데기)을 먼저 떼요."), tk("흐르는 물에 헹구고 물기를 닦아요.")]]],
  DRAIN: [[(c) => /핏물/.test(c.text), [tk("물이 붉어지면 새 물로 한두 번 갈아요."), tk("건져서 키친타월로 물기를 닦아요.")]],
    [(c) => /닦|물기[를을]? ?제거|수분/.test(c.text), [tk("키친타월을 대고 꾹꾹 눌러 물기를 닦아요.")]],
    [(c) => /짜|짠/.test(c.text), [tk("두 손으로 감싸 쥐고 물이 안 나올 때까지 꼭 짜요.")]],
    [(c) => /건지|건져/.test(c.text), [tk("집게나 구멍 뚫린 국자로 건지고 물기를 털어요.")]], [(c) => !/체|거르|걸러|밭/.test(c.text), []]],
  BLEND: [[(c) => /강판|채칼/.test(c.text), [tk("재료를 강판에 대고 위아래로 밀어 갈아요. 끝이 짧아지면 손이 닿지 않게 멈춰요.")]]],
  MASH: [[(c) => /절구/.test(c.text), [tk("절구에 조금씩 나눠 담고, 방망이로 눌러 돌리며 갈아요.")]]],
  SOAK: [[(c) => /우려|우리[고며]|우린/.test(c.text), [tk("맛이 우러나게 적힌 시간만큼 그대로 둬요.")]], [(c) => /핏물/.test(c.text), [tk("재료가 푹 잠기게 물을 넉넉히 부어요.")]]],
  MIX: [[(c) => isTaste(c.text), [tk("조금 넣고 저은 다음 한 숟가락 떠서 맛을 봐요.")]],
    [(c) => /농도/.test(c.text), [tk("조금씩 넣고 저으며 걸쭉한 정도를 봐요."), tk("숟가락 뒷면에 얇게 묻어나면 알맞아요.")]],
    [(c) => /거품|휘핑/.test(c.text), [tk("물기 없는 깨끗한 그릇에 담아요."), tk("한쪽 방향으로 빠르게 저어 거품을 내요.")]],
    [(c) => /무[치쳐]|버무/.test(c.text), [tk("넓은 그릇에 담고 양념이 고루 묻게 살살 뒤적여요."), tk("세게 누르면 부서지니 아래에서 위로 들어 올리듯 섞어요.")]],
    [(c) => c.hot, [tk("바닥까지 긁어 올리며 골고루 저어요.")]]],
  BOIL: [[(c) => c.heat === 1 || /뭉근|약한|은근/.test(c.text), [tk("작은 방울이 천천히 올라오는 세기를 지켜요."), tk("눌어붙지 않게 가끔 바닥까지 저어요.")]],
    [(c) => /삶/.test(c.text), [tk("물을 넉넉히 붓고 팔팔 끓인 다음 넣어요."), tk("넘칠 것 같으면 불을 줄이고 뚜껑을 살짝 열어요."), tk("하나를 꺼내 먹어 보거나 찔러 보아 익은 정도를 봐요.")]]],
  STIRFRY: [[(c) => !c.adding, [tk("바닥에 눌어붙지 않게 주걱으로 계속 저으며 볶아요."), tk("타는 냄새가 나거나 색이 진해지면 불을 바로 줄여요.")]]],
  ADD: [[(c) => /두르|둘러/.test(c.text) || (/기름|오일|식용유|올리브유/.test(c.foods) && c.foods.split(",").length === 1), [tk("팬을 천천히 기울여 기름이 바닥에 얇게 퍼지게 해요.")]],
    [(c) => /면(?:,|$)|국수|파스타|스파게티|당면/.test(c.foods), [tk("면이 서로 붙지 않게 펼쳐 넣고 바로 한 번 저어요.")]],
    [(c) => /(?:^|,)[^,]*(?:물|육수|우유|국물|크림|와인)(?:,|$)/.test(c.foods) || /(?<![가-힣])물을|육수를|붓|부어/.test(c.text), [tk("튀지 않게 가장자리로 천천히 부어요.")]],
    [(c) => /밀가루|가루(?:,|$)|전분|녹말/.test(c.foods), [tk("덩어리지지 않게 조금씩 나눠 넣고 바로 저어요.")]],
    [(c) => /소금|설탕|간장|고추장|된장|후추|양념|식초/.test(c.foods + c.text), [tk("재어 둔 분량을 넣고, 한곳에 뭉치지 않게 저어 풀어요.")]],
    [() => true, [tk("한곳에 뭉치지 않게 골고루 펼쳐 넣어요.")]]],
};
/** 동작 말이 따로 없는 화면 */
const OTHER: [RegExp, string[]][] = [
  [/뚜껑|덮/, [tk("틈이 없게 꼭 맞게 덮어요."), tk("다시 열 때는 뜨거운 김이 얼굴에 닿지 않게 반대쪽으로 열어요.")]], [/농도/, [tk("조금씩 넣고 저으며 걸쭉한 정도를 봐요."), tk("숟가락 뒷면에 얇게 묻어나면 알맞아요.")]],
  [/불[을은이]? ?(?:줄|낮|약|중|센|세|올)|[약중강]불/, [tk("불 손잡이를 천천히 돌리며 불꽃 크기를 눈으로 봐요.")]], [/거품|불순물/, [tk("숟가락이나 국자로 위에 뜬 거품만 살살 걷어 내요.")]], [/나[누눠]|덜어/, [tk("저울이나 숟가락으로 재어 크기가 같게 나눠요.")]],
];
const HEAT_LINE = ["", tk("약한 불: 불꽃이 냄비 바닥에 닿지 않게 작게 줄여요."), tk("중간 불: 불꽃 끝이 냄비 바닥에 살짝 닿게 맞춰요."), tk("센 불: 불꽃이 냄비 바닥에 넓게 닿게 키워요.")];
const BOARD = [tk("도마 밑에 젖은 행주를 깔아 미끄러지지 않게 해요."), tk("누르는 손은 손끝을 안으로 말아 쥐고 천천히 썰어요.")];
const HOT_ADD = tk("뜨거운 것이 튀지 않게 그릇을 가까이 대고 살며시 넣어요.");
const TASTE = tk("한 번에 다 넣지 말고, 조금 남겼다가 맛을 보고 더 넣어요.");
const RAW = tk("속까지 익었는지 가장 두꺼운 곳을 잘라 봐요. 붉은 기가 없어야 해요.");

const TOOL: Partial<Record<SceneArt, string[]>> = {
  peeler: [tk("필러")], board: [tk("칼"), tk("도마")], blender: [tk("믹서")], masher: [tk("포크")], whisk: [tk("큰 그릇"), tk("거품기")], dough: [tk("큰 그릇")], marinate: [tk("큰 그릇")], soak: [tk("큰 그릇")], sieve: [tk("체")], oven: [tk("오븐")],
  pan: [tk("프라이팬")], stir: [tk("프라이팬"), tk("주걱")], fryer: [tk("깊은 냄비"), tk("집게")], pot: [tk("냄비")], stirPot: [tk("냄비"), tk("주걱")], pourPot: [tk("냄비")], pourPan: [tk("프라이팬")], pourBowl: [tk("큰 그릇")], steamer: [tk("찜기")], cooker: [tk("밥솥")],
  microwave: [tk("전자레인지")], brush: [tk("조리용 솔")], flip: [tk("뒤집개")], plate: [tk("담을 그릇")],
};
/** 그림보다 글에 적힌 도구가 먼저 */
const toolsOf = (p: { action: StepAction; art: SceneArt }, text: string): string[] =>
  p.action === "MASH" && /절구/.test(text) ? [tk("절구")] : p.action === "BLEND" && /강판/.test(text) ? [tk("강판")] : p.action === "BLEND" && /채칼/.test(text) ? [tk("채칼")]
    : p.action === "SOAK" && /우려|우리[고며]|우린/.test(text) ? [] : TOOL[p.art] ?? [];
const HOTACT = new Set<StepAction>(["PAN", "STIRFRY", "HEAT", "COOK", "FRY", "BOIL", "BLANCH", "SIMMER", "STEAM", "OVEN"]);
const CUTACT = new Set<StepAction>(["CUT", "PEEL", "TRIM"]);

const secs = (n: number, u: "h" | "m" | "s") => n * (u === "h" ? 3600 : u === "m" ? 60 : 1);
const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫";

/** "②의 / 2를 / 2단계의"가 가리키는 앞 단계. 숫자만 있으면 읽을 수 있게 풀어 쓴다 */
export function resolveRefs(text: string, stepIndex: number): { text: string; steps: number[] } {
  const steps = new Set<number>();
  const ok = (n: number) => n >= 1 && n <= stepIndex;
  const P: Record<string, string> = { 을: "을", 를: "을", 에: "에", 은: "은", 는: "은", 이: "이", 가: "이", 로: "으로", 도: "도" };
  let s = text.replace(/[①-⑫]/g, (c) => (ok(CIRCLED.indexOf(c) + 1) ? `${CIRCLED.indexOf(c) + 1}단계` : c));
  s = s.replace(/(^|[\s,(])((?:\d{1,2}\s*(?:,|와|과|·)\s*)*)(\d{1,2})(번?)(을|를|에|의|은|는|와|과)(?= |$)/g, (m, a: string, more: string, n: string, _b, p: string, at: number) => {
    const all = [...(more.match(/\d+/g) ?? []), n].map(Number);
    if (!all.every(ok) || /[.\d×~:]$/.test(s.slice(0, at))) return m;
    return `${a}${all.map((x) => `${x}단계`).join(", ")}${p}`;
  });
  s = s.replace(/(\d{1,2}단계)(을|를|에|은|는|이|가|로|도)(?= |$)/g, (m, d: string, p: string) => (ok(parseInt(d)) ? `${d}에서 만든 것${P[p]}` : m));
  for (const m of s.matchAll(/((?:\d{1,2}\s*(?:단계)?\s*(?:,|와|과|·|~)\s*)*\d{1,2})\s*단계/g)) for (const d of m[1].match(/\d+/g) ?? []) if (ok(+d)) steps.add(+d);
  return { text: s, steps: [...steps] };
}

export interface CookPlanOptions {
  /** 한국어가 아닌 화면: 단계마다 번역 글의 문장 수. 한국어 문장 수와 같을 때만 문장으로 나눈다 */
  sentenceCounts?: (number | undefined)[];
  /** 잠긴 레시피(미리 보기)는 준비 화면 없이 단계만 */
  stepsOnly?: boolean;
  /** 실물 레시피 등(showsAsWritten): 적힌 단계를 나누거나 고치지 않고, 자동으로 만든 손질 화면 · 그림 · 설명을 붙이지 않는다 */
  asWritten?: boolean;
}
/** AI 로 만든 단계 그림 · 영상(주소 끝 #ai) */
export const aiMade = (url?: string | null) => !!url?.endsWith("#ai");
/** 적힌 단계 그대로 보여 줄지 — 요리하기와 상세의 조리 순서가 함께 쓴다(DESIGN §22.1): 실물 레시피이거나, 사람이 단계 사진을 한 장이라도 올린 레시피 */
export const showsAsWritten = (r: { source?: RecipeSource | null; steps: Pick<Step, "imageUrl">[] }): boolean =>
  isRealRecipe(r) || r.steps.some((s) => !!s.imageUrl && !aiMade(s.imageUrl));
interface Draft { stepIndex: number; part: number; parts: number; sentence: number; sentences: number; text: string }

export function cookPlan(r: { ingredients: Ingredient[]; steps: Step[] }, opt: CookPlanOptions = {}): CookCard[] {
  const ings = r.ingredients;
  const pats = ings.map((g) => foodPattern(g.name));
  const hit = (i: number, s: string) => { const p = pats[i]; if (!p) return false; p.lastIndex = 0; const y = p.test(s); p.lastIndex = 0; return y; };
  const isFood = (s: string) => ings.some((_, i) => hit(i, s));
  const seas = ings.map(isSeasoning);
  const all = r.steps.map((s) => s.text).join(" ");
  const named = ings.map((_, i) => hit(i, all));

  const minced = ings.map((g) => {
    const base = g.name.replace(/\([^)]*\)/g, "").match(/^다진 ?([가-힣]+)$/)?.[1];
    const re = base ? new RegExp(`다진 ?${base}`) : undefined;
    return re;
  });

  // 1) 단계 글 → 한 동작씩
  const drafts: Draft[] = [];
  r.steps.forEach((st, stepIndex) => {
    const sents = sentencesOf(st.text);
    const counts = opt.sentenceCounts;
    let parts: { text: string; sentence: number }[];
    if (opt.asWritten) parts = [{ text: st.text, sentence: 0 }];
    else if (!counts) parts = sents.flatMap((x, sentence) => clausesOf(x, isFood).map((text) => ({ text, sentence })));
    else if (counts[stepIndex] === sents.length) parts = sents.map((text, sentence) => ({ text, sentence }));
    else parts = [{ text: st.text, sentence: 0 }];
    if (!parts.length) parts = [{ text: politeEnd(st.text), sentence: 0 }];
    parts.forEach((p, part) => drafts.push({ stepIndex, part, parts: parts.length, sentence: p.sentence, sentences: sents.length, text: p.text }));
  });

  // 2) 조리 화면
  const usedBefore = new Set<number>();
  const adds = new Map<number, number>();
  const shown = new Map<string, number>();
  const seen: string[] = [];
  const cards = drafts.map((d): CookCard => {
    const st = r.steps[d.stepIndex];
    const ref = resolveRefs(d.text, d.stepIndex);
    const scene = stepScene(d.text, ings, seen.slice(-6));
    // 다진양파가 재료이고 글이 어디선가 "다진 양파"라고 부르면, 그냥 "양파"는 육수용 같은 다른 재료다
    // (통마늘 · 통후추와 함께 삶는 것도 육수용)
    const broth = /통마늘|통후추/.test(d.text);
    const other = (f: SceneFood) => { const m = minced[f.index]; return !!m && !m.test(d.text) && (broth || m.test(all)); };
    scene.foods = scene.foods.filter((f) => !other(f));
    for (const p of scene.panels) { p.foods = p.foods.filter((f) => !other(f)); p.carry = p.carry.filter((f) => !other(f)); }
    // "양념을 넣고" "채소를 볶고": 순서 어디에도 이름이 없는 재료를 묶음말에 잇는다
    const extra = ings.map((_, i) => i).filter((i) => !named[i] && !scene.foods.some((f) => f.index === i)
      && ((seas[i] && /(?:(?<![가-힣])[가-힣]{0,3}양념장?|(?<![가-힣])(?:조미료|소스 ?재료|양념 ?재료|드레싱|A))(?:을|를|과|와|의|에|은|는|으로|로)?(?![가-힣])/.test(d.text)) || (!seas[i] && /(?<![가-힣])(?:모든|나머지|남은|준비한|손질한|각) ?(?:재료|채소|야채)/.test(d.text))));
    const base = [...scene.foods, ...extra.map((i) => toFood(ings[i], i))];
    const adding = /넣|붓|부어|섞|뿌|두르|둘러|간[을은해하]|간해/.test(d.text);
    const foods = base.map((f): CookFood => ({ ...f, use: seas[f.index] ? "ALL" : usedBefore.has(f.index) ? "READY" : "ALL" }));
    foods.forEach((f) => { usedBefore.add(f.index); if (adding && seas[f.index]) adds.set(f.index, (adds.get(f.index) ?? 0) + 1); });

    // 이 화면의 시간: 레시피 타이머와 맞는 글에 붙이고, 글에 다른 시간이 있으면 그 시간으로
    const time = scene.time;
    const from = time ? secs(time.from, time.unit) : 0, to = time?.to ? secs(time.to, time.unit) : from;
    let timerSeconds: number | undefined, timerLabel: string | undefined;
    if (st.timerSeconds && ((from && st.timerSeconds >= from * 0.99 && st.timerSeconds <= to * 1.01) || d.parts === 1)) { timerSeconds = st.timerSeconds; timerLabel = st.timerLabel; }
    else if (from >= 10 && from <= 4 * 3600) timerSeconds = from;

    const acts = new Set(scene.panels.map((p) => p.action));
    const words = new Set(actionsOf(d.text).map((h) => h.action));
    const cut = [...CUTACT].some((a) => acts.has(a) || words.has(a)), hot = [...HOTACT].some((a) => acts.has(a) || words.has(a)) || /불[에을로]|끓|뜨거/.test(d.text);
    const keep = (tag: SafetyTag) => (d.parts === 1 ? true : tag === "KNIFE" ? cut : tag === "FIRE" || tag === "HOT" ? hot : true);
    const last = d.part === d.parts - 1;
    // 나누면서 어느 화면에도 안 붙는 안전 표시는 첫 화면에 남긴다
    const mine = drafts.filter((x) => x.stepIndex === d.stepIndex);
    const orphan = (tag: SafetyTag) => d.part === 0 && !mine.some((x) => {
      const w = new Set(actionsOf(x.text).map((h) => h.action));
      return tag === "KNIFE" ? [...CUTACT].some((a) => w.has(a)) : tag === "FIRE" || tag === "HOT" ? [...HOTACT].some((a) => w.has(a)) || /불[에을로]|끓|뜨거/.test(x.text) : true;
    });

    // 손을 움직이는 차례
    const lines: string[] = [];
    const push = (k: string, max = 99) => { if (k && !lines.includes(k) && (shown.get(k) ?? 0) < max) lines.push(k); };
    const ctx: Ctx = { text: d.text, foods: base.map((f) => f.name).join(","), hot: hot || scene.panels.some((p) => /stir|pan|pot/i.test(p.art)), heat: scene.heat, adding: base.length > 0 };
    for (const p of scene.panels) {
      if (p.action === "CUT") { BOARD.forEach((b) => push(b, 1)); CUTS.find(([re]) => re.test(d.text))![1].forEach((x) => push(x)); continue; }
      if (HOTACT.has(p.action) && scene.heat && p.action !== "OVEN") push(HEAT_LINE[scene.heat]);
      (VARIANT[p.action]?.find(([is]) => is(ctx))?.[1] ?? DETAIL[p.action]).forEach((x) => push(x));
      if (p.action === "ADD" && /pourPan|pourPot/.test(p.art)) push(HOT_ADD, 2);
      if ((p.action === "ADD" || p.action === "SPRINKLE") && /소금|간장|입맛/.test(d.text) && !/삶|데치|절/.test(d.text)) push(TASTE, 2);
    }
    if (!lines.length || (acts.has("PREP") && acts.size === 1)) OTHER.find(([re]) => re.test(d.text))?.[1].forEach((x) => push(x));
    if (scene.heat && !lines.some((l) => HEAT_LINE.includes(l))) push(HEAT_LINE[scene.heat]);
    if (base.some((f) => /닭(?!.*육수)|돼지|오리고기|다진 ?고기|다짐육/.test(f.name)) && [...acts].some((a) => ["PAN", "STIRFRY", "FRY", "OVEN", "BOIL", "SIMMER"].includes(a)) && last) push(RAW, 1);
    lines.splice(6);
    lines.forEach((l) => shown.set(l, (shown.get(l) ?? 0) + 1));
    seen.push(d.text);

    const refs = ref.steps.filter((n) => n - 1 < d.stepIndex).map((n) => ({ step: n, text: r.steps[n - 1]?.text ?? "" })).filter((x) => x.text);
    return {
      id: `s${d.stepIndex}.${d.part}`, kind: "STEP", stepIndex: d.stepIndex, part: d.part, parts: d.parts, sentence: d.sentence, sentences: d.sentences,
      step: { ...st, text: ref.text, needs: d.part === 0 ? st.needs : [], timerSeconds, timerLabel, safety: st.safety.filter((x) => keep(x) || orphan(x)), imageUrl: last ? st.imageUrl : undefined },
      scene, foods, lines: lines.map((key) => ({ key })), tools: [...new Set(scene.panels.flatMap((p) => toolsOf(p, d.text)))], refs, items: [], unused: [],
    };
  });
  // 글에 맞는 시간이 없던 레시피 타이머는 그 단계의 마지막 화면에
  r.steps.forEach((st, i) => {
    if (!st.timerSeconds) return;
    const mine = cards.filter((c) => c.stepIndex === i);
    if (mine.some((c) => c.step.timerSeconds === st.timerSeconds)) return;
    const c = mine[mine.length - 1];
    if (c && !c.step.timerSeconds) { c.step.timerSeconds = st.timerSeconds; c.step.timerLabel = st.timerLabel; }
  });
  // 여러 번 나눠 넣는 양념
  for (const c of cards) for (const f of c.foods) if ((adds.get(f.index) ?? 0) > 1) f.use = "SHARE";
  if (opt.asWritten) for (const c of cards) {
    const st = r.steps[c.stepIndex];
    c.scene = undefined; c.lines = []; c.tools = [];
    c.step = { ...c.step, text: st.text, imageUrl: aiMade(st.imageUrl) ? undefined : st.imageUrl, loopVideoUrl: aiMade(st.loopVideoUrl) ? undefined : st.loopVideoUrl };
  }
  if (opt.stepsOnly || !ings.length) return cards;

  if (opt.asWritten) return [{
    id: "gather", kind: "GATHER", stepIndex: -1, part: 0, parts: 1, sentence: 0, sentences: 1, foods: [], lines: [], tools: [], refs: [], unused: [],
    items: ings.map((g, index): CookItem => ({ index, food: toFood(g, index), seasoning: seas[index], now: [], later: [] })),
    step: { order: 0, text: tk("재료를 모두 꺼내 분량대로 재요."), needs: [], safety: [] },
  }, ...cards];

  // 3) 준비 화면: 재료마다 먼저 할 일 · 어느 단계에서 무엇을 하는지
  const items = ings.map((g, index): CookItem => ({
    index, food: toFood(g, index), seasoning: seas[index], now: careFor(g, all, seas[index]),
    later: cards.filter((c) => c.foods.some((f) => f.index === index)).map((c) => {
      const p = c.scene!.panels.find((x) => x.foods.some((f) => f.index === index)) ?? c.scene!.panels[0];
      return { step: c.stepIndex + 1, text: c.step.text, action: p.action };
    }).slice(0, 4),
  }));
  // 단계 글에 이미 있는 씻기 · 껍질 벗기기는 '지금 할 일'에 되풀이하지 않는다
  for (const x of items) {
    const did = new Set(cards.filter((c) => c.foods.some((f) => f.index === x.index)).flatMap((c) => c.scene!.panels.map((p) => p.action)));
    x.now = x.now.filter((l) => /날고기/.test(l.key) || !((did.has("WASH") && /씻|닦아요|헹[구궈]/.test(l.key) && !/벗겨|떼|잘라|모래/.test(l.key)) || (did.has("PEEL") && /껍질을 (?:얇게 )?벗/.test(l.key))));
  }
  const main = items.filter((x) => !x.seasoning), sauce = items.filter((x) => x.seasoning);
  const pre = (id: string, kind: CookKind, list: CookItem[], safety: SafetyTag[], text: string, more: Partial<CookCard> = {}): CookCard => ({
    id, kind, stepIndex: -1, part: 0, parts: 1, sentence: 0, sentences: 1, foods: [], lines: [], tools: [], refs: [], items: list, unused: list.filter((x) => !x.later.length).map((x) => x.index),
    step: { order: 0, text, needs: [], safety }, ...more,
  });
  const chunk = (a: CookItem[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const out: CookCard[] = [pre("gather", "GATHER", items, [], tk("재료를 모두 꺼내 분량대로 재요."), { tools: [...new Set(cards.flatMap((c) => c.tools))].slice(0, 12) })];
  chunk(main.filter((x) => x.now.length || x.later.some((u) => CUTACT.has(u.action))), 3).forEach((list, i) => out.push(pre(`prep.${i}`, "PREP", list, list.some((x) => x.now.some((l) => KNIFE.test(l.key))) ? ["KNIFE"] : [], tk("재료를 하나씩 손질해요."))));
  if (sauce.length > 1) {
    // 순서에 '양념'이라고만 적힌 것은 미리 섞어 두고, 이름이 따로 적힌 양념은 재어만 둔다
    const together = /양념|소스|드레싱|조미료/.test(all) ? sauce.filter((x) => !named[x.index]) : [];
    const mixed = together.length >= 2 ? together : [], alone = sauce.filter((x) => !mixed.includes(x));
    const LUMP = [tk("작은 그릇에 가루 양념을 먼저 담아요."), tk("간장이나 기름 같은 물 양념을 조금씩 부어요."), tk("덩어리가 없어질 때까지 숟가락으로 섞어요.")];
    const EACH = [tk("큰술과 작은술은 위를 평평하게 깎아서 재요."), tk("물 양념은 눈높이를 눈금에 맞춰 재요."), tk("같은 단계에 넣는 양념끼리 한 그릇에 모아 둬요.")];
    if (alone.length) chunk(alone, 6).forEach((list, i) => out.push(pre(`season.${i}`, "SEASON", list, [], tk("양념을 분량대로 재어 그릇에 나눠 담아요."), { mix: false, lines: EACH.map((key) => ({ key })) })));
    if (mixed.length) out.push(pre("sauce", "SEASON", mixed, [], tk("양념을 한 그릇에 모두 넣고 섞어요."), { mix: true, lines: LUMP.map((key) => ({ key })) }));
  }
  return [...out, ...cards];
}

/** 이 화면에 보여 줄 번역 글. 문장 수가 맞으면 그 문장만, 아니면 단계 첫 화면에 온 글을 둔다 */
export function cardText(c: CookCard, stepText: string | undefined): string | undefined {
  if (stepText === undefined || c.kind !== "STEP") return undefined;
  if (c.parts === 1) return stepText;
  const sents = sentencesOf(stepText);
  return sents.length === c.sentences ? sents[c.sentence] : c.part === 0 ? stepText : undefined;
}

/** 저장해 둔 자리 찾기: 예전에 저장한 값(원래 단계 번호)도 알아본다 */
export function cookPlace(cards: CookCard[], saved: { step: number; total: number } | null | undefined, stepCount: number): number {
  if (!saved) return 0;
  if (saved.total === cards.length) return Math.min(saved.step, cards.length - 1);
  if (saved.total === stepCount && saved.step > 0) return Math.max(0, cards.findIndex((c) => c.stepIndex === saved.step));
  return Math.min(Math.round((saved.step / Math.max(1, saved.total)) * cards.length), cards.length - 1);
}
