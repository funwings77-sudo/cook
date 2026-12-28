"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { cameFrom } from "@/lib/askLogin";
import { ArrowLeft, ArrowRight, FilterIcon, SearchIcon, SparkleIcon } from "./Icons";
import { t } from "@sotdam/shared";

/**
 * 원형 아이콘 버튼(DESIGN §11.4): 어두운 면 원(48px 터치), 아이콘 22px. 링크 또는 버튼.
 * photo: 사진 위에 올리는 반투명 검정 + 흐림 원.
 */
export function IconCircle({ label, href, onClick, children, dot, pressed, className = "", photo }: {
  label: string; href?: string; onClick?: () => void; children: ReactNode; dot?: boolean; pressed?: boolean; className?: string; photo?: boolean;
}) {
  const cls = `${photo ? "on-photo" : "bg-[var(--sd-color-bg-neutral-weak)] text-fg"} sd-press-icon relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${className}`;
  const inner = (
    <>
      {children}
      {dot && <span aria-hidden className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-sage ring-2 ring-[var(--sd-color-bg-neutral-weak)]" />}
    </>
  );
  if (href) return <Link href={href} aria-label={label} className={cls}>{inner}</Link>;
  return <button type="button" onClick={onClick} aria-label={label} aria-pressed={pressed} className={cls}>{inner}</button>;
}

/** 지금 시각에 맞춘 인사말. 서버 렌더와 어긋나지 않게 처음엔 '안녕하세요,'로 그리고, 화면에 붙은 뒤 바꾼다. */
export function useGreeting() {
  const [text, setText] = useState(t("안녕하세요,"));
  useEffect(() => {
    const h = new Date().getHours();
    setText(h >= 5 && h < 11 ? t("좋은 아침이에요,") : h >= 11 && h < 17 ? t("좋은 오후예요,") : h >= 17 && h < 22 ? t("좋은 저녁이에요,") : t("편안한 밤이에요,"));
  }, []);
  return text;
}

/** 홈 상단 왼쪽: 프로필 원(40px) + 시간대 인사 작게 + 이름 굵게. */
export function Greeting({ name, href, avatarUrl, fallback }: { name?: string | null; href: string; avatarUrl?: string | null; fallback: string }) {
  const hello = useGreeting();
  return (
    <Link href={href} className="flex min-h-12 min-w-0 items-center gap-3">
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sage font-serif text-[16px] font-bold text-on-sage ring-2 ring-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : (name ? name.slice(0, 1) : "솥")}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-[13px] text-muted">{name ? hello : t("세계 레시피를 우리 집 부엌에서")}</span>
        <span className="block truncate text-[17px] font-bold">{name ? t("{name}님", { name }) : fallback}</span>
      </span>
    </Link>
  );
}

/**
 * 앱 안에서 지나온 화면 쌓기(어림). 처음 들어온 화면(새 탭·외부 링크·새로 고침)만 있으면
 * '뒤로'가 사이트 밖으로 나가지 않고 fallback으로 간다. 바로 앞 화면으로 돌아오면 뒤로 간 것으로 본다.
 * Nav(항상 떠 있음)에서 useTrackNavigation()으로 센다.
 */
const visited: string[] = readVisited();
/** 새로 고쳐도 이어지게 이 탭(sessionStorage)에도 남긴다 — 브라우저 기록도 탭마다 이어진다. */
function readVisited(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem("sotdam.visited") ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
function keepVisited() {
  try { sessionStorage.setItem("sotdam.visited", JSON.stringify(visited.slice(-50))); } catch { /* 저장 못 해도 이번 화면에서는 동작 */ }
}
export function useTrackNavigation() {
  const path = usePathname();
  useEffect(() => {
    if (!path || visited[visited.length - 1] === path) return;
    if (visited[visited.length - 2] === path) visited.pop();
    else visited.push(path);
    keepVisited();
  }, [path]);
}

/**
 * 바로 앞 화면이 href 이면 브라우저 기록으로 돌아가고, 아니면 지금 화면을 href 로 바꾼다(기록에 쌓지 않는다).
 * 요리 모드를 닫을 때 · 로그인을 마쳤을 때 쓴다 — push 하면 다음 화면의 '뒤로'가 다시 요리 모드 · 로그인으로 간다.
 */
export function backOrReplace(router: { back: () => void; replace: (href: string) => void }, href: string) {
  const norm = (s: string) => { const p = s.split(/[?#]/)[0]; try { return decodeURIComponent(p).replace(/\/$/, ""); } catch { return p; } };
  if (visited.length > 1 && norm(visited[visited.length - 2]) === norm(href)) { router.back(); return; }
  dropCurrent();
  router.replace(href);
}

/** 로그인 · 가입을 마친 뒤: 떠나온 화면이면 기록으로 돌아가고(보던 자리 그대로), 다른 화면이면 로그인 화면 자리에 연다. */
export function finishLogin(router: { back: () => void; replace: (href: string) => void }, next: string) {
  if (cameFrom(next)) { backOrReplace(router, next); return; }
  dropCurrent();
  router.replace(next);
}
/** 지금 화면을 기록에 남기지 않고 다른 화면으로 바꿀 때(<Link replace>) */
export function dropCurrent() { visited.pop(); keepVisited(); }

/** backOrReplace 를 쓰는 링크(새 탭 열기·주소 복사는 보통 링크처럼 된다) */
export function BackOrLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <Link href={href} className={className} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      backOrReplace(router, href);
    }}>{children}</Link>
  );
}

