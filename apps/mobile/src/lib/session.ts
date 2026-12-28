import { useSyncExternalStore } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { t } from "@sotdam/shared";
import { API_URL } from "./config";
import type { AuthResponse, User } from "@sotdam/shared";
import { api, errorKind, setApiToken } from "./api";
import { keys, tokenStore } from "./storage";
import { createPersistedStore, useStore } from "./store";
import { prefsStore } from "./prefs";
import { pantryStore, savedIdsStore } from "./offline";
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

/** SNS 간편 로그인(카카오 · 네이버 · 구글 · LINE): 서버가 연 로그인 화면을 앱 안 브라우저로 띄우고,
 *  sotdam://auth?code=… 로 돌아오면 이 기기만 아는 verifier 와 함께 로그인 토큰으로 바꾼다.
 *  돌려주는 값: "ok" · "cancelled" · "age"(처음 가입하는 계정인데 만 14세 이상 확인이 없음 → 확인 받고 over14 로 다시), 그 밖의 실패는 Error. */
export async function loginWithSns(provider: string, over14 = false): Promise<"ok" | "cancelled" | "age"> {
  const verifier = b64url(Crypto.getRandomBytes(32));
  const challenge = (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const q = `client=app&challenge=${encodeURIComponent(challenge)}&over14=${over14}`;
  const res = await WebBrowser.openAuthSessionAsync(`${API_URL}/auth/oauth/${provider}/start?${q}`, SNS_RETURN);
  if (res.type !== "success") return "cancelled";
  const params = new URL(res.url.replace(/^sotdam:\/\//, "https://app.local/")).searchParams;
  const code = params.get("code");
  const error = params.get("error");
  if (error === "cancelled") return "cancelled";
  if (error === "age") return "age";
  if (!code) throw new Error(error === "suspended" ? t("이용이 정지된 계정이에요. 고객센터에 문의해 주세요.") : t("SNS 로그인에 실패했어요. 잠시 뒤 다시 시도해 주세요."));
  await afterAuth(await api.auth.oauthExchange({ code, verifier }));
  return "ok";
}

const SNS_RETURN = "sotdam://auth";

function b64url(bytes: Uint8Array): string {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = [abc[(n >> 18) & 63], abc[(n >> 12) & 63], abc[(n >> 6) & 63], abc[n & 63]];
    out += chars.slice(0, Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6))).join("");
  }
  return out;
}

export async function signup(email: string, password: string, displayName: string, over14: boolean) {
  await afterAuth(await api.auth.signup({ email, password, displayName, over14 }));
}

export async function logout() {
  // 토큰이 살아 있을 때 이 기기 푸시 등록부터 지운다.
  await unregisterPush();
  setUnread(0);
  await tokenStore.clear();
  setApiToken(null);
  sessionStore.set({ user: null });
  savedIdsStore.set([]);
  purchasesLogOut();
}

export function setUser(user: User) {
  sessionStore.set({ user });
}

// ── 로그인 화면으로 가는 문. 로그인 화면은 지금 화면 위에 뜨므로 닫히면 누르던 자리로 돌아온다.
let loginOpen = false;
let asking = false;
let afterLogin: (() => void) | undefined;
const loginListeners = new Set<() => void>();
const setLoginOpen = (v: boolean) => {
  loginOpen = v;
  loginListeners.forEach((l) => l());
};
/** 로그인 화면이 떠 있는지. 아래에서 올라오는 시트(Modal)는 로그인 화면을 가리므로 그동안 비켜 있다가 되돌아온다. */
export const useLoginOpen = () =>
  useSyncExternalStore((l) => {
    loginListeners.add(l);
    return () => loginListeners.delete(l);
  }, () => loginOpen, () => loginOpen);

/** '로그인' 버튼처럼 이미 로그인하려고 누른 곳: 알림 없이 바로 로그인 화면으로. */
export function openLogin(reason?: string, after?: () => void) {
  if (loginOpen) return;
  afterLogin = after;
  setLoginOpen(true);
  // 떠 있던 시트가 먼저 닫힌 뒤에 연다
  setTimeout(() => router.push({ pathname: "/login", params: reason ? { reason } : {} }), 120);
}

/** 로그인 화면이 닫힐 때(login.tsx). 로그인했으면 가려던 곳으로 이어 간다. */
export function loginClosed() {
  const go = afterLogin;
  afterLogin = undefined;
  setLoginOpen(false);
  if (go && isLoggedIn()) setTimeout(go, 350); // 로그인 화면이 내려간 뒤
}

/**
 * 계정이 필요한 순간에만 로그인을 묻는다: 알림 "로그인 후 이용하실 수 있어요." → 로그인 화면 → 누르던 자리로.
 * after 를 주면 로그인한 뒤 그 일(가려던 화면 열기)까지 이어서 한다.
 */
export function requireLogin(reason: string, after?: () => void): boolean {
  if (isLoggedIn()) return true;
  if (asking || loginOpen) return false;
  asking = true;
  const done = (go: boolean) => {
    asking = false;
    if (go) openLogin(reason, after);
  };
  Alert.alert(t("로그인 후 이용하실 수 있어요."), reason, [
    { text: t("취소"), style: "cancel", onPress: () => done(false) },
    { text: t("로그인"), onPress: () => done(true) },
  ], { cancelable: true, onDismiss: () => { asking = false; } });
  return false;
}
