"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { askLogin, needsLogin, setLoginNavigator } from "@/lib/askLogin";
import { readToken } from "@/lib/storage";

/** 로그인 안 한 사람이 로그인 전용 화면으로 가는 링크를 누르면(메뉴 · 하단 탭 · 카드 어디서든) 먼저 알리고 로그인으로 보낸다. */
export function LoginGate() {
  const router = useRouter();
  useEffect(() => setLoginNavigator((href) => router.push(href)), [router]);
  useEffect(() => {
    const on = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || readToken()) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!a || a.target === "_blank" || !needsLogin(a.href)) return;
      e.preventDefault();
      e.stopPropagation();
      const u = new URL(a.href);
      askLogin(u.pathname + u.search + u.hash);
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, []);
  return null;
}
