"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, PotIcon, SearchIcon } from "./Icons";

/** 원형 아이콘 버튼(DESIGN §10.4): 48px 유리 원, 아이콘 22px. 링크 또는 버튼. */
export function IconCircle({ label, href, onClick, children, dot, pressed, className = "" }: {
  label: string; href?: string; onClick?: () => void; children: ReactNode; dot?: boolean; pressed?: boolean; className?: string;
}) {
  const cls = `glass relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-fg shadow-soft ${className}`;
  const inner = (
    <>
      {children}
      {dot && <span aria-hidden className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-sage ring-2 ring-white" />}
    </>
  );
  if (href) return <Link href={href} aria-label={label} className={cls}>{inner}</Link>;
  return <button type="button" onClick={onClick} aria-label={label} aria-pressed={pressed} className={cls}>{inner}</button>;
}

/**
 * 앱 안에서 지나온 화면 쌓기(어림). 처음 들어온 화면(새 탭·외부 링크·새로 고침)만 있으면
 * '뒤로'가 사이트 밖으로 나가지 않고 fallback으로 간다. 바로 앞 화면으로 돌아오면 뒤로 간 것으로 본다.
 * Nav(항상 떠 있음)에서 useTrackNavigation()으로 센다.
 */
const visited: string[] = [];
export function useTrackNavigation() {
  const path = usePathname();
  useEffect(() => {
    if (!path || visited[visited.length - 1] === path) return;
    if (visited[visited.length - 2] === path) visited.pop();
    else visited.push(path);
  }, [path]);
}

/** 뒤로 가기 원형 버튼. 앱 안에서 지나온 화면이 없으면 fallback(기본 홈)으로. */
export function BackCircle({ fallback = "/" }: { fallback?: string }) {
  const router = useRouter();
  return (
    <IconCircle label="이전 화면" onClick={() => (visited.length > 1 && history.length > 1 ? router.back() : router.push(fallback))}>
      <ArrowLeft size={22} />
    </IconCircle>
  );
}

/**
 * 상단 막대: 왼쪽 원형 뒤로(또는 left), 가운데 화면 이름, 오른쪽 원형 버튼 1~2개. 배경 투명.
 * back을 끄고 left도 없으면 왼쪽은 비운다.
 */
export function TopBar({ title, back = true, backHref, left, right, className = "" }: {
  title?: ReactNode; back?: boolean; backHref?: string; left?: ReactNode; right?: ReactNode; className?: string;
}) {
  return (
    <header className={`flex min-h-16 items-center gap-3 py-2 ${className}`}>
      <div className="flex min-w-12 flex-1 items-center gap-3">{left ?? (back ? <BackCircle fallback={backHref} /> : null)}</div>
      {title && <p className="shrink-0 text-center text-[18px] font-bold">{title}</p>}
      <div className="flex min-w-12 flex-1 items-center justify-end gap-2">{right}</div>
    </header>
  );
}

/**
 * 검색 알약(높이 56): 왼쪽 냄비 아이콘 + 안내 문구, 오른쪽 안쪽에 흰 원형 돋보기.
 * href를 주면 누르면 그 화면으로 가는 링크, 아니면 입력창(onSubmit).
 */
export function SearchPill({ href, placeholder = "무엇을 만들어 볼까요?", onSubmit, defaultValue = "", label = "레시피 찾기" }: {
  href?: string; placeholder?: string; onSubmit?: (q: string) => void; defaultValue?: string; label?: string;
}) {
  const [text, setText] = useState(defaultValue);
  const round = (
    <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-soft dark:bg-glass-strong dark:text-fg">
      <SearchIcon size={20} />
    </span>
  );
  if (href) {
    return (
      <Link href={href} aria-label={label} className="glass flex h-14 items-center gap-3 rounded-full pl-5 pr-1 shadow-soft">
        <PotIcon size={22} className="shrink-0 text-muted" />
        <span className="flex-1 truncate text-[16px] text-muted">{placeholder}</span>
        {round}
      </Link>
    );
  }
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); onSubmit?.(text.trim()); }}
      className="glass flex h-14 items-center gap-3 rounded-full pl-5 pr-1 shadow-soft focus-within:border-fg">
      <PotIcon size={22} className="shrink-0 text-muted" />
      <label className="flex-1">
        <span className="sr-only">{label}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} type="search" enterKeyHint="search" placeholder={placeholder}
          className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-muted" />
      </label>
      <button type="submit" aria-label="찾기" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-soft dark:bg-glass-strong dark:text-fg">
        <SearchIcon size={20} />
      </button>
    </form>
  );
}
