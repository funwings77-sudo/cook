import { t } from "@sotdam/shared";

/**
 * 로그인이 필요한 기능의 단 하나뿐인 문(웹 전체):
 *   알림창 "로그인 후 이용하실 수 있어요." → 로그인 화면 → 로그인을 마치면 next(기본: 누르던 화면)로 돌아온다.
 * 세 곳에서 부른다 — ① 버튼(로그인 안 했을 때) ② 로그인 전용 화면으로 가는 링크(components/LoginGate) ③ 로그인이 풀려 서버가 401 을 줄 때(lib/api).
 */
let push: (href: string) => void = (href) => { window.location.href = href; };
export function setLoginNavigator(fn: (href: string) => void) { push = fn; }

const FROM = "sotdam.loginFrom";
const here = () => location.pathname + location.search + location.hash;
let last = 0;

export function askLogin(next: string = here()) {
  // 같은 누름에서 두 번(버튼 + 서버 401) 부르거나 이미 로그인 화면이면 한 번만
  if (/^\/(login|signup)(\/|$)/.test(location.pathname) || Date.now() - last < 1500) return;
  window.alert(t("로그인 후 이용하실 수 있어요."));
  last = Date.now();
  try { sessionStorage.setItem(FROM, here()); } catch { /* 없어도 next 로 간다 */ }
  push(loginHref(next));
}

export const loginHref = (next: string) => `/login?next=${encodeURIComponent(next)}`;

/** 로그인하러 떠난 바로 그 화면으로 돌아가는지(그러면 새로 열지 않고 브라우저 기록으로 돌아간다) */
export function cameFrom(next: string): boolean {
  try { return sessionStorage.getItem(FROM) === next; } catch { return false; }
}

/** 로그인해야만 쓸 수 있는 화면 */
export function needsLogin(href: string): boolean {
  let u: URL;
  try { u = new URL(href, location.origin); } catch { return false; }
  if (u.origin !== location.origin) return false;
  const p = u.pathname.replace(/\/$/, "");
  return /^\/me\/.+/.test(p) || /^\/kitchen\/(inventory|tastings|batches)(\/|$)/.test(p) || /^\/(shopping|plan|notifications)$/.test(p)
    || (p === "/kitchen" && /^#(cooks|batches)$/.test(u.hash))
    || (p === "/community" && (u.searchParams.get("mine") === "1" || u.searchParams.get("ask") === "1"));
}
