// 서버가 한국어로 만들어 보내는 정해진 글(오류·출처·절기·요금제·주문 이름 등)을 화면 언어로.
// 한국어 화면은 서버 글을 그대로 쓰고, 다른 언어는 서버가 함께 준 code·숫자로 t() 문장을 만든다.
import { getLocale, t, tk } from "./i18n";
import { localizeAmount } from "./contentWords";
import type { ApiError, BatchStats, Plan } from "./types";
import type { SolarTerm } from "./v3";
import type { CookableRecipe } from "./v5";

const isKo = () => getLocale() === "ko";

// ───────── 오류 ─────────

/** 서버 오류 code → 쉬운 말(서버 message 대신, 한국어가 아닌 화면에서) */
const ERROR_TEXT: Record<string, string> = {
  VALIDATION: tk("입력한 내용을 다시 확인해 주세요."),
  BAD_REQUEST: tk("요청 형식이 맞지 않아요. 다시 해 봐요."),
  NOT_FOUND: tk("찾을 수 없어요."),
  CONFLICT: tk("지금은 할 수 없어요. 새로 고친 뒤 다시 해 봐요."),
  FORBIDDEN: tk("권한이 없어요."),
  UNAUTHORIZED: tk("로그인이 필요해요."),
  ADULT_REQUIRED: tk("성인 확인 후 이용할 수 있어요."),
  PLAN_REQUIRED: tk("구독하면 볼 수 있어요."),
  PAYMENT_REQUIRED: tk("결제가 필요해요."),
  LIMIT_REACHED: tk("쓸 수 있는 횟수를 다 썼어요."),
  AI_UNAVAILABLE: tk("AI 도우미가 지금 쉬고 있어요. 잠시 뒤에 다시 해 봐요."),
  SAFETY_BLOCKED: tk("안전 기준에 맞지 않아요."),
  EXPIRED: tk("기한이 지났어요."),
  NOT_READY: tk("아직 준비되지 않았어요. 잠시 뒤에 다시 해 봐요."),
  PENDING_VERIFICATION: tk("확인을 기다리고 있어요."),
  SOLD_OUT: tk("다 팔렸어요."),
  NOT_ELIGIBLE: tk("아직 조건을 다 채우지 못했어요."),
  FETCH_FAILED: tk("그 주소에서 내용을 가져오지 못했어요. 주소를 확인해 주세요."),
  NO_STRUCTURED_DATA: tk("이 페이지에서 레시피를 찾지 못했어요."),
  PAYMENT_FAILED: tk("결제가 되지 않았어요. 다시 해 봐요."),
  TOO_LARGE: tk("파일이 너무 커요."),
  URL_BLOCKED: tk("이 주소는 가져올 수 없어요."),
  METHOD_NOT_ALLOWED: tk("지원하지 않는 요청이에요."),
  UNSUPPORTED_MEDIA_TYPE: tk("지원하지 않는 요청이에요."),
  INTERNAL: tk("잠시 문제가 생겼어요. 잠시 뒤에 다시 해 봐요."),
};

const STATUS_CODE: Record<number, string> = {
  400: "BAD_REQUEST", 401: "UNAUTHORIZED", 402: "PAYMENT_REQUIRED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT",
  413: "TOO_LARGE", 422: "VALIDATION", 429: "LIMIT_REACHED", 503: "AI_UNAVAILABLE",
};

/** 오류 code(없으면 HTTP 상태)로 고른 쉬운 말. 모르는 것이면 일반 안내 */
export function serverErrorText(code: string | null | undefined, status?: number): string {
  const key = (code && ERROR_TEXT[code] ? code : undefined) ?? (status ? STATUS_CODE[status] : undefined);
  if (key && ERROR_TEXT[key]) return t(ERROR_TEXT[key]);
  return t("잠시 문제가 생겼어요. 잠시 뒤에 다시 해 봐요.");
}

/**
 * 서버 오류 본문을 화면 말로. 한국어 화면은 서버가 준 자세한 message를 그대로(없으면 undefined),
 * 다른 언어는 code·상태로 고른 t() 문장.
 */
export function serverErrorMessage(body: Partial<ApiError> | null | undefined, status?: number): string | undefined {
  if (isKo()) return body?.message || undefined;
  return serverErrorText(body?.code, status);
}

// ───────── 낱말(정해진 자리표시 이름) ─────────

