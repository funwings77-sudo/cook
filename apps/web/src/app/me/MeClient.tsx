"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Subscription } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { useAsync } from "@/lib/hooks";
import { readSettings, writeSettings, type LocalSettings } from "@/lib/storage";
import { dateText } from "@/lib/format";
import { CONSOLE_URL } from "@/lib/config";
import { Chip, Field, Headline, IconCircle, Screen, SecondaryButton, SectionTitle, TopBar, inputCls } from "@/components/ui";
import { moreLinks } from "@/components/Nav";
import { ErrorState, LoginPrompt, Skeleton } from "@/components/states";
import { Sheet } from "@/components/Sheet";
import { BellIcon, XIcon } from "@/components/Icons";
import { useUnreadCount } from "@/lib/notifications";
import { TeamBanner } from "@/components/TeamBanner";

const planName: Record<string, string> = { FREE: "무료", PLUS: "플러스", FAMILY: "패밀리", MASTER: "마스터" };
const statusText: Record<Subscription["status"], string> = {
  NONE: "구독하지 않았어요", TRIAL: "무료 체험 중이에요", ACTIVE: "구독 중이에요", PAUSED: "잠시 멈춤 중이에요",
  GRACE: "결제를 확인하고 있어요", CANCELED: "해지했어요(기간 끝까지 쓸 수 있어요)", EXPIRED: "구독이 끝났어요",
};

export function MeClient() {
  const { user, ready, signOut } = useAuth();
  const router = useRouter();
  if (!ready) return <Screen><Skeleton className="h-64" /></Screen>;
  if (!user) {
    return (
      <Screen>
        <TopBar back={false} title="나" />
        <Headline className="mt-2" soft="반가워요," strong="솥담에 오셨네요" />
        <div className="mt-6"><LoginPrompt what="못 먹는 재료, 구독, 성인 확인을 관리할 수 있어요" next="/me" /></div>
        <MoreLinks />
        <div className="mt-6"><LocalPrefs /></div>
      </Screen>
    );
  }
  const isCreator = user.roles.some((r) => r === "CREATOR" || r === "BUSINESS");
  return (
    <Screen>
      <TopBar back={false} title="나" right={<IconCircle label="알림" href="/notifications"><BellIcon size={22} /></IconCircle>} />
      <div className="glass mt-3 flex items-center gap-4 rounded-[28px] p-4 shadow-soft">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-sage font-serif text-2xl font-bold text-on-sage">{user.displayName.slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">안녕하세요,</p>
          <h1 className="truncate text-[24px] font-extrabold tracking-[-0.03em]">{user.displayName}님</h1>
          <p className="text-[13px] text-muted">{user.email} · {planName[user.plan] ?? user.plan}{user.adultVerified ? " · 성인 확인 완료" : ""}</p>
        </div>
      </div>
      <TeamBanner />
      <QuickLinks />
      <MoreLinks />
      {isCreator && <a href={CONSOLE_URL} className="mt-3 flex min-h-12 items-center justify-between rounded-[22px] glass px-5 font-bold">크리에이터 스튜디오 열기 <span aria-hidden>↗</span></a>}

      <Preferences />
      <SubscriptionBox />
      <AdultVerification />
      <SectionTitle>이 기기 설정</SectionTitle>
      <LocalPrefs />

      <button type="button" onClick={() => { signOut(); router.push("/"); }} className="glass mt-10 min-h-14 w-full rounded-full font-bold">로그아웃</button>
    </Screen>
  );
}

function QuickLinks() {
  const { user } = useAuth();
  const unread = useUnreadCount(!!user);
  const row = "flex min-h-14 items-center justify-between gap-3 px-5 font-bold";
  return (
    <ul className="glass mt-6 divide-y divide-line rounded-[28px] shadow-soft">
      <li>
        <Link href="/notifications" className={row}>
          <span className="flex items-center gap-3"><BellIcon size={20} /> 알림</span>
          {unread > 0 ? <span className="rounded-full bg-olive px-2 text-[13px] leading-6 text-white">안 읽은 알림 {unread > 99 ? "99+" : unread}</span> : <span aria-hidden className="text-muted">›</span>}
        </Link>
      </li>
      <li><Link href="/me/payments" className={row}><span className="flex items-center gap-3"><span aria-hidden className="w-5 text-center">🧾</span> 내 결제 내역</span><span aria-hidden className="text-muted">›</span></Link></li>
    </ul>
  );
}

