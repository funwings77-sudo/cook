import { createApi } from "@sotdam/shared";
import { API_URL, SERVER_API_URL } from "./config";
import { askLogin } from "./askLogin";
import { readToken } from "./storage";

/** 사람이 누른 일이 아니거나(보기 · 요리 기록), 401 을 화면이 스스로 처리하는 주소 */
const QUIET_401 = /\/(auth\/|search\/log|ai\/substitute|payments\/|recipes\/\d+\/events|classes\/\d+\/(watch|lessons))/;

/** 브라우저용: 로그인 토큰을 붙여 보낸다. 쓰는 요청이 401 이면(로그인이 풀림) 알리고 로그인으로 보낸다. */
export const api = createApi({
  baseUrl: API_URL,
  getToken: () => readToken(),
  fetchImpl: async (input, init) => {
    const res = await fetch(input, init);
    if (res.status === 401 && typeof window !== "undefined" && (init?.method ?? "GET") !== "GET" && !QUIET_401.test(String(input))) askLogin();
    return res;
  },
});

/** 서버 컴포넌트용: 공개 데이터만(토큰 없음). 너무 오래 기다리지 않도록 시간 제한을 둔다. */
export const serverApi = createApi({
  baseUrl: SERVER_API_URL,
  fetchImpl: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(4000) }),
});
