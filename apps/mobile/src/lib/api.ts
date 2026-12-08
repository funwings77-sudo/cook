import { createApi, ApiClientError, serverErrorMessage, t } from "@sotdam/shared";
import { API_URL } from "./config";

/** 메모리에 올린 토큰(SecureStore에서 앱 시작 시 한 번 읽는다). */
let token: string | null = null;
export const setApiToken = (v: string | null) => {
  token = v;
};

/** 요청이 오래 걸리면 끊는다(백엔드가 꺼져 있을 때 무한 로딩 방지). */
const TIMEOUT_MS = 12_000;
const fetchWithTimeout: typeof fetch = (input, init) => {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(id));
};

export const api = createApi({ baseUrl: API_URL, getToken: () => token, fetchImpl: fetchWithTimeout });

export type ErrorKind = "offline" | "auth" | "adult" | "plan" | "limit" | "notFound" | "aiUnavailable" | "server";

export function errorKind(e: unknown): ErrorKind {
  if (e instanceof ApiClientError) {
    const code = e.body?.code;
    if (e.status === 401) return "auth";
    if (code === "ADULT_REQUIRED") return "adult";
    // FREE 한도(레시피 박스 4번째·전문가 상담)는 402, 잠긴 콘텐츠는 403 — 둘 다 구독 안내
    if (code === "PLAN_REQUIRED" || e.status === 402) return "plan";
    if (e.status === 429 || code === "LIMIT_REACHED") return "limit";
    if (code === "AI_UNAVAILABLE" || e.status === 503) return "aiUnavailable";
    if (e.status === 404) return "notFound";
    return "server";
  }
  // fetch 실패(TypeError)·타임아웃(AbortError)은 연결 문제로 본다.
  return "offline";
}

export function errorMessage(e: unknown): string {
  switch (errorKind(e)) {
    case "offline":
      return t("서버에 닿지 못했어요. 인터넷을 확인하고 다시 해 볼까요?");
    case "auth":
      return t("다시 로그인해 주세요.");
    case "adult":
      return t("성인 확인이 필요해요.");
    case "plan":
      return t("구독하면 볼 수 있어요.");
    case "limit":
      return (e instanceof ApiClientError && serverErrorMessage(e.body, e.status)) || t("쓸 수 있는 횟수를 다 썼어요.");
    case "aiUnavailable":
      return t("AI 도우미가 지금 쉬고 있어요. 링크나 글로 가져오기는 그대로 돼요.");
    case "notFound":
      return t("찾을 수 없어요. 지워졌을 수도 있어요.");
    default:
      // 한국어 화면은 서버의 자세한 말, 다른 언어는 code로 고른 말
      return (e instanceof ApiClientError && serverErrorMessage(e.body, e.status)) || t("잠시 문제가 생겼어요. 조금 뒤에 다시 해 주세요.");
  }
}

/** 서버 오류의 code(없으면 undefined) */
export const errorCode = (e: unknown): string | undefined => (e instanceof ApiClientError ? e.body?.code : undefined);
export const errorFields = (e: unknown): Record<string, string> | undefined => (e instanceof ApiClientError ? e.body?.fields : undefined);
