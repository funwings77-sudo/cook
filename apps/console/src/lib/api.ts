"use client";
import { ApiClientError, createApi } from "@sotdam/shared";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000";

export const TOKEN_KEY = "sotdam.console.token";
export const USER_KEY = "sotdam.console.user";
export const UNAUTHORIZED_EVENT = "sotdam:unauthorized";

export function readToken(): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

/** 401을 받으면 세션을 정리하도록 앱 전체에 알린다(AuthProvider가 듣는다). */
const fetchWith401: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (res.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  return res;
};

export const api = createApi({ baseUrl: API_URL, getToken: readToken, fetchImpl: fetchWith401 });

const CODE_MESSAGE: Record<string, string> = {
  UNAUTHORIZED: "로그인이 필요해요. 다시 로그인해 주세요.",
  FORBIDDEN: "이 작업을 할 권한이 없어요.",
  NOT_FOUND: "찾을 수 없어요. 이미 삭제되었을 수 있어요.",
  CONFLICT: "다른 변경과 충돌했어요. 새로고침 후 다시 시도해 주세요.",
  VALIDATION: "입력값을 확인해 주세요.",
  SAFETY_BLOCKED: "안전 기준에 맞지 않는 내용이 있어요.",
  LIMIT_REACHED: "이용 한도에 도달했어요.",
};

/** 화면에 보여 줄 한국어 오류 문장. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiClientError) {
    const msg = e.body?.message?.trim();
    if (msg) return msg;
    return CODE_MESSAGE[e.body?.code] ?? `요청을 처리하지 못했어요 (${e.status}).`;
  }
  if (e instanceof TypeError) return "서버에 연결할 수 없어요. 네트워크 상태나 API 서버 실행 여부를 확인해 주세요.";
  if (e instanceof SyntaxError) return "서버 응답을 읽지 못했어요.";
  if (e instanceof Error && e.message) return e.message;
  return "알 수 없는 오류가 났어요.";
}

export function fieldErrors(e: unknown): Record<string, string> {
  return e instanceof ApiClientError && e.body?.fields ? e.body.fields : {};
}

export function errorCode(e: unknown): string | undefined {
  return e instanceof ApiClientError ? e.body?.code : undefined;
}
