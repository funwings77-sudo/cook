/** v6 엔드포인트 — createApi가 기존 네임스페이스에 합친다. 기준 경로 /api/v1. */
import type { Http } from "./v3api";
import type { PublicImportStatus, RecipeCredit, RecipeText } from "./v6";

export function v6Endpoints({ get, post }: Http) {
  return {
    recipes: {
      /** 요리 모드: 단계·준비물을 고른 언어로(ko는 본문 그대로, 다른 언어는 AI 번역 — 서버가 저장해 두고 다시 쓴다) */
      text: (idOrSlug: number | string, lang: string) => get<RecipeText>(`/recipes/${idOrSlug}/text?lang=${encodeURIComponent(lang)}`),
    },
    credits: {
      /** 공개: 레시피 출처(이름·라이선스·주소·표기 문구·레시피 수) */
      recipes: () => get<RecipeCredit[]>("/credits/recipes"),
    },
    master: {
      /** 공개 레시피 가져오기 현황(출처별 수·중복 제외·건너뜀·마지막 실행·새 재료 후보) */
      publicImport: () => get<PublicImportStatus>("/master/public-import"),
      /** 레시피 숨기기/다시 보이기(공개·크리에이터 레시피 모두). 다시 가져와도 숨긴 채로 둔다 */
      hideRecipe: (id: number) => post<{ id: number; status: "HIDDEN" }>(`/master/recipes/${id}/hide`),
      unhideRecipe: (id: number) => post<{ id: number; status: "PUBLISHED" }>(`/master/recipes/${id}/unhide`),
    },
  };
}
