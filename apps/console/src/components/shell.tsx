"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Role } from "@sotdam/shared";
import { hasAny, homeFor, roleLabel, topRole, useAuth } from "@/lib/auth";
import { NotificationBell } from "./notifications";
import { Button, cx, Loading } from "./ui";

export type NavItem = { href: string; label: string; exact?: boolean };
export type NavGroup = { title?: string; items: NavItem[] };

/** 역할 확인: 로그인 안 했으면 /login, 역할이 다르면 맞는 곳으로. */
export function RoleGuard({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { ready, user } = useAuth();
  const router = useRouter();
  const ok = hasAny(user, allow);
  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/login");
    else if (!ok) router.replace(homeFor(user));
  }, [ready, user, ok, router]);
  if (!ready || !ok) {
    return (
      <div className="mx-auto max-w-md px-6 py-24">
        <Loading rows={3} label="권한 확인 중" />
      </div>
    );
  }
  return <>{children}</>;
}

const SIDEBAR_KEY = "sotdam.console.sidebar-collapsed";

export function Shell({ area, nav, children }: { area: string; nav: NavGroup[]; children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // §9 넓은 화면에서는 사이드바를 접을 수 있다(기억해 둔다).
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  // 화면이 바뀔 때 조용한 페이드(다시 마운트하지 않아 작성 중인 상태는 그대로).
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = mainRef.current;
    if (!el || typeof el.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: "ease-out" });
  }, [pathname]);
  useEffect(() => {
    try { setCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === "1"); } catch { /* noop */ }
  }, []);
  const toggleCollapsed = () => setCollapsed((c) => {
    try { window.localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1"); } catch { /* noop */ }
    return !c;
  });

  const isActive = (it: NavItem) => (it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + "/"));
  const role = user ? topRole(user) : "USER";

  return (
    <div className={cx("min-h-dvh lg:grid", collapsed ? "lg:grid-cols-[1fr]" : "lg:grid-cols-[240px_1fr]")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">본문으로 건너뛰기</a>
      {/* 사이드바 */}
      <aside
        id="sidebar"
        className={cx(
          "fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-olive text-white transition-transform duration-[280ms] lg:sticky lg:top-0 lg:h-dvh lg:w-auto lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
          collapsed && "lg:hidden",
        )}
      >
        <div className="flex items-center justify-between px-5 pb-4 pt-5">
          <Link href={homeFor(user)} className="block">
            <span className="font-serif text-[22px] font-bold tracking-[-0.02em]">솥담</span>
            <span className="ml-2 text-[12px] font-semibold text-white/60">{area}</span>
          </Link>
          <button type="button" className="rounded-full p-1.5 text-white/80 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="메뉴 닫기">✕</button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-6" aria-label={`${area} 메뉴`}>
          {nav.map((g, gi) => (
            <div key={gi} className="mb-3">
              {g.title && <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-white/50">{g.title}</p>}
              <ul className="space-y-0.5">
                {g.items.map((it) => {
                  const active = isActive(it);
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        aria-current={active ? "page" : undefined}
                        className={cx(
                          "flex items-center gap-2 rounded-[12px] px-3 py-2 text-[14px] font-medium transition",
                          active ? "bg-white text-olive font-bold" : "text-white/85 hover:bg-white/10",
                        )}
                      >
                        {active && <span className="size-1.5 rounded-full bg-saffron" aria-hidden />}
                        {it.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        {user && hasAny(user, ["SUPER_MASTER", "ADMIN"]) && hasAny(user, ["CREATOR", "BUSINESS"]) && (
          <div className="border-t border-white/10 px-5 py-3 text-[12px]">
            <Link className="text-white/70 underline-offset-2 hover:underline" href={area.includes("스튜디오") ? "/master" : "/studio"}>
              {area.includes("스튜디오") ? "마스터 콘솔로 이동" : "스튜디오로 이동"}
            </Link>
          </div>
        )}
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 backdrop-blur lg:px-8">
          <button
            type="button"
            className="rounded-full p-2 hover:bg-stone lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="메뉴 열기"
            aria-controls="sidebar"
            aria-expanded={open}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
          <div className="hidden items-center gap-2 lg:flex">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="inline-flex size-12 items-center justify-center rounded-full hover:bg-stone"
              aria-label={collapsed ? "메뉴 펼치기" : "메뉴 접기"}
              aria-controls="sidebar"
              aria-expanded={!collapsed}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
                <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
                <path d="M7.5 3.5v13" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </button>
            <span className="text-[13px] text-muted">{collapsed ? <span className="font-serif text-[16px] font-bold text-ink">솥담 <span className="font-sans text-[12px] font-semibold text-muted">{area}</span></span> : area}</span>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <span className={cx("rounded-full px-2.5 py-0.5 text-[12px] font-bold", role === "SUPER_MASTER" ? "bg-ink text-white" : role === "ADMIN" ? "bg-olive text-white" : "bg-sage text-olive")}>
              {roleLabel[role]}
            </span>
            <span className="hidden max-w-[180px] truncate text-[14px] font-semibold sm:inline">{user?.displayName}</span>
            <Button size="sm" variant="ghost" onClick={() => { logout(); router.replace("/login"); }}>로그아웃</Button>
          </div>
        </header>
        <main id="main" ref={mainRef} className="mx-auto w-full max-w-[1280px] px-4 py-8 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