const WORDS = new Set<string>([
  tk("알 수 없음"),
  tk("광고주"),
  tk("SOTDAM 편집팀 직접 작성"),
  tk("공개 레시피 원본"),
  tk("공개 레시피"),
]);

/** 서버가 채워 넣는 정해진 낱말(예: "알 수 없음", "광고주")이면 번역, 아니면 그대로 */
export function serverWord<S extends string | null | undefined>(s: S): S {
  return (typeof s === "string" && WORDS.has(s) ? t(s) : s) as S;
}

// ───────── 영양 출처 ─────────

const NUTRITION_SOURCES = new Set<string>([
  tk("USDA FoodData Central(CC0)·식약처 식품영양성분DB 기준 근사값 · 가격은 국내 시장 평균 추정"),
  tk("재료 그램으로 자동 계산한 추정치(USDA FDC·식약처 기준)"),
  tk("추정치 · 식약처 식품영양성분DB 기준 계산 예시"),
]);
const OFFICIAL_PREFIX = "출처 공식값: ";

/** 영양·재료 사전 출처 글. 알려진 서버 문장이면 번역, 아니면 그대로 */
export function nutritionSourceLabel<S extends string | null | undefined>(source: S): S {
  if (typeof source !== "string" || !source) return source;
  if (NUTRITION_SOURCES.has(source)) return t(source) as S;
  if (source.startsWith(OFFICIAL_PREFIX)) {
    return t("출처 공식값: {name}", { name: serverWord(source.slice(OFFICIAL_PREFIX.length)) }) as S;
  }
  return source;
}

// ───────── 음료 페어링 ─────────

/** 페어링 한 줄. 한국어거나 맛 code가 없으면 서버 문장, 아니면 label로 맛 이름을 붙여 만든다 */
export function pairingReason(p: { reason: string; flavors?: string[] | null }, label: (flavor: string) => string): string {
  if (isKo() || !p.flavors?.length) return p.reason;
  return t("이 요리의 {flavors}에 잘 어울려요", { flavors: p.flavors.map((f) => label(f) ?? f).join(", ") });
}

// ───────── 24절기 ─────────

/** code → 한국어 이름·설명(서버 SeasonalService와 같은 글) */
export const SOLAR_TERM_TEXT: Record<string, { name: string; desc: string }> = {
  SOHAN: { name: tk("소한"), desc: tk("이름은 '작은 추위'지만 한겨울 추위가 가장 매서운 해가 많아요. 따뜻한 국물과 저장 채소로 몸을 데워요.") },
  DAEHAN: { name: tk("대한"), desc: tk("겨울을 마무리하는 큰 추위예요. 이 고비를 넘기면 봄 맞을 준비를 시작해요.") },
  IPCHUN: { name: tk("입춘"), desc: tk("봄이 시작된다는 날이에요. 겨울을 견딘 매운 나물로 입맛을 깨우는 풍습이 있어요.") },
  USU: { name: tk("우수"), desc: tk("눈이 비로 바뀌고 얼음이 녹기 시작해요. 장 담글 날을 고르는 집이 많아요.") },
  GYEONGCHIP: { name: tk("경칩"), desc: tk("겨울잠 자던 개구리가 깨어난다는 때예요. 땅이 풀리며 봄나물이 본격적으로 나와요.") },
  CHUNBUN: { name: tk("춘분"), desc: tk("낮과 밤의 길이가 거의 같아지는 날이에요. 이 무렵부터 밭일이 바빠져요.") },
  CHEONGMYEONG: { name: tk("청명"), desc: tk("하늘이 맑고 밝아진다는 뜻이에요. 나무를 심고, 한식 무렵 찬 음식을 먹기도 해요.") },
  GOGU: { name: tk("곡우"), desc: tk("곡식을 깨우는 봄비가 내리는 때예요. 볍씨를 담그고 첫 찻잎을 따요.") },
  IPHA: { name: tk("입하"), desc: tk("여름의 문턱이에요. 초록이 짙어지고 보리 이삭이 패기 시작해요.") },
  SOMAN: { name: tk("소만"), desc: tk("햇볕이 넉넉해 모든 것이 조금씩 차오르는 때예요. 모내기를 시작해요.") },
  MANGJONG: { name: tk("망종"), desc: tk("보리는 거두고 벼는 심는 바쁜 때예요. 매실이 익어 청과 담금 준비를 해요.") },
  HAJI: { name: tk("하지"), desc: tk("낮이 가장 긴 날이에요. 갓 캔 감자를 쪄 먹는 집이 많아요.") },
  SOSEO: { name: tk("소서"), desc: tk("작은 더위와 함께 장마가 이어지는 때예요. 밀로 만든 음식이 맛있는 철이라고들 해요.") },
  DAESEO: { name: tk("대서"), desc: tk("한 해 중 가장 더운 때예요. 기운을 북돋는 국물과 시원한 과일을 챙겨요.") },
  IPCHU: { name: tk("입추"), desc: tk("가을이 들어선다는 날이지만 늦더위가 남아 있어요. 김장용 무·배추 씨를 뿌려요.") },
  CHEOSEO: { name: tk("처서"), desc: tk("더위가 한풀 꺾이는 때예요. 아침저녁 바람이 선선해져요.") },
  BAENGNO: { name: tk("백로"), desc: tk("풀잎에 흰 이슬이 맺히는 때예요. 곡식과 과일이 여물어 가요.") },
  CHUBUN: { name: tk("추분"), desc: tk("다시 낮과 밤이 같아지는 날이에요. 추수가 시작되고 햇곡식과 버섯이 나와요.") },
  HALLO: { name: tk("한로"), desc: tk("찬 이슬이 맺히는 때예요. 국화가 피고 단풍이 들기 시작해요.") },
  SANGGANG: { name: tk("상강"), desc: tk("서리가 내리기 시작해요. 감이 붉게 익고 겨울 채비를 서둘러요.") },
  IPDONG: { name: tk("입동"), desc: tk("겨울이 들어선다는 날이에요. 이 무렵 김장을 시작하는 집이 많아요.") },
  SOSEOL: { name: tk("소설"), desc: tk("첫눈이 올 만큼 추워지는 때예요. 시래기를 말리고 저장 음식을 갈무리해요.") },
  DAESEOL: { name: tk("대설"), desc: tk("큰 눈이 온다는 때예요. 따뜻한 국물과 갈무리해 둔 곡식으로 겨울을 나요.") },
  DONGJI: { name: tk("동지"), desc: tk("밤이 가장 긴 날이에요. 팥죽을 쑤어 나눠 먹으며 새해를 미리 맞아요.") },
};

