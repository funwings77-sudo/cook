"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BellIcon, HomeIcon, PanelIcon, PotIcon, SearchIcon, UserIcon } from "./Icons";
import { useAuth } from "@/lib/auth";
import { useUnreadCount } from "@/lib/notifications";
import { readJson, writeJson } from "@/lib/storage";

const tabs = [
  { href: "/", label: "홈", Icon: HomeIcon },
  { href: "/search", label: "찾기", Icon: SearchIcon },
  { href: "/kitchen", label: "내 주방", Icon: PotIcon },
  { href: "/me", label: "나", Icon: UserIcon },
] as const;
/** 자주 쓰는 것(항상 보임) */
const daily = [
  { href: "/shopping", label: "장보기", emoji: "🛒" },
  { href: "/plan", label: "식단", emoji: "🗓️" },
  { href: "/community", label: "커뮤니티", emoji: "💬" },
  { href: "/shorts", label: "숏폼", emoji: "🎬" },
] as const;
/** 더 보기(접힘) */
const more = [
  { href: "/tools", label: "도구", emoji: "🧮" },
  { href: "/guides", label: "가이드", emoji: "📖" },
  { href: "/ranking", label: "인기 순위", emoji: "🏆" },
  { href: "/seasonal", label: "제철", emoji: "🌿" },
  { href: "/classes", label: "클래스", emoji: "🎓" },
  { href: "/lives", label: "라이브", emoji: "📺" },
  { href: "/magazine", label: "매거진", emoji: "📰" },
  { href: "/testers", label: "체험단", emoji: "📦" },
  { href: "/drinks", label: "음료 페어링", emoji: "🍵" },
  { href: "/brew-recipes", label: "양조 레시피", emoji: "📚" },
  { href: "/experiences", label: "체험", emoji: "🍶" },
  { href: "/shop", label: "마켓", emoji: "🧺" },
  { href: "/jobs", label: "채용", emoji: "💼" },
] as const;
/** 내 주방 하위 화면(사이드바에서 내 주방 아래에 들여 씀) */
const kitchenSub = [
  { href: "/kitchen/inventory", label: "재고", emoji: "🧂" },
  { href: "/kitchen/tastings", label: "시음 기록", emoji: "🍶" },
  { href: "/brew-recipes", label: "양조 레시피", emoji: "📚" },
] as const;
export const moreLinks = [...daily, ...more];

function active(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}
export const isCookMode = (path: string | null) => !!path && /^\/recipes\/[^/]+\/cook/.test(path);
/** 결제 페이지는 한 가지 일에 집중하도록 메뉴를 숨긴다(앱 인앱 브라우저에서도 열린다). */
export const isFocusMode = (path: string | null) => isCookMode(path) || (!!path && path.startsWith("/checkout"));

function Badge({ n, className = "" }: { n: number; className?: string }) {
  if (n <= 0) return null;
  return <span className={`inline-flex min-w-5 items-center justify-center rounded-full bg-olive px-1.5 text-[12px] font-bold leading-5 text-white ${className}`}>{n > 99 ? "99+" : n}</span>;
}

/**
 * 모바일: 떠 있는 잉크색 알약 탭 막대(선택 탭만 사프란).
 * 태블릿: 위쪽 막대. 넓은 화면(1024px 이상): 왼쪽 접히는 사이드바(DESIGN §9).
 */
