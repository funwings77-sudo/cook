"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AppNotification, NotificationType } from "@sotdam/shared";
import { notificationBody, notificationTitle, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { notifyUnreadChanged, v4NotificationEmoji, v4NotificationLink } from "@/lib/notifications";
import { dateTimeText } from "@/lib/format";
import { CONSOLE_URL } from "@/lib/config";
import { Headline, Screen, TopBar } from "@/components/ui";
import { EmptyState, ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { Glyph } from "@/components/Icons";

const emoji: Partial<Record<NotificationType, string>> = {
  ORDER_PAID: "📦", BOOKING_CONFIRMED: "🗓️", PAYMENT_CANCELED: "↩️", SUBSCRIPTION_RENEWED: "✅", SUBSCRIPTION_RENEWAL_FAILED: "💳",
  RECIPE_APPROVED: "✅", RECIPE_REJECTED: "📝", STATEMENT_READY: "🧾", PAYOUT_PAID: "💰", NEW_ORDER: "📦", NEW_BOOKING: "🗓️",
  CAMPAIGN_APPROVED: "📣", CAMPAIGN_REJECTED: "📣",
  BATCH_STEP: "🫙", STARTER_FEED: "🍞", NEW_ANSWER: "💬", ANSWER_ACCEPTED: "✅", EXPERT_QUESTION: "🧑‍🍳", COOK_REPLY: "💌", COOK_LIKED: "❤️",
  NEW_FOLLOWER: "👋", NEW_RECIPE: "🍳", ASSIGNMENT_SUBMITTED: "📥", ASSIGNMENT_GRADED: "📝", CERTIFICATE_ISSUED: "🎓",
  JOB_APPLICATION: "📨", APPLICATION_STATUS: "💼", TEAM_INVITE: "🏢", REPORT_RESOLVED: "🛡️", MEAL_PLAN_READY: "🗓️",
  ...v4NotificationEmoji,
};

/** 링크가 없을 때 종류별로 갈 곳. 크리에이터·사업자 일은 콘솔로. */
const fallbackLink: Partial<Record<NotificationType, string>> = {
  TEAM_INVITE: "/me", MEAL_PLAN_READY: "/plan", CERTIFICATE_ISSUED: "/me/certificates", APPLICATION_STATUS: "/me/applications",
  BATCH_STEP: "/kitchen#batches", STARTER_FEED: "/kitchen#batches", NEW_RECIPE: "/me/feed", NEW_ANSWER: "/community?mine=1",
  ANSWER_ACCEPTED: "/community", COOK_REPLY: "/kitchen#cooks", COOK_LIKED: "/kitchen#cooks", ASSIGNMENT_GRADED: "/classes",
  EXPERT_QUESTION: "/studio", ASSIGNMENT_SUBMITTED: "/studio", JOB_APPLICATION: "/studio", NEW_FOLLOWER: "/studio",
  RECIPE_APPROVED: "/studio", RECIPE_REJECTED: "/studio", STATEMENT_READY: "/studio", PAYOUT_PAID: "/studio", NEW_ORDER: "/studio", NEW_BOOKING: "/studio",
  CAMPAIGN_APPROVED: "/studio", CAMPAIGN_REJECTED: "/studio",
  ...v4NotificationLink,
};

export function NotificationsClient() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !user) { setLoading(false); return; }
    let alive = true;
    setLoading(true); setError(null);
    api.notifications.list(page).then((p) => {
      if (!alive) return;
      setItems((xs) => (page === 0 ? p.items : [...xs, ...p.items.filter((n) => !xs.some((x) => x.id === n.id))]));
      setTotal(p.total); setLoading(false);
    }, (e) => { if (alive) { setError(e); setLoading(false); } });
    return () => { alive = false; };
  }, [ready, user, page]);

  async function open(n: AppNotification) {
    if (!n.read) {
      setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      try { await api.notifications.read([n.id]); notifyUnreadChanged(); } catch { /* 다음에 다시 */ }
    }
    const link = n.link || fallbackLink[n.type];
    if (!link) return;
    if (/^https?:\/\//.test(link)) { window.location.href = link; return; }
    if (link.startsWith("/studio") || link.startsWith("/master")) { window.location.href = CONSOLE_URL + link; return; }
    router.push(link);
  }

  async function readAll() {
    setMsg(null);
    try {
      await api.notifications.read([]);
      setItems((xs) => xs.map((x) => ({ ...x, read: true })));
      notifyUnreadChanged();
      setMsg(t("모두 읽었어요"));
    } catch (e) { setMsg(errorMessage(e)); }
  }

  const unread = items.filter((x) => !x.read).length;
  return (
    <Screen>
      <TopBar title={t("알림")} right={user && unread > 0 ? <button type="button" onClick={readAll} className="min-h-11 rounded-[14px] border border-line bg-white px-4 text-[14px] font-medium">{t("모두 읽음")}</button> : undefined} />
      <Headline className="mt-2" soft={unread > 0 ? t("안 읽은 소식 {n}개", { n: unread }) : t("새 소식을")} strong={unread > 0 ? t("확인해 봐요") : t("모아 뒀어요")} />
      {msg && <p role="status" className="mt-2 text-[14px] text-muted">{msg}</p>}
      <div className="mt-6">
        {!ready ? <Skeleton className="h-64" /> : !user ? <LoginPrompt what={t("주문·발효 일정·답변·채점 소식을 알림으로 받아요")} next="/notifications" />
          : loading && !items.length ? <Skeleton className="h-64" />
          : error && !items.length ? <ErrorState error={error} onRetry={() => setPage(0)} />
          : !items.length ? <EmptyState emoji="🔔" title={t("새 알림이 없어요")} body={t("주문·예약, 발효 일정과 스타터 먹이, 커뮤니티 답변, 과제 채점, 팀 초대 소식이 오면 여기에 보여요.")} />
          : (
            <>
              <ul className="border-b border-line">
                {items.map((n) => (
                  <li key={n.id} className="border-t border-line first:border-t-0">
                    <button type="button" onClick={() => open(n)} className="flex min-h-16 w-full items-start gap-[13px] py-4 text-left">
                      <span aria-hidden className={`icon-tile ${n.read ? "" : "is-warm"}`}><Glyph e={emoji[n.type] ?? "🔔"} size={21} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] leading-[18px] text-muted">{dateTimeText(n.createdAt)}</span>
                        <span className={`mt-[3px] block text-[15px] leading-[22px] ${n.read ? "font-medium" : "font-semibold"}`}>{notificationTitle(n)}</span>
                        <span className="block text-[14px] leading-[21px] text-muted">{notificationBody(n)}</span>
                      </span>
                      {!n.read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-sage" aria-label={t("안 읽음")} />}
                    </button>
                  </li>
                ))}
              </ul>
              {items.length < total && (
                <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className="border border-line bg-white mt-4 min-h-12 w-full rounded-[15px] font-bold disabled:opacity-50">
                  {loading ? t("불러오는 중…") : t("더 보기")}
                </button>
              )}
            </>
          )}
      </div>
    </Screen>
  );
}
