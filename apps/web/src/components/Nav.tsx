"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, PotIcon, SearchIcon, UserIcon } from "./Icons";
import { useTrackNavigation } from "./TopBar";
import { useAuth } from "@/lib/auth";
import { useUnreadCount } from "@/lib/notifications";

const tabs = [
  { href: "/", label: "홈", Icon: HomeIcon },
  { href: "/search", label: "찾기", Icon: SearchIcon },
  { href: "/kitchen", label: "내 주방", Icon: PotIcon },
  { href: "/me", label: "나", Icon: UserIcon },
] as const;
/** 자주 쓰는 것 — 홈 '바로 가기' 줄과 '나' 화면 목록에서 연다(DESIGN §10.1) */
const daily = [
  { href: "/shopping", label: "장보기", emoji: "🛒" },
  { href: "/plan", label: "식단", emoji: "🗓️" },
  { href: "/community", label: "커뮤니티", emoji: "💬" },
  { href: "/shorts", label: "숏폼", emoji: "🎬" },
] as const;
/** 그 밖의 메뉴 */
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
export const moreLinks = [...daily, ...more];

function active(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}
export const isCookMode = (path: string | null) => !!path && /^\/recipes\/[^/]+\/cook/.test(path);
/** 결제 페이지는 한 가지 일에 집중하도록 메뉴를 숨긴다(앱 인앱 브라우저에서도 열린다). */
export const isFocusMode = (path: string | null) => isCookMode(path) || (!!path && path.startsWith("/checkout"));

/**
 * 떠 있는 하단 탭(DESIGN §10.4): 잉크색 알약 막대 안에 흰 원형 아이콘.
 * 선택 탭만 sage 알약으로 늘어나 "흰 원 아이콘 + 글자". 화면 아래 16px, 앱 기둥 폭 안 가운데.
 */
export function Nav() {
  const path = usePathname() ?? "/";
  const { user, ready } = useAuth();
  const unread = useUnreadCount(ready && !!user);
  useTrackNavigation();
  // 레시피 상세는 하단 탭 대신 떠 있는 '요리 시작' 알약을 쓴다(DESIGN §10.4)
  if (isFocusMode(path) || /^\/recipes\/[^/]+\/?$/.test(path)) return null;

  return (
    <nav aria-label="주요 메뉴" className="in-col pointer-events-none fixed bottom-4 z-40 flex justify-center px-4" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="shadow-tab pointer-events-auto flex h-16 items-center gap-1.5 rounded-full bg-ink p-1.5 ring-1 ring-white/10">
        {tabs.map(({ href, label, Icon }) => {
          const on = active(path, href);
          const badge = href === "/me" && unread > 0;
          const aria = badge ? `${label}, 안 읽은 알림 ${unread > 99 ? "99개 넘게" : `${unread}개`}` : label;
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} aria-label={aria}
              className={`relative flex h-[52px] items-center rounded-full transition-[background-color,padding] duration-200 ${on ? "gap-2 bg-sage pl-1 pr-4 text-on-sage" : ""}`}>
              <span className={`flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink ${on ? "h-11 w-11" : ""}`}>
                <Icon size={21} />
              </span>
              {on && <span aria-hidden className="whitespace-nowrap text-[15px] font-bold">{label}</span>}
              {badge && <span aria-hidden className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full bg-sage ring-2 ring-ink" />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
