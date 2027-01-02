"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FridgeIcon, HomeIcon, ImportIcon, SearchIcon, UserIcon } from "./Icons";
import { useTrackNavigation } from "./TopBar";
import { useAuth } from "@/lib/auth";
import { useUnreadCount } from "@/lib/notifications";
import { t, tk } from "@sotdam/shared";

const tabs = [
  { href: "/", label: tk("홈"), Icon: HomeIcon },
  { href: "/search", label: tk("찾기"), Icon: SearchIcon },
  { href: "/kitchen/cook-now", label: tk("냉장고털기"), Icon: FridgeIcon },
  { href: "/me/recipes/new", label: tk("가져오기"), Icon: ImportIcon },
  { href: "/me", label: tk("나"), Icon: UserIcon },
] as const;
/** 자주 쓰는 것 — '나' 화면 목록에서 연다 */
const daily = [
  { href: "/play", label: tk("놀이방"), emoji: "🍲" },
  { href: "/map", label: tk("세계 레시피 지도"), emoji: "🗺️" },
  { href: "/me/passport", label: tk("세계 한 솥 여권"), emoji: "🛂" },
  { href: "/time-travel", label: tk("요리책 시간 여행"), emoji: "🕰️" },
  { href: "/shopping", label: tk("장보기"), emoji: "🛒" },
  { href: "/kitchen", label: tk("내 주방"), emoji: "🧑‍🍳" },
  { href: "/ai", label: tk("솥담 AI"), emoji: "✦" },
  { href: "/community", label: tk("커뮤니티"), emoji: "💬" },
  { href: "/shorts", label: tk("숏폼"), emoji: "🎬" },
] as const;
/** 그 밖의 메뉴 */
const more = [
  { href: "/tools", label: tk("도구"), emoji: "🧮" },
  { href: "/guides", label: tk("가이드"), emoji: "📖" },
  { href: "/ranking", label: tk("인기 순위"), emoji: "🏆" },
  { href: "/seasonal", label: tk("제철"), emoji: "🌿" },
  { href: "/classes", label: tk("클래스"), emoji: "🎓" },
  { href: "/lives", label: tk("라이브"), emoji: "📺" },
  { href: "/magazine", label: tk("매거진"), emoji: "📰" },
  { href: "/testers", label: tk("체험단"), emoji: "📦" },
  { href: "/drinks", label: tk("음료 페어링"), emoji: "🍵" },
  { href: "/brew-recipes", label: tk("양조 레시피"), emoji: "📚" },
  { href: "/experiences", label: tk("체험"), emoji: "🍶" },
  { href: "/shop", label: tk("마켓"), emoji: "🧺" },
  { href: "/jobs", label: tk("채용"), emoji: "💼" },
] as const;
export const moreLinks = [...daily, ...more];

function active(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}
export const isCookMode = (path: string | null) => !!path && /^\/recipes\/[^/]+\/cook/.test(path);
/** 놀이 한 판도 단추가 가리지 않게 메뉴를 숨긴다. 결제 페이지는 한 가지 일에 집중하도록 메뉴를 숨긴다(앱 인앱 브라우저에서도 열린다). */
export const isFocusMode = (path: string | null) => isCookMode(path) || (!!path && (path.startsWith("/checkout") || path.startsWith("/play/g/")));

/**
 * 떠 있는 하단 탭(DESIGN §18.3): 흰 알약 막대(높이 64, 옅은 테두리) 안 5칸(홈·찾기·냉장고털기·가져오기·나).
 * 고른 칸은 호박 노랑 알약으로 채우고 짙은 갈색 아이콘 + 굵은 글자, 나머지는 짙은 회갈색. 식단은 '나' 화면의 내 부엌에서 연다.
 */
export function Nav() {
  const path = usePathname() ?? "/";
  const { user, ready } = useAuth();
  const unread = useUnreadCount(ready && !!user);
  useTrackNavigation();
  // 레시피 상세는 하단 탭 대신 고정 '요리 시작' 버튼, AI 대화는 아래 입력창을 쓴다
  if (isFocusMode(path) || /^\/recipes\/[^/]+\/?$/.test(path) || path === "/ai") return null;

  return (
    <nav aria-label={t("주요 메뉴")} className="in-col pointer-events-none fixed bottom-3 z-40 px-4" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="shadow-tab pointer-events-auto grid h-16 grid-cols-5 items-center gap-0.5 rounded-full border border-[var(--sd-color-stroke-neutral-muted)] bg-paper px-1.5">
        {tabs.map(({ href, label, Icon }) => {
          // '나'(/me) 아래의 가져오기 화면에서는 '가져오기'만 켠다
          const on = (active(path, href) && !(href === "/me" && active(path, "/me/recipes/new"))) || (href === "/kitchen/cook-now" && path === "/fridge");
          const badge = href === "/me" && unread > 0;
          const aria = badge ? (unread > 99 ? t("{label}, 안 읽은 알림 99개 넘게", { label: t(label) }) : t("{label}, 안 읽은 알림 {n}개", { label: t(label), n: unread })) : undefined;
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} aria-label={aria}
              className={`sd-press-sm relative flex h-[52px] flex-col items-center justify-center gap-1 rounded-full ${on ? "bg-sd-brand-solid text-sd-fg-on-brand" : "text-sd-fg-muted hover:text-fg"}`}>
              <Icon size={21} strokeWidth={on ? 2.3 : 1.8} />
              <span className={`whitespace-nowrap text-[12px] leading-none tracking-[-0.02em] ${on ? "font-bold" : "font-medium"}`}>{t(label)}</span>
              {badge && <span aria-hidden className={`absolute right-[24%] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ${on ? "bg-[var(--sd-color-fg-on-brand-solid)] ring-[var(--sd-color-bg-brand-solid)]" : "bg-sage ring-[var(--paper)]"}`} />}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
