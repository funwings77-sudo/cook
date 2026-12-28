"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { AuthResponse, User } from "@sotdam/shared";
import { api } from "./api";
import { errorKind } from "./errors";
import { syncSavedIds } from "./saved";
import { readJson, readToken, removeKey, writeJson, writeToken } from "./storage";

interface AuthState {
  user: User | null;
  token: string | null;
  /** 처음 localStorage를 읽기 전에는 false — 로그인 여부를 모를 때 깜빡임을 막는다. */
  ready: boolean;
  signIn: (res: AuthResponse) => void;
  signOut: () => void;
  setUser: (u: User) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const setUser = useCallback((u: User) => { setUserState(u); writeJson("user", u); }, []);

  const signOut = useCallback(() => {
    writeToken(null); removeKey("user"); removeKey("savedIds");
    setToken(null); setUserState(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!readToken()) return;
    try { setUser(await api.auth.me()); }
    catch (e) { if (errorKind(e) === "unauthorized") signOut(); /* 서버가 꺼져 있으면 저장된 정보로 계속 */ }
  }, [setUser, signOut]);

  useEffect(() => {
    const t = readToken();
    setToken(t);
    if (t) setUserState(readJson<User | null>("user", null));
    setReady(true);
    if (t) void refresh();
  }, [refresh]);

  // 하트(찜) 표시를 이 계정의 서버 목록에 맞춘다
  useEffect(() => { if (token) void syncSavedIds().catch(() => undefined); }, [token]);

  const signIn = useCallback((res: AuthResponse) => {
    writeToken(res.accessToken); setToken(res.accessToken); setUser(res.user);
  }, [setUser]);

  const value = useMemo(() => ({ user, token, ready, signIn, signOut, setUser, refresh }), [user, token, ready, signIn, signOut, setUser, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider 안에서만 쓸 수 있어요");
  return ctx;
}

/** 광고는 FREE·비로그인에게만 보인다. */
export const showsAds = (u: User | null) => !u || u.plan === "FREE";