/** 절기마다 붙는 제철 음식·풍습 낱말(서버와 같은 글) */
const SEASON_FOODS = new Set<string>([
  tk("시래깃국"), tk("동치미"), tk("굴"), tk("떡국"), tk("청국장"), tk("명태"), tk("오신채"), tk("냉이"), tk("달래"),
  tk("장 담그기"), tk("오곡밥"), tk("묵은 나물"), tk("냉이된장국"), tk("달래무침"), tk("고로쇠 수액"), tk("쑥"), tk("봄동"), tk("미나리"),
  tk("쑥떡"), tk("화전"), tk("주꾸미"), tk("우전차"), tk("두릅"), tk("조기"), tk("쑥버무리"), tk("죽순"), tk("완두콩"),
  tk("보리"), tk("씀바귀"), tk("매실"), tk("보리밥"), tk("감자"), tk("햇감자"), tk("오이"), tk("애호박"),
  tk("밀국수"), tk("수제비"), tk("오이지"), tk("삼계탕"), tk("수박"), tk("참외"), tk("복숭아"), tk("옥수수"), tk("가지"),
  tk("포도"), tk("고추"), tk("배"), tk("전어"), tk("햅쌀"), tk("버섯"), tk("고구마"), tk("국화전"), tk("추어탕"), tk("대추"),
  tk("감"), tk("사과"), tk("고등어"), tk("김장"), tk("배추"), tk("무"), tk("시래기"), tk("유자"), tk("굴국밥"), tk("귤"), tk("시금치"),
  tk("팥죽"), tk("새알심"),
]);

function termEntry(term: Pick<SolarTerm, "name" | "code">) {
  if (term.code && SOLAR_TERM_TEXT[term.code]) return SOLAR_TERM_TEXT[term.code];
  return Object.values(SOLAR_TERM_TEXT).find((e) => e.name === term.name);
}

/** 절기 이름·설명·음식을 화면 언어로(모르는 절기면 서버 글 그대로) */
export function solarTermText(term: Pick<SolarTerm, "name" | "description" | "code"> & { foods?: string[] }): { name: string; description: string; foods: string[] } {
  const e = termEntry(term);
  // 서버 설명이 우리 사본과 다르면(서버가 글을 고친 경우) 한국어 화면은 서버 글을 쓴다
  const description = e && (!isKo() || e.desc === term.description) ? t(e.desc) : term.description;
  return {
    name: e ? t(e.name) : term.name,
    description,
    foods: (term.foods ?? []).map((f) => (SEASON_FOODS.has(f) ? t(f) : f)),
  };
}

