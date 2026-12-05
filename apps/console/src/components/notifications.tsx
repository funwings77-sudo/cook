"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { AppNotification, NotificationType } from "@sotdam/shared";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { dateTimeLabel } from "@/lib/format";
import { Button, cx, Empty, ErrorState, Loading, Modal } from "./ui";

const TYPE_LABEL: Record<NotificationType, string> = {
  RECIPE_APPROVED: "레시피 승인",
  RECIPE_REJECTED: "레시피 반려",
  STATEMENT_READY: "정산서",
  PAYOUT_PAID: "지급 완료",
  ORDER_PAID: "주문",
  BOOKING_CONFIRMED: "예약",
  PAYMENT_CANCELED: "결제 취소",
  SUBSCRIPTION_RENEWED: "구독",
  SUBSCRIPTION_RENEWAL_FAILED: "구독",
  CAMPAIGN_APPROVED: "광고 승인",
  CAMPAIGN_REJECTED: "광고 반려",
  NEW_ORDER: "새 주문",
  NEW_BOOKING: "새 예약",
  // v3
  BATCH_STEP: "발효 일정",
  STARTER_FEED: "스타터 먹이",
  NEW_ANSWER: "새 답변",
  ANSWER_ACCEPTED: "답변 채택",
  EXPERT_QUESTION: "전문가 상담",
  COOK_REPLY: "후기 답글",
  COOK_LIKED: "후기 좋아요",
  NEW_FOLLOWER: "새 팔로워",
  NEW_RECIPE: "새 레시피",
  ASSIGNMENT_SUBMITTED: "과제 제출",
  ASSIGNMENT_GRADED: "과제 채점",
  CERTIFICATE_ISSUED: "수료 확인서",
  JOB_APPLICATION: "새 지원자",
  APPLICATION_STATUS: "지원 상태",
  TEAM_INVITE: "팀 초대",
  REPORT_RESOLVED: "신고 처리",
  MEAL_PLAN_READY: "식단",
  // v4
  LIVE_STARTING: "라이브 시작",
  LIVE_CANCELED: "라이브 취소",
  LIVE_REPLAY: "라이브 다시 보기",
  COUPON_EXPIRING: "쿠폰 만료",
  SPONSOR_APPLICATION: "협찬 지원",
  SPONSOR_STATUS: "협찬 상태",
  TESTER_APPLICATION: "체험단 지원",
  TESTER_SELECTED: "체험단 선정",
  PRODUCT_REVIEWED: "입점 심사",
  MAGAZINE_ISSUE: "매거진",
  INVENTORY_LOW: "재고 부족",
  INVENTORY_EXPIRING: "유통기한",
  BREW_RECIPE_CLONED: "양조 레시피",
};

/** 링크가 없을 때 콘솔에서 열 화면(스튜디오·마스터에서 받는 알림 위주). */
const TYPE_FALLBACK: Partial<Record<NotificationType, string>> = {
  RECIPE_APPROVED: "/studio/recipes",
  RECIPE_REJECTED: "/studio/recipes",
  STATEMENT_READY: "/studio/earnings",
  PAYOUT_PAID: "/studio/earnings",
  CAMPAIGN_APPROVED: "/studio/campaigns",
  CAMPAIGN_REJECTED: "/studio/campaigns",
  SPONSOR_APPLICATION: "/studio/briefs",
  SPONSOR_STATUS: "/studio/sponsorships",
  TESTER_APPLICATION: "/studio/testers",
  PRODUCT_REVIEWED: "/studio/products",
  NEW_ORDER: "/studio/orders",
  NEW_BOOKING: "/studio/bookings",
  EXPERT_QUESTION: "/studio/expert-questions",
  COOK_REPLY: "/studio/reviews",
  COOK_LIKED: "/studio/reviews",
  NEW_FOLLOWER: "/studio",
  ASSIGNMENT_SUBMITTED: "/studio/submissions",
  JOB_APPLICATION: "/studio/jobs",
  REPORT_RESOLVED: "/master/reports",
};

/** 서버가 보내는 사용자 웹 경로를 웹 화면 주소에 맞춘다(커뮤니티 글: /community/{id}). */
function webPath(link: string): string {
  const m = link.match(/^\/community\/threads\/(\d+)(.*)$/);
  return m ? `/community/${m[1]}${m[2]}` : link;
}