function MoreLinks() {
  const groups: { title: string; links: { href: string; emoji: string; label: string }[] }[] = [
    { title: "내 부엌", links: [
      { href: "/kitchen/cook-now", emoji: "🥕", label: "지금 만들 수 있는 요리" },
      { href: "/shopping", emoji: "🛒", label: "장보기" }, { href: "/plan", emoji: "🗓️", label: "식단" },
      { href: "/me/collections", emoji: "📦", label: "레시피 박스" }, { href: "/me/recipes", emoji: "📝", label: "내 레시피" },
      { href: "/me/feed", emoji: "👩‍🍳", label: "팔로우 피드" }, { href: "/tools", emoji: "🧮", label: "도구" },
    ] },
    { title: "배움·일", links: [
      { href: "/me/certificates", emoji: "🎓", label: "수료 확인서" }, { href: "/me/applications", emoji: "📨", label: "내 지원 내역" },
      { href: "/community?mine=1", emoji: "💬", label: "커뮤니티 내 글" }, { href: "/jobs", emoji: "💼", label: "채용" },
      { href: "/me/lives", emoji: "📺", label: "내 라이브" },
    ] },
    { title: "혜택·체험", links: [
      { href: "/me/coupons", emoji: "🎟️", label: "내 쿠폰" }, { href: "/me/testers", emoji: "🧪", label: "내 체험단" },
      { href: "/testers", emoji: "📦", label: "체험단 모집" }, { href: "/magazine", emoji: "📰", label: "매거진" },
    ] },
    { title: "발효·양조", links: [
      { href: "/kitchen/inventory", emoji: "🧂", label: "재고" }, { href: "/kitchen/tastings", emoji: "🍶", label: "시음 기록" },
      { href: "/brew-recipes", emoji: "📚", label: "양조 레시피" }, { href: "/drinks", emoji: "🍵", label: "음료 페어링" },
    ] },
  ];
  // 하단 탭에 없는 메뉴는 모두 여기서도 열 수 있게(DESIGN §10.1)
  const listed = new Set(groups.flatMap((g) => g.links.map((l) => l.href)));
  const rest = moreLinks.filter((l) => !listed.has(l.href));
  if (rest.length) groups.push({ title: "둘러보기", links: rest.map((l) => ({ href: l.href, emoji: l.emoji, label: l.label })) });
  return (
    <div className="mt-4 grid gap-4">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="mb-1.5 px-1 text-[14px] font-bold text-muted">{g.title}</h2>
          <ul className="glass grid grid-cols-2 gap-1 rounded-[28px] p-1.5 shadow-soft">
            {g.links.map((l) => (
              <li key={l.href}><Link href={l.href} className="flex min-h-14 items-center gap-2 rounded-[22px] px-3 text-[15px] font-semibold hover:bg-glass-strong"><span aria-hidden>{l.emoji}</span>{l.label}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Preferences() {
  const { user, setUser } = useAuth();
  const [avoid, setAvoid] = useState<string[]>(user?.avoidIngredients ?? []);
  const [unit, setUnit] = useState(user?.unit ?? "HOUSEHOLD");
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function save(next: { avoidIngredients?: string[]; unit?: "HOUSEHOLD" | "METRIC" }) {
    setMsg("저장하는 중…");
    try { setUser(await api.auth.preferences(next)); setMsg("저장했어요"); }
    catch (e) { setMsg(errorMessage(e)); }
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    const v = input.trim();
    if (!v || avoid.includes(v)) return;
    const next = [...avoid, v];
    setAvoid(next); setInput(""); void save({ avoidIngredients: next });
  }
  return (
    <>
      <SectionTitle action={msg ? <span role="status" className="text-[13px] text-muted">{msg}</span> : undefined}>못 먹는 재료</SectionTitle>
      <p className="mb-3 text-[15px] text-muted">알레르기가 있거나 안 먹는 재료를 적으면 추천에서 빼 줘요.</p>
      <div className="flex flex-wrap gap-2">
        {avoid.map((a) => (
          <span key={a} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-stone pl-4 pr-1 text-[15px] font-semibold">
            {a}
            <button type="button" aria-label={`${a} 빼기`} onClick={() => { const next = avoid.filter((x) => x !== a); setAvoid(next); void save({ avoidIngredients: next }); }} className="flex h-10 w-10 items-center justify-center"><XIcon size={16} /></button>
          </span>
        ))}
      </div>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <label className="flex-1"><span className="sr-only">못 먹는 재료</span><input className={inputCls} value={input} onChange={(e) => setInput(e.target.value)} placeholder="예: 땅콩, 새우" /></label>
        <SecondaryButton type="submit" className="h-14">넣기</SecondaryButton>
      </form>

      <SectionTitle>단위</SectionTitle>
      <div className="flex gap-2">
        <Chip selected={unit === "HOUSEHOLD"} onClick={() => { setUnit("HOUSEHOLD"); void save({ unit: "HOUSEHOLD" }); }}>컵·숟가락</Chip>
        <Chip selected={unit === "METRIC"} onClick={() => { setUnit("METRIC"); void save({ unit: "METRIC" }); }}>g·ml</Chip>
      </div>
    </>
  );
}

function SubscriptionBox() {
  const { user, refresh } = useAuth();
  const q = useAsync(() => api.billing.subscription(), [user?.id]);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"ask" | "done">("ask");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (q.data) setSub(q.data); }, [q.data]);
  const s = sub ?? q.data;
  const canCancel = s && (s.status === "ACTIVE" || s.status === "TRIAL" || s.status === "GRACE") && s.willRenew;
  const canPause = s && s.status === "ACTIVE";
  const appStore = s?.channel === "APPLE" || s?.channel === "GOOGLE";

  async function run(fn: () => Promise<Subscription>, doneText: string) {
    setBusy(true); setMsg(null);
    try { setSub(await fn()); setMsg(doneText); setStep("done"); void refresh(); }
    catch (e) { setMsg(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <SectionTitle>구독</SectionTitle>
      {q.loading ? <Skeleton className="h-28" /> : q.error ? <ErrorState compact error={q.error} onRetry={q.reload} /> : s && (
        <div className="rounded-[22px] glass p-5">
          <p className="text-lg font-extrabold">{planName[s.plan] ?? s.plan}</p>
          <p className="text-[15px] text-muted">{statusText[s.status]}{s.currentPeriodEnd ? ` · ${dateText(s.currentPeriodEnd)}${s.willRenew ? "에 다음 결제" : "까지"}` : ""}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(s.plan === "FREE" || s.status === "EXPIRED" || s.status === "NONE") && <SecondaryButton href="/pricing">요금제 보기</SecondaryButton>}
            {canCancel && <SecondaryButton onClick={() => { setStep("ask"); setMsg(null); setOpen(true); }}>구독 해지</SecondaryButton>}
            <SecondaryButton href="/me/payments">결제 내역</SecondaryButton>
          </div>
        </div>
      )}
      {/* 해지는 2번 안에: ① 이 시트에서 고르기 ② 끝. 일시정지 제안은 한 번만. */}
      <Sheet open={open} onClose={() => setOpen(false)} title={step === "done" ? "처리했어요" : "구독을 해지할까요?"}>
        {step === "ask" ? (
          appStore ? (
            <p className="text-[15px]">{s?.channel === "APPLE" ? "App Store" : "Google Play"}에서 결제한 구독은 휴대폰의 구독 설정에서 해지할 수 있어요.</p>
          ) : (
            <div className="space-y-3">
              {/* 확인 카드: 무엇이 일어나는지 한 장으로 */}
              <p className="text-[15px] font-bold">해지하면 이렇게 돼요</p>
              <ul className="space-y-2 rounded-[22px] glass p-4 text-[15px]">
                <li>· {s?.currentPeriodEnd ? `${dateText(s.currentPeriodEnd)}까지` : "이번 기간 끝까지"} 지금처럼 계속 쓸 수 있어요.</li>
                <li>· 그 뒤로는 결제되지 않고 무료로 바뀌어요.</li>
                <li>· 저장한 레시피와 기록은 그대로 남아요.</li>
              </ul>
              {canPause && (
                <button type="button" disabled={busy} onClick={() => run(() => api.billing.pause(1), "1달 동안 멈췄어요. 그동안 결제되지 않아요.")}
                  className="w-full rounded-[22px] glass p-4 text-left disabled:opacity-50">
                  <span className="block font-bold">대신 1달만 쉬어 갈래요</span>
                  <span className="block text-[14px] text-muted">저장한 레시피와 기록은 그대로 있어요.</span>
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => run(() => api.billing.cancel(), "해지했어요. 기간이 끝날 때까지는 계속 쓸 수 있어요.")}
                className="min-h-14 w-full rounded-[28px] bg-inverse font-bold text-inverse-fg disabled:opacity-50">{busy ? "처리하는 중…" : "해지할게요"}</button>
              <button type="button" onClick={() => setOpen(false)} className="min-h-12 w-full font-bold text-muted">취소</button>
              {msg && <p role="alert" className="text-center">{msg}</p>}
            </div>
          )
        ) : (
          <div className="space-y-4">
            <p className="text-[16px]">{msg}</p>
            <SecondaryButton onClick={() => setOpen(false)} className="w-full">닫기</SecondaryButton>
          </div>
        )}
      </Sheet>
    </>
  );
}

function AdultVerification() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState("");
  const [birthDate, setBirth] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const u = await api.auth.verifyAdult({ name: name.trim(), birthDate });
      setUser(u);
      setMsg(u.adultVerified ? "성인 확인을 마쳤어요." : "만 19세 이상만 확인할 수 있어요.");
    } catch (e) { setMsg(errorMessage(e)); } finally { setBusy(false); }
  }
  return (
    <section id="adult" className="scroll-mt-24">
      <SectionTitle>성인 확인</SectionTitle>
      {user?.adultVerified ? (
        <p className="rounded-[22px] bg-stone p-5 text-[15px]">성인 확인을 마쳤어요. 술 빚기·담금주 레시피와 전통주 상품을 볼 수 있어요.</p>
      ) : (
        <form onSubmit={submit} className="space-y-3 rounded-[22px] bg-stone p-5">
          <p className="text-[15px] text-muted">술 빚기·담금주 레시피는 만 19세 이상만 볼 수 있어요. 나중에는 휴대폰 본인 확인으로 바뀔 예정이에요.</p>
          <Field label="이름"><input className={`${inputCls} bg-paper`} required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
          <Field label="생년월일"><input className={`${inputCls} bg-paper`} required type="date" value={birthDate} onChange={(e) => setBirth(e.target.value)} autoComplete="bday" /></Field>
          {msg && <p role="status" className="font-semibold">{msg}</p>}
          <SecondaryButton type="submit" disabled={busy} className="w-full bg-paper">{busy ? "확인하는 중…" : "확인하기"}</SecondaryButton>
        </form>
      )}
    </section>
  );
}

function LocalPrefs() {
  const [s, setS] = useState<LocalSettings>({ guardian: false, textScale: 1 });
  useEffect(() => setS(readSettings()), []);
  const update = (next: LocalSettings) => { setS(next); writeSettings(next); };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-[22px] bg-stone p-5">
        <div>
          <p className="font-bold">보호자 설정</p>
          <p className="text-[14px] text-muted">불·칼·뜨거운 단계 전에 “어른이 옆에 있나요?”라고 물어봐요.</p>
        </div>
        <button type="button" role="switch" aria-checked={s.guardian} aria-label="보호자 설정" onClick={() => update({ ...s, guardian: !s.guardian })}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${s.guardian ? "bg-olive" : "bg-line"}`}>
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${s.guardian ? "left-7" : "left-1"}`} />
        </button>
      </div>
      <div className="rounded-[22px] bg-stone p-5">
        <p className="font-bold">글자 크기</p>
        <div className="mt-3 flex gap-2">
          {[{ v: 1, l: "보통" }, { v: 1.15, l: "크게" }, { v: 1.3, l: "아주 크게" }].map((o) => (
            <button key={o.v} type="button" aria-pressed={s.textScale === o.v} onClick={() => update({ ...s, textScale: o.v })}
              className={`min-h-12 flex-1 rounded-full font-semibold ${s.textScale === o.v ? "bg-inverse text-inverse-fg" : "bg-paper"}`}>{o.l}</button>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-muted">이 설정은 이 기기에만 저장돼요. <Link href="/safety" className="underline">담금주 안전 수칙</Link></p>
    </div>
  );
}
