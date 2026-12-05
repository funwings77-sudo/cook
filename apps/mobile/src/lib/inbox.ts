import { api } from "./api";
import { createPersistedStore, useStore } from "./store";

/** 안 읽은 알림 수(탭 배지·나 화면). 저장할 필요는 없지만 같은 구독 스토어를 쓴다. */
const unreadStore = createPersistedStore<{ count: number }>("sotdam.unread.v1", { count: 0 });
export const useUnread = () => useStore(unreadStore, (s) => s.count);
export const setUnread = (count: number) => unreadStore.set({ count: Math.max(0, count) });
export function refreshUnread(loggedIn: boolean) {
  if (!loggedIn) return setUnread(0);
  api.notifications
    .unread()
    .then((r) => setUnread(r.count))
    .catch(() => undefined);
}
