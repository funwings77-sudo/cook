import { createApi } from "@sotdam/shared";
import { API_URL, SERVER_API_URL } from "./config";
import { readToken } from "./storage";

/** 브라우저용: 로그인 토큰을 붙여 보낸다. */
export const api = createApi({ baseUrl: API_URL, getToken: () => readToken() });

/** 서버 컴포넌트용: 공개 데이터만(토큰 없음). 너무 오래 기다리지 않도록 시간 제한을 둔다. */
export const serverApi = createApi({
  baseUrl: SERVER_API_URL,
  fetchImpl: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(4000) }),
});