export function Nav() {
  const path = usePathname() ?? "/";
  const { user, ready } = useAuth();
  const unread = useUnreadCount(ready && !!user);
  const [collapsed, setCollapsed] = useState(false);
  const focus = isFocusMode(path);

  useEffect(() => setCollapsed(readJson<boolean>("sidebarCollapsed", false)), []);
  useEffect(() => {
    document.documentElement.style.setProperty("--sidebar-w", focus ? "0px" : collapsed ? "84px" : "248px");
  }, [collapsed, focus]);

  if (focus) return null;
  const toggle = () => { const next = !collapsed; setCollapsed(next); writeJson("sidebarCollapsed", next); };

  return (
    <>
      {/* 태블릿: 위쪽 막대 */}
      <header className="sticky top-0 z-40 hidden border-b border-line bg-paper/95 backdrop-blur md:block lg:hidden">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-[18px]">
          <Link href="/" className="font-serif text-2xl font-bold tracking-tight">솥담</Link>
          <nav aria-label="주요 메뉴" className="flex flex-1 items-center gap-1">
            {tabs.map(({ href, label, Icon }) => (
              <Link key={href} href={href} aria-current={active(path, href) ? "page" : undefined}
                className={`flex min-h-12 items-center gap-2 rounded-[20px] px-3 text-[15px] font-bold ${active(path, href) ? "bg-stone" : "text-muted hover:text-fg"}`}>
                <Icon size={20} /> {label}
              </Link>
            ))}
          </nav>
          <details className="relative">
            <summary className="flex min-h-12 cursor-pointer list-none items-center rounded-[20px] px-3 text-[15px] font-bold text-muted hover:text-fg">더 보기</summary>
            <nav aria-label="더 보기" className="absolute right-0 top-14 z-50 grid w-64 grid-cols-2 gap-1 rounded-[22px] border border-line bg-paper p-2 shadow-xl">
              {moreLinks.map(({ href, label, emoji }) => (
                <Link key={href} href={href} className="flex min-h-12 items-center gap-2 rounded-[14px] px-3 text-[15px] hover:bg-stone"><span aria-hidden>{emoji}</span>{label}</Link>
              ))}
            </nav>
          </details>
          {ready && user && (
            <Link href="/notifications" aria-label={`알림${unread ? ` ${unread}개 안 읽음` : ""}`} className="relative flex h-12 w-12 items-center justify-center rounded-full">
              <BellIcon /><Badge n={unread} className="absolute right-0.5 top-1" />
            </Link>
          )}
          {ready && !user && <Link href="/login" className="rounded-[20px] px-4 py-3 text-[15px] font-bold">로그인</Link>}
        </div>
      </header>

      {/* 넓은 화면: 왼쪽 사이드바 */}
      <aside aria-label="사이드바" style={{ width: "var(--sidebar-w, 248px)" }}
        className="fixed inset-y-0 left-0 z-40 hidden flex-col overflow-y-auto border-r border-line bg-paper px-3 py-5 transition-[width] duration-200 lg:flex">
        <div className={`flex items-center ${collapsed ? "flex-col gap-2" : "justify-between"} px-2`}>
          <Link href="/" className="font-serif text-2xl font-bold tracking-tight" aria-label="솥담 홈">{collapsed ? "솥" : "솥담"}</Link>
          <button type="button" onClick={toggle} aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"} aria-expanded={!collapsed}
            className="flex h-12 w-12 items-center justify-center rounded-full text-muted hover:text-fg"><PanelIcon /></button>
        </div>
        <nav aria-label="주요 메뉴" className="mt-6 flex flex-col gap-1">
          {tabs.map(({ href, label, Icon }) => {
            const on = active(path, href);
            const showSub = href === "/kitchen" && !collapsed && (on || kitchenSub.some((k) => active(path, k.href)));
            return (
              <div key={href}>
                <Link href={href} aria-current={on && path === href ? "page" : undefined} title={collapsed ? label : undefined}
                  className={`relative flex min-h-12 items-center gap-3 rounded-[20px] px-3 text-[15px] font-bold ${collapsed ? "justify-center" : ""} ${on ? "bg-stone" : "text-muted hover:text-fg"}`}>
                  <Icon size={22} />{collapsed ? <span className="sr-only">{label}</span> : label}
                  {on && <span aria-hidden className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-saffron" />}
                </Link>
                {showSub && (
                  <nav aria-label="내 주방 하위 메뉴" className="ml-6 mt-1 flex flex-col gap-0.5 border-l border-line pl-2">
                    {kitchenSub.map((k) => (
                      <Link key={k.href} href={k.href} aria-current={active(path, k.href) ? "page" : undefined}
                        className={`flex min-h-12 items-center gap-2 rounded-[16px] px-3 text-[14px] ${active(path, k.href) ? "bg-stone font-bold" : "text-muted hover:text-fg"}`}>
                        <span aria-hidden>{k.emoji}</span>{k.label}
                      </Link>
                    ))}
                  </nav>
                )}
              </div>
            );
          })}
          {ready && user && (
            <Link href="/notifications" aria-current={active(path, "/notifications") ? "page" : undefined} title={collapsed ? "알림" : undefined}
              className={`relative flex min-h-12 items-center gap-3 rounded-[20px] px-3 text-[15px] font-bold ${collapsed ? "justify-center" : ""} ${active(path, "/notifications") ? "bg-stone" : "text-muted hover:text-fg"}`}>
              <BellIcon size={22} />{collapsed ? <span className="sr-only">알림</span> : <span className="flex-1">알림</span>}
              <Badge n={unread} className={collapsed ? "absolute right-1 top-1" : ""} />
            </Link>
          )}
        </nav>
        <div className="my-5 h-px bg-line" />
        <nav aria-label="바로 가기" className="flex flex-col gap-1">
          {daily.map((l) => <SideLink key={l.href} {...l} path={path} collapsed={collapsed} />)}
        </nav>
        <details className="group mt-1" open={more.some((m) => active(path, m.href)) || undefined}>
          <summary title={collapsed ? "더 보기" : undefined}
            className={`flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-[20px] px-3 text-[15px] text-muted hover:text-fg ${collapsed ? "justify-center" : ""}`}>
            <span aria-hidden className="w-[22px] text-center">⋯</span>{collapsed ? <span className="sr-only">더 보기</span> : <span className="flex-1">더 보기</span>}
            {!collapsed && <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>}
          </summary>
          <nav aria-label="더 보기" className="flex flex-col gap-1">
            {more.map((l) => <SideLink key={l.href} {...l} path={path} collapsed={collapsed} />)}
          </nav>
        </details>
        <div className="mt-auto px-1">
          {ready && !user && <Link href="/login" className={`flex min-h-12 items-center rounded-[20px] border border-line px-4 font-bold ${collapsed ? "justify-center px-0" : ""}`}>{collapsed ? "🔑" : "로그인"}</Link>}
          {ready && user && (
            <Link href="/me" className={`flex min-h-12 items-center gap-3 rounded-[20px] px-2 ${collapsed ? "justify-center" : ""}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-olive font-serif font-bold text-white">{user.displayName.slice(0, 1)}</span>
              {!collapsed && <span className="truncate text-[15px] font-bold">{user.displayName}님</span>}
            </Link>
          )}
        </div>
      </aside>

      {/* 모바일: 떠 있는 탭 막대 */}
      <nav aria-label="주요 메뉴" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-4 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="flex w-full max-w-md items-stretch justify-between rounded-full bg-ink px-2 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.25)]">
          {tabs.map(({ href, label, Icon }) => {
            const on = active(path, href);
            const badge = href === "/me" && unread > 0;
            return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined} aria-label={badge ? `${label}, 안 읽은 알림 ${unread}개` : undefined}
                className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[12px] font-bold ${on ? "text-saffron" : "text-white/75"}`}>
                <Icon size={22} />
                <span>{label}</span>
                {badge && <span aria-hidden className="absolute right-[28%] top-2 h-2.5 w-2.5 rounded-full bg-white" />}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function SideLink({ href, label, emoji, path, collapsed }: { href: string; label: string; emoji: string; path: string; collapsed: boolean }) {
  const on = active(path, href);
  return (
    <Link href={href} aria-current={on ? "page" : undefined} title={collapsed ? label : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-[20px] px-3 text-[15px] ${collapsed ? "justify-center" : ""} ${on ? "bg-stone font-bold" : "text-muted hover:text-fg"}`}>
      <span aria-hidden className="w-[22px] text-center">{emoji}</span>{collapsed ? <span className="sr-only">{label}</span> : label}
    </Link>
  );
}
