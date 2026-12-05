"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Role, User } from "@sotdam/shared";
import { api, TOKEN_KEY, UNAUTHORIZED_EVENT, USER_KEY } from "./api";

type AuthState = {
  ready: boolean;
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
  setUser: (u: User) => void;
};

const AuthContext = createContext<AuthState | null>(null);

export const MASTER_ROLES: Role[] = ["SUPER_MASTER", "ADMIN"];
export const STUDIO_ROLES: Role[] = ["CREATOR", "BUSINESS"];

export function hasAny(user: User | null | undefined, roles: Role[]): boolean {
  return !!user && user.roles.some((r) => roles.includes(r));
}

/** 로그인 직후 갈 곳. 마스터 역할이 우선. */
export function homeFor(user: User | null | undefined): string {
  if (!user) return "/login";
  if (hasAny(user, MASTER_ROLES)) return "/master";
  if (hasAny(user, STUDIO_ROLES)) return "/studio";
  return "/login";
}

export const roleLabel: Record<Role, string> = {
  SUPER_MASTER: "슈퍼 마스터",
  ADMIN: "관리자",
  BUSINESS: "사업자",
  CREATOR: "크리에이터",
  USER: "일반 회원",
};
const ROLE_ORDER: Role[] = ["SUPER_MASTER", "ADMIN", "BUSINESS", "CREATOR", "USER"];
export function topRole(user: User): Role {
  return ROLE_ORDER.find((r) => user.roles.includes(r)) ?? "USER";
}

function readUser(): User | null {
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch { return null; }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUserState] = useState<User | null>(null);

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
    } catch { /* 저장소 접근 불가 */ }
    setUserState(null);
  }, []);

  const setUser = useCallback((u: User) => {
    try { window.localStorage.setItem(USER_KEY, JSON.stringify(u)); } catch { /* noop */ }
    setUserState(u);
  }, []);

  useEffect(() => {
    const token = window.localStorage.getItem(TOKEN_KEY);
    const cached = token ? readUser() : null;
    setUserState(cached);
    setReady(true);
    if (token) {
      // 역할 변경을 반영하기 위해 조용히 다시 읽는다. 서버가 꺼져 있으면 캐시를 유지.
      api.auth.me().then(setUser).catch(() => {});
    }
    const onUnauthorized = () => { if (window.localStorage.getItem(TOKEN_KEY)) clear(); };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [clear, setUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.auth.login({ email, password });
    window.localStorage.setItem(TOKEN_KEY, res.accessToken);
    setUser(res.user);
    return res.user;
  }, [setUser]);

  const value = useMemo(() => ({ ready, user, login, logout: clear, setUser }), [ready, user, login, clear, setUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider가 필요해요");
  return ctx;
}
