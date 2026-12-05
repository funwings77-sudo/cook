import { ApiClientError } from "@sotdam/shared";

export type ErrorKind = "offline" | "unauthorized" | "adult" | "plan" | "limit" | "notfound" | "safety" | "other";

export function errorKind(e: unknown): ErrorKind {
  if (e instanceof ApiClientError) {
    const code = e.body?.code;
    if (e.status === 401) return "unauthorized";
    if (code === "ADULT_REQUIRED") return "adult";
    if (code === "PLAN_REQUIRED" || e.status === 402) return "plan";
    if (e.status === 429 || code === "LIMIT_REACHED") return "limit";
    if (e.status === 404) return "notfound";
    if (code === "SAFETY_BLOCKED") return "safety";
    return "other";
  }
  if (e instanceof Error && e.message === "notfound") return "notfound";
  // 화면에서 먼저 막은 오류(new Error("쉬운 말"))는 그 말을 그대로 보여 준다
  if (e instanceof Error && e.message && !(e instanceof TypeError) && e.name !== "AbortError" && e.name !== "TimeoutError" && e.name !== "SyntaxError" && e.message !== "offline") return "other";
  // fetch 자체가 실패(서버 꺼짐, 네트워크 끊김, 시간 초과, JSON 아님)
  return "offline";
}

export function errorMessage(e: unknown): string {
  switch (errorKind(e)) {
    case "offline": return "서버에 연결할 수 없어요. 잠시 뒤 다시 해 봐요.";
    case "unauthorized": return "로그인이 필요해요.";
    case "adult": return "성인 확인을 한 사람만 볼 수 있어요.";
    case "plan": return "구독하면 볼 수 있어요.";
    case "limit": return "이번 달에 쓸 수 있는 횟수를 다 썼어요.";
    case "notfound": return "찾는 것이 없어요.";
    case "safety": return (e as ApiClientError).body?.message || "안전 기준에 맞지 않아요.";
    default:
      if (e instanceof ApiClientError) return e.body?.message || "문제가 생겼어요. 다시 해 봐요.";
      return (e as Error)?.message || "문제가 생겼어요. 다시 해 봐요.";
  }
}
