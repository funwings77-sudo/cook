import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import type { RecipeCard, RecipeDetail } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "./api";
import { haptic } from "./haptics";
import { cacheSavedDetails, savedCards, savedIdsStore, saveOffline, unsaveOffline, useIsSaved, useSavedMap } from "./offline";
import { visibleCards } from "./recipes";
import { logout, requireLogin, useIsAdult, useUser } from "./session";
import { useStore } from "./store";
import { useAsync } from "./useAsync";
import { useOnline } from "./network";

/**
 * 레시피 찜(하트) — 카드 · 상세 · 찜목록이 모두 이것을 쓴다: 로그인 확인 → 기기에 저장(오프라인용 상세) + 서버 저장 → 알림.
 * 카드에는 상세가 없어서 저장할 때 상세를 한 번 불러온다. 인터넷이 없으면 기기에만 남는다(오프라인에서도 쓰게).
 */
export function useToggleSave(r: RecipeCard | RecipeDetail) {
  const saved = useIsSaved(r.id);
  const [busy, setBusy] = useState(false);
  const toggle = useCallback(async () => {
    if (!requireLogin(t("레시피를 저장하려면 로그인이 필요해요."))) return;
    if (busy) return;
    haptic.tap();
    setBusy(true);
    try {
      if (saved) {
        await api.recipes.unsave(r.id).catch(ignoreOffline);
        unsaveOffline(r.id);
        Alert.alert(t("찜 해제하였어요."));
      } else {
        const detail = "steps" in r ? r : await api.recipes.get(String(r.id));
        await api.recipes.save(r.id).catch(ignoreOffline);
        saveOffline(detail);
        Alert.alert(t("찜했어요."));
      }
    } catch (e) {
      if (errorKind(e) === "auth") {
        // 로그인이 풀린 경우: 알리고 로그인 화면으로
        await logout();
        requireLogin(t("레시피를 저장하려면 로그인이 필요해요."));
        return;
      }
      Alert.alert(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [busy, saved, r]);
  return { saved, toggle, busy };
}

function ignoreOffline(e: unknown) {
  if (errorKind(e) !== "offline") throw e;
}

/** 찜한 레시피: 기기 저장분 + (온라인) 서버 목록. 서버 저장분은 기기에도 받아 둔다. 하트를 끄면 바로 빠진다. */
export function useSavedRecipes() {
  const user = useUser();
  const adult = useIsAdult();
  const online = useOnline();
  const map = useSavedMap();
  const ids = useStore(savedIdsStore, (s) => s);
  const server = useAsync(
    async () => {
      const list = await api.recipes.saved();
      savedIdsStore.set(list.map((r) => r.id));
      return list;
    },
    [user?.id, online],
    !!user && online,
  );
  useEffect(() => {
    if (server.data?.length) cacheSavedDetails(server.data, (id) => api.recipes.get(id)).catch(() => undefined);
  }, [server.data]);
  const items = useMemo(() => {
    const local = savedCards(map);
    const have = new Set(local.map((r) => r.id));
    return visibleCards([...local, ...(server.data ?? []).filter((r) => !have.has(r.id) && ids.includes(r.id))], adult, true);
  }, [map, ids, server.data, adult]);
  return { items, loading: server.loading, error: server.error, reload: server.reload };
}
