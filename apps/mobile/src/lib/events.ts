import type { EngagementType } from "@sotdam/shared";
import { api } from "./api";
import { isLoggedIn } from "./session";

/** 참여 이벤트(크리에이터 배분 근거). 로그인했을 때만, 실패는 조용히 넘긴다. */
export function track(recipeId: number, type: EngagementType, extra?: { dwellMs?: number; rating?: number; step?: number }) {
  if (!isLoggedIn()) return;
  api.recipes.event(recipeId, type, extra).catch(() => undefined);
}
