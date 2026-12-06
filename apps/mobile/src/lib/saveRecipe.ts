import { useCallback, useState } from "react";
import type { RecipeCard, RecipeDetail } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "./api";
import { haptic } from "./haptics";
import { saveOffline, unsaveOffline, useIsSaved } from "./offline";
import { requireLogin } from "./session";

/**
 * 레시피 저장(하트) — 상세 화면과 같은 동작: 로그인 확인 → 기기에 저장(오프라인용 상세) + 서버 저장.
 * 카드에는 상세가 없어서 저장할 때 상세를 한 번 불러온다.
 */
export function useToggleSave(r: RecipeCard | RecipeDetail) {
  const saved = useIsSaved(r.id);
  const [busy, setBusy] = useState(false);
  const toggle = useCallback(async () => {
    if (!requireLogin(t("레시피를 저장하려면 로그인이 필요해요."))) return;
    if (busy) return;
    haptic.tap();
    if (saved) {
      unsaveOffline(r.id);
      api.recipes.unsave(r.id).catch(() => undefined);
      return;
    }
    setBusy(true);
    try {
      const detail = "steps" in r ? r : await api.recipes.get(String(r.id));
      saveOffline(detail);
      api.recipes.save(r.id).catch(() => undefined);
    } catch {
      // 상세를 못 불러와도 서버 저장은 시도(다음에 열면 기기에도 저장된다)
      api.recipes.save(r.id).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }, [busy, saved, r]);
  return { saved, toggle, busy };
}
