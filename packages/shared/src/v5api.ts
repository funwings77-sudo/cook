/** v5 엔드포인트 — createApi가 기존 네임스페이스에 합친다. 기준 경로 /api/v1. */
import type { Http } from "./v3api";
import type { CookableQuery, CookableResult, PantryEntry, PantryRecognize } from "./v5";

export function v5Endpoints({ get, post, put }: Http) {
  return {
    pantry: {
      /** 정밀 분석: 비로그인도 items로 쓸 수 있다(저장은 안 함). 1분에 30번까지(429 LIMIT_REACHED) */
      cookable: (q: CookableQuery) => post<CookableResult>("/pantry/cookable", q),
      /** 적은 말들을 재료 사전으로 알아보기(입력창 자동 완성·확인용) */
      recognize: (inputs: string[]) => post<PantryRecognize[]>("/pantry/recognize", { inputs }),
      /** 두는 곳·양·기한까지 담은 내 냉장고. 기존 pantry.get/set(이름 목록)과 같은 데이터를 본다 */
      entries: () => get<PantryEntry[]>("/me/pantry/entries"),
      saveEntries: (items: PantryEntry[]) => put<PantryEntry[]>("/me/pantry/entries", { items }),
    },
  };
}