// ───────── 발효 배치 ─────────

/** 홈 '이어서 하기'의 다음 할 일. code가 있으면 번역, 없으면(타임라인 항목) 그대로 */
export function nextActionText(a: { text: string; code?: string | null }): string {
  if (a.code === "FEED") return t("발효종에 먹이를 줘요");
  return a.text;
}

const TREND_TEXT: Record<string, string> = {
  NO_DATA_NONE: tk("비중을 두 번 이상 기록하면 발효 흐름을 알려 드려요"),
  NO_DATA_ONE: tk("한 번 더 비중을 재면 발효가 잘 되는지 알려 드려요"),
  SLOWING: tk("발효가 느려지고 있어요. 곧 끝나 가는 신호일 수 있어요"),
  STABLE: tk("비중이 거의 변하지 않아요. 발효가 끝난 것 같아요. 하루 이틀 더 재서 같으면 걸러도 돼요"),
  STALLED: tk("아직 단맛이 남았는데 발효가 멈춘 것 같아요. 따뜻한 곳(권장 온도)으로 옮기고 살살 저어 보세요"),
};

/** 배치 종류 이름(서버 BatchStats.KIND_NAME과 같은 글) */
const BATCH_KIND_NAME: Record<string, string> = {
  MAKGEOLLI: tk("막걸리"), YAKJU: tk("약주"), WINE: tk("와인"), MEAD: tk("미드(벌꿀술)"), CIDER: tk("사이다(사과술)"), BEER: tk("맥주"),
  KOMBUCHA: tk("콤부차"), KIMCHI: tk("김치"), JANG: tk("장"), SOURDOUGH_STARTER: tk("사워도우 발효종"), BREAD: tk("빵 반죽"), OTHER: tk("발효"),
};

const num = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(Math.round(n * 10) / 10));

/** 발효 흐름 한 줄. 한국어거나 code가 없으면 서버 글 */
export function batchTrendText(s: Pick<BatchStats, "trendText" | "trendCode" | "pointsPerDay">): string {
  if (isKo() || !s.trendCode) return s.trendText;
  if (s.trendCode === "ACTIVE") return t("활발하게 발효되고 있어요. 단맛이 하루에 {n}포인트씩 줄고 있어요", { n: num(s.pointsPerDay) });
  const k = TREND_TEXT[s.trendCode];
  return k ? t(k) : s.trendText;
}

/** 온도 경고 한 줄(없으면 undefined). 한국어거나 code가 없으면 서버 글 */
export function batchTempWarning(s: Pick<BatchStats, "tempWarning" | "tempWarningCode" | "lastTempC" | "tempMin" | "tempMax">, kind?: string | null): string | undefined {
  if (!s.tempWarning) return undefined;
  if (isKo() || !s.tempWarningCode) return s.tempWarning;
  const vars = { temp: num(s.lastTempC), kind: t(BATCH_KIND_NAME[kind ?? "OTHER"] ?? BATCH_KIND_NAME.OTHER), min: num(s.tempMin), max: num(s.tempMax) };
  return s.tempWarningCode === "TOO_COLD"
    ? t("지금 {temp}°C예요. {kind}은(는) 보통 {min}~{max}°C에서 잘 돼요. 너무 차가우면 발효가 느려지거나 멈춰요", vars)
    : t("지금 {temp}°C예요. {kind}은(는) 보통 {min}~{max}°C에서 잘 돼요. 너무 따뜻하면 시큼하거나 이상한 냄새가 날 수 있어요", vars);
}

// ───────── 요금제 ─────────

/** 요금제 이름(서버 PlanCatalog와 같은 글) */
const PLAN_NAME: Record<string, string> = { FREE: tk("무료"), PLUS: tk("플러스"), FAMILY: tk("패밀리"), MASTER: tk("마스터 패스") };
const PLAN_FEATURES = new Set<string>([
  tk("모든 무료 레시피와 요리 모드"), tk("발효 기록 3개"), tk("AI 재료 추천 월 3회"), tk("광고는 목록에만(요리 중에는 없음)"),
  tk("광고 없음"), tk("구독 레시피 전체"), tk("AI 재료 추천 무제한"), tk("발효 기록 무제한"), tk("오프라인 저장"), tk("식단·장보기 자동 정리"),
  tk("플러스의 모든 것"), tk("가족 4명까지"), tk("공유 장볼 목록"), tk("보호자 설정"),
  tk("마스터 패스 포함 클래스 전체 시청"), tk("셰프 라이브 다시보기"), tk("클래스·체험 10% 할인"),
]);