const POLL_MS = 60_000;

/** 머리글의 종 + 받은 알림함. 알림을 누르면 읽음 처리하고 연결된 화면으로 간다. */
export function NotificationBell() {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [markingAll, setMarkingAll] = useState(false);

  const refreshCount = useCallback(() => {
    api.notifications.unread().then((r) => setCount(r?.count ?? 0)).catch(() => { /* 서버 준비 전이면 조용히 0 */ });
  }, []);

  useEffect(() => {
    refreshCount();
    const t = window.setInterval(() => { if (document.visibilityState === "visible") refreshCount(); }, POLL_MS);
    const onFocus = () => refreshCount();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [refreshCount]);

  const load = useCallback(async (p: number) => {
    setLoading(true); setError(undefined);
    try {
      const res = await api.notifications.list(p);
      setItems((prev) => (p === 0 ? res.items : [...prev, ...res.items]));
      setPage(res.page); setTotal(res.total);
    } catch (e) { setError(errorMessage(e)); }
    finally { setLoading(false); }
  }, []);

  function openInbox() {
    setOpen(true);
    load(0);
    refreshCount();
  }

  async function markAll() {
    setMarkingAll(true);
    try {
      await api.notifications.read([]);
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setCount(0);
    } catch (e) { setError(errorMessage(e)); }
    finally { setMarkingAll(false); }
  }

  function go(n: AppNotification) {
    if (!n.read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setCount((c) => Math.max(0, c - 1));
      api.notifications.read([n.id]).catch(() => refreshCount());
    }
    const link = n.link?.trim() || TYPE_FALLBACK[n.type];
    if (!link) return;
    if (/^https?:\/\//.test(link)) { window.open(link, "_blank", "noopener"); return; }
    if (link.startsWith("/studio") || link.startsWith("/master")) { setOpen(false); router.push(link); return; }
    // 그 밖의 경로는 사용자 웹 화면으로 본다.
    if (link.startsWith("/")) window.open(WEB_URL.replace(/\/$/, "") + webPath(link), "_blank", "noopener");
  }

  const hasMore = items.length < total;

  return (
    <>
      <button
        type="button"
        onClick={openInbox}
        className="relative inline-flex size-12 items-center justify-center rounded-full hover:bg-stone"
        aria-label={count > 0 ? `알림 ${count}개 안 읽음` : "알림"}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 6 2 7H4c.5-1 2-3 2-7Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M10 19a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        {count > 0 && (
          <span className="absolute right-1.5 top-1.5 min-w-5 rounded-full bg-ink px-1 text-center text-[11px] font-bold leading-5 text-white tabular-nums" aria-hidden>
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="알림"
        footer={<>
          {hasMore && <Button variant="outline" onClick={() => load(page + 1)} busy={loading}>더 보기</Button>}
          <Button variant="dark" onClick={markAll} busy={markingAll} disabled={count === 0 && items.every((n) => n.read)}>모두 읽음</Button>
        </>}
      >
        {loading && items.length === 0 ? <Loading rows={4} label="알림 불러오는 중" />
          : error && items.length === 0 ? <ErrorState message={error} onRetry={() => load(0)} />
          : items.length === 0 ? <Empty title="알림이 없어요" desc="검수 결과, 정산, 새 주문·예약, 과제·상담·지원자가 생기면 여기에 알려 드려요." />
          : (
            <ul className="-mx-2 space-y-1">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => go(n)}
                    className={cx("flex min-h-12 w-full items-start gap-3 rounded-[14px] px-3 py-2.5 text-left hover:bg-stone", !n.read && "bg-sage/50")}
                  >
                    <span className={cx("mt-2 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-olive")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                        <span className="font-semibold">{TYPE_LABEL[n.type] ?? n.type}</span>
                        <span>{dateTimeLabel(n.createdAt)}</span>
                        {!n.read && <span className="sr-only">안 읽음</span>}
                      </span>
                      <span className={cx("mt-0.5 block text-[14px]", !n.read && "font-bold")}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{n.body}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        {error && items.length > 0 && <p className="mt-2 text-[12px] font-semibold text-ink underline decoration-ink/40" role="alert">{error}</p>}
      </Modal>
    </>
  );
}
