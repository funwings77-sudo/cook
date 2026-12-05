import { cache } from "react";
import type { RecipeDetail } from "@sotdam/shared";
import { serverApi } from "@/lib/api";
import { errorKind, type ErrorKind } from "@/lib/errors";

export type RecipeResult = { recipe: RecipeDetail; error?: undefined } | { recipe?: undefined; error: ErrorKind };

/** 서버에서 공개 레시피를 한 번만 불러온다(메타데이터와 본문이 같이 씀). API가 꺼져도 터지지 않는다. */
export const getRecipe = cache(async (slug: string): Promise<RecipeResult> => {
  try {
    return { recipe: await serverApi.recipes.get(slug) };
  } catch (e) {
    return { error: errorKind(e) };
  }
});
