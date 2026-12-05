import { router } from "expo-router";
import type { AuthResponse, User } from "@sotdam/shared";
import { api, errorKind, setApiToken } from "./api";
import { keys, tokenStore } from "./storage";
import { createPersistedStore, useStore } from "./store";
import { prefsStore } from "./prefs";
import { pantryStore } from "./offline";
import { purchasesLogIn, purchasesLogOut } from "./purchases";
import { registerPush, unregisterPush } from "./push";
import { refreshUnread, setUnread } from "./inbox";

/** 로그인 상태. 사용자 정보는 오프라인에서도 보이게 캐시한다(토큰은 SecureStore에만). */
type Session = { user: User | null };
export const sessionStore = createPersistedStore<Session>(keys.user, { user: null });

export const useUser = () => useStore(sessionStore, (s) => s.user);
export const useIsPaid = () => useStore(sessionStore, (s) => !!s.user && s.user.plan !== "FREE");
export const useIsAdult = () => useStore(sessionStore, (s) => !!s.user?.adultVerified);
export const isLoggedIn = () => !!sessionStore.get().user;

export async function hydrateSession() {
  await sessionStore.hydrate();
  const token = await tokenStore.get();
  setApiToken(token);
  if (!token) {
    sessionStore.set({ user: null });
    return;
  }
  const u = sessionStore.get().user;
  if (u) purchasesLogIn(String(u.id));
  refreshUser().catch(() => undefined);
  registerPush();
  refreshUnread(true);
}

export async function refreshUser(): Promise<User | null> {
  try {
    const user = await api.auth.me();
    sessionStore.set({ user });
    return user;
  } catch (e) {
    if (errorKind(e) === "auth") await logout();
    throw e;
  }
}

async function afterAuth(res: AuthResponse) {
  await tokenStore.set(res.accessToken);
  setApiToken(res.accessToken);
  sessionStore.set({ user: res.user });
  purchasesLogIn(String(res.user.id));
  registerPush();
  refreshUnread(true);

  // 처음 실행 때 고른 설정(못 먹는 재료·단위)을 계정으로 옮긴다. 서버 값이 비어 있을 때만.
  const p = prefsStore.get();
  if (res.user.avoidIngredients.length === 0 && (p.avoidIngredients.length > 0 || p.unit !== res.user.unit)) {
    api.auth
      .preferences({ avoidIngredients: p.avoidIngredients, unit: p.unit })
      .then((user) => sessionStore.set({ user }))
      .catch(() => undefined);
  } else {
    prefsStore.set((prev) => ({ ...prev, avoidIngredients: res.user.avoidIngredients, unit: res.user.unit }));
  }
  // 가진 재료: 기기와 서버를 합친다.
  api.pantry
    .get()
    .then((server) => {
      const merged = Array.from(new Set([...server, ...pantryStore.get()]));
      pantryStore.set(merged);
      if (merged.length !== server.length) api.pantry.set(merged).catch(() => undefined);
    })
    .catch(() => undefined);
}

export async function login(email: string, password: string) {
  await afterAuth(await api.auth.login({ email, password }));
}

export async function signup(email: string, password: string, displayName: string) {
  await afterAuth(await api.auth.signup({ email, password, displayName }));
}

export async function logout() {
  // 토큰이 살아 있을 때 이 기기 푸시 등록부터 지운다.
  await unregisterPush();
  setUnread(0);
  await tokenStore.clear();
  setApiToken(null);
  sessionStore.set({ user: null });
  purchasesLogOut();
}

export function setUser(user: User) {
  sessionStore.set({ user });
}

/** 저장·기록처럼 계정이 필요한 순간에만 로그인을 묻는다. */
export function requireLogin(reason: string): boolean {
  if (isLoggedIn()) return true;
  router.push({ pathname: "/login", params: { reason } });
  return false;
}