/** 요금제 이름. 한국어 화면은 서버 이름 그대로 */
export function planName(p: Pick<Plan, "code" | "name">): string {
  if (isKo()) return p.name;
  const k = PLAN_NAME[p.code];
  return k ? t(k) : p.name;
}

/** 요금제 혜택 한 줄. 알려진 글이면 번역 */
export function planFeature(f: string): string {
  return PLAN_FEATURES.has(f) ? t(f) : f;
}

// ───────── 주문 이름 ─────────

/** 서버가 만든 주문 이름("○○ 외 2건", "○○ 3명", "솥담 플러스 연간 구독")을 화면 언어로. 한국어는 그대로 */
export function orderNameLabel(name: string | null | undefined): string {
  if (!name) return name ?? "";
  if (isKo()) return name;
  let m = /^(.*) 외 (\d+)건$/.exec(name);
  if (m) return t("{title} 외 {n}건", { title: m[1], n: m[2] });
  m = /^(.*) (\d+)명$/.exec(name);
  if (m) return t("{title} {n}명", { title: m[1], n: m[2] });
  m = /^솥담 (.+) (연간|월간) 구독$/.exec(name);
  if (m) {
    const ko = m[1];
    const code = Object.keys(PLAN_NAME).find((c) => PLAN_NAME[c] === ko);
    const plan = code ? t(PLAN_NAME[code]) : ko;
    return m[2] === "연간" ? t("솥담 {plan} 연간 구독", { plan }) : t("솥담 {plan} 월간 구독", { plan });
  }
  if (name === "솥담 파트너 프로 1개월") return t("솥담 파트너 프로 1개월");
  return name;
}

// ───────── 냉장고로 만들 요리: 이유 한 줄 ─────────

/** 한국어 화면은 서버 reason, 다른 언어는 reasonParts로 문장을 만든다 */
export function cookableReason(c: Pick<CookableRecipe, "reason" | "reasonParts">): string {
  const r = c.reasonParts;
  if (isKo() || !r) return c.reason;
  const missing = r.missing ?? [];
  const withAmount = (i: number) => {
    const a = r.missingAmounts?.[i];
    return a ? `${missing[i]} ${localizeAmount(a)}` : missing[i];
  };
  const count = r.missingCount ?? missing.length;
  const parts: string[] = [];
  switch (r.code) {
    case "READY": parts.push(t("가진 재료로 바로 만들 수 있어요.")); break;
    case "READY_SUBS": parts.push(t("주재료가 모두 있어요.")); break;
    case "ALMOST":
      if (missing.length <= 2) parts.push(t("{items}만 사면 만들 수 있어요.", { items: missing.map((_, i) => withAmount(i)).join(", ") }));
      else parts.push(t("{a}, {b} 등 {n}가지만 사면 만들 수 있어요.", { a: missing[0], b: missing[1], n: count }));
      break;
    case "SHOPPING":
      parts.push(t("주재료 {total}가지 중 {have}가지가 있어요.", { total: r.mainTotal ?? 0, have: r.mainCovered ?? 0 }));
      if (missing.length <= 2) parts.push(t("{items}을(를) 사면 만들 수 있어요.", { items: missing.join(", ") }));
      else parts.push(t("{a}, {b} 등 {n}가지를 더 사야 해요.", { a: missing[0], b: missing[1], n: count }));
      break;
    default: return c.reason;
  }
  if (r.subFrom && r.subTo) {
    parts.push(t("{from} 대신 {to}을(를) 쓰면 돼요.", { from: r.subFrom, to: r.subTo }));
    if (r.moreSubs) parts.push(t("바꿔 쓸 재료가 {n}가지 더 있어요.", { n: r.moreSubs }));
  }
  if (r.shortOf) parts.push(t("{name}은(는) 양이 조금 모자라요.", { name: r.shortOf }));
  if (r.expiring?.length) parts.push(t("기한이 가까운 {names}을(를) 먼저 쓸 수 있어요.", { names: r.expiring.join(", ") }));
  return parts.join(" ");
}