/**
 * 이전 화면이 솥담 안에 있는지: 이번 방문에서 지나온 화면이 있거나(앱 안 이동),
 * 새로 고침·전체 새로 불러오기 뒤라도 바로 앞 페이지가 같은 사이트였으면 브라우저 기록으로 돌아간다.
 */
function canGoBackInApp(): boolean {
  if (typeof window === "undefined" || window.history.length <= 1) return false;
  if (visited.length > 1) return true;
  try {
    return !!document.referrer && new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

/** 뒤로 가기 원형 버튼. 이전 화면이 솥담 밖(새 탭·외부 링크)이면 fallback(기본 홈)으로. */
export function BackCircle({ fallback = "/", photo }: { fallback?: string; photo?: boolean }) {
  const router = useRouter();
  return (
    <IconCircle label={t("이전 화면")} photo={photo} onClick={() => (canGoBackInApp() ? router.back() : router.push(fallback))}>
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
      {title && <p className="shrink-0 text-center font-serif text-[19px] font-bold tracking-[-0.01em]">{title}</p>}
      <div className="flex min-w-12 flex-1 items-center justify-end gap-2">{right}</div>
    </header>
  );
}

/**
 * 검색 줄(DESIGN §12.2): 면 알약(높이 48) 안 돋보기 + 안내 문구, 오른쪽에 깔때기(거르기) 아이콘.
 * href를 주면 누르면 그 화면으로 가는 링크, 아니면 입력창(onSubmit). filterHref가 있으면 깔때기를 그 화면으로 잇는다.
 * recommendHref(예전 '✦ 추천')는 filterHref가 없을 때 주황 '✦' 원으로 남긴다.
 */
export function SearchPill({ href, placeholder = t("레시피나 재료를 검색하세요"), onSubmit, defaultValue = "", label = t("레시피 찾기"), recommendHref, recommendLabel = t("가진 재료로 추천 받기"), filterHref, filterLabel = t("거르기 — 시간·난이도·나라로 좁히기") }: {
  href?: string; placeholder?: string; onSubmit?: (q: string) => void; defaultValue?: string; label?: string; recommendHref?: string; recommendLabel?: string; filterHref?: string; filterLabel?: string;
}) {
  const [text, setText] = useState(defaultValue);
  const right = filterHref ? (
    <Link href={filterHref} aria-label={filterLabel} className="sd-press-icon mr-1 flex h-12 w-12 shrink-0 items-center justify-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sd-brand-solid text-sd-fg-on-brand"><FilterIcon size={18} /></span>
    </Link>
  ) : recommendHref ? (
    <Link href={recommendHref} aria-label={recommendLabel}
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sage">
      <SparkleIcon size={20} />
    </Link>
  ) : null;
  if (href) {
    return (
      <div className="flex h-14 items-center gap-2 rounded-full border border-sd-stroke-muted bg-[var(--sd-color-bg-neutral-weak)] pl-4 pr-0">
        <Link href={href} aria-label={label} className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
          <SearchIcon size={20} className="shrink-0 text-muted" />
          <span className="flex-1 truncate text-[15px] text-muted">{placeholder}</span>
        </Link>
        {right}
      </div>
    );
  }
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); onSubmit?.(text.trim()); }}
      className="flex h-14 items-center gap-2 rounded-full border border-sd-stroke-muted bg-[var(--sd-color-bg-neutral-weak)] pl-4 pr-0 focus-within:border-sd-stroke-brand">
      <SearchIcon size={20} className="shrink-0 text-muted" />
      <label className="flex-1">
        <span className="sr-only">{label}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} type="search" enterKeyHint="search" placeholder={placeholder}
          className="h-11 w-full bg-transparent text-[15px] outline-none placeholder:text-muted" />
      </label>
      {right ?? (
        <button type="submit" aria-label={t("찾기")} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-fg hover:text-sage">
          <ArrowRight size={20} />
        </button>
      )}
    </form>
  );
}
