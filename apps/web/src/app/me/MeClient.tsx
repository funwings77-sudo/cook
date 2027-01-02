"use client";

import { LanguagePicker } from "@/components/LanguagePicker";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Subscription } from "@sotdam/shared";
import { t, localized, getLocale } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { useAsync } from "@/lib/hooks";
import { readSettings, writeSettings, type LocalSettings } from "@/lib/storage";
import { dateText } from "@/lib/format";
import { CONSOLE_URL } from "@/lib/config";
import { Chip, Field, IconCircle, MenuList, Screen, SecondaryButton, SectionBand, SectionTitle, ShortcutRow, inputCls } from "@/components/ui";
import { moreLinks } from "@/components/Nav";
import { ErrorState, Skeleton } from "@/components/states";
import { PasswordInput } from "@/components/PasswordInput";
import { Sheet } from "@/components/Sheet";
import { BellIcon, ChevronRight, HeartIcon, Ic, XIcon } from "@/components/Icons";
import { useUnreadCount } from "@/lib/notifications";
import { TeamBanner } from "@/components/TeamBanner";

const planName: Record<string, string> = localized({ FREE: "무료", PLUS: "플러스", FAMILY: "패밀리", MASTER: "마스터" });
const statusText: Record<Subscription["status"], string> = localized({
  NONE: "구독하지 않았어요", TRIAL: "무료 체험 중이에요", ACTIVE: "구독 중이에요", PAUSED: "잠시 멈춤 중이에요",
  GRACE: "결제를 확인하고 있어요", CANCELED: "해지했어요(기간 끝까지 쓸 수 있어요)", EXPIRED: "구독이 끝났어요",
});

export function MeClient() {
  const { user, ready, signOut } = useAuth();
  const router = useRouter();
  if (!ready) return <Screen><Skeleton className="h-64" /></Screen>;
  if (!user) {
    return (
      <Screen>
        <header className="flex min-h-[54px] items-center justify-between gap-3 pt-2">
        <h1 className="text-[25px] font-semibold leading-[34px] tracking-[-0.9px]">{t("나")}</h1>
      </header>
        <section className="mt-5 flex items-center gap-3.5 rounded-[22px] bg-sd-brand-weak p-[18px]">
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-semibold leading-[23px]">{t("반가워요,")} {t("솥담에 오셨네요")}</p>
            <p className="text-[14px] leading-5 text-muted">{t("로그인하면 {what}", { what: t("못 먹는 재료, 구독, 성인 확인을 관리할 수 있어요") })}</p>
          </div>
          <Link href="/login?next=%2Fme" className="sd-press flex h-[46px] shrink-0 items-center rounded-[14px] bg-sage px-[17px] text-[15px] font-semibold text-on-sage">{t("로그인하기")}</Link>
        </section>
        <MoreLinks />
        <div className="mt-[22px]"><LocalPrefs /></div>
      </Screen>
    );
  }
  const isCreator = user.roles.some((r) => r === "CREATOR" || r === "BUSINESS");
  return (
    <Screen>
      <header className="flex min-h-[54px] items-center justify-between gap-3 pt-2">
        <h1 className="text-[25px] font-semibold leading-[34px] tracking-[-0.9px]">{t("나")}</h1>
        <IconCircle label={t("알림")} href="/notifications"><BellIcon size={19} /></IconCircle>
      </header>
      {/* 프로필 줄(DESIGN §14.4): 카드 없이 원(64) + 이름 + 옅은 한 줄 */}
      <div className="flex items-center gap-4 py-3">
        <span className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[19px] bg-sd-neutral-weak text-[22px] font-bold text-sd-fg">{user.displayName.slice(0, 1)}</span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{t("{name}님", { name: user.displayName })}</h2>
          <p className="truncate text-t3 text-sd-fg-subtle">{user.email.endsWith("@sns.sotdam.invalid") ? t("SNS 간편 로그인 계정") : user.email}{user.adultVerified ? `, ${t("성인 확인 완료")}` : ""}</p>
        </div>
      </div>
      {/* 구독 안내 점선 상자 */}
      <a href="#subscription" className="sd-press flex min-h-[58px] items-center justify-between gap-3 rounded-[18px] bg-sd-brand-weak px-[18px] py-3">
        <span className="text-t4 font-bold text-sd-fg-brand">{planName[user.plan] ?? user.plan}</span>
        <span className="flex min-w-0 items-center gap-1 text-t3 text-sd-fg-muted"><span className="truncate">{user.plan === "FREE" ? t("구독하면 광고 없이 모든 레시피를 볼 수 있어요") : t("구독 관리")}</span><ChevronRight size={14} /></span>
      </a>
      <ShortcutRow items={[
        { href: "/me/collections", icon: "📦", label: t("레시피 박스") },
        { href: "/shopping", icon: "🛒", label: t("장보기") },
        { href: "/plan", icon: "🗓️", label: t("식단") },
      ]} />
      <TeamBanner />
      <SectionBand />
      <QuickLinks />
      <SectionBand />
      <MoreLinks shortcuts />
      {isCreator && <a href={CONSOLE_URL} className="mt-[22px] flex min-h-[54px] items-center justify-between rounded-[17px] border border-line px-4 font-semibold">{t("크리에이터 스튜디오 열기")} <Ic name="arrowUpRight" size={18} exact /></a>}

      <SectionBand className="mt-4" />
      <Preferences />
      <div id="subscription" className="scroll-mt-4"><SubscriptionBox /></div>
      <AdultVerification />
      <SectionTitle>{t("이 기기 설정")}</SectionTitle>
      <LocalPrefs />

      <button type="button" onClick={() => { signOut(); router.push("/"); }} className="border border-line bg-white mt-10 min-h-14 w-full rounded-[17px] font-bold">{t("로그아웃")}</button>
      <DeleteAccount />
    </Screen>
  );
}

function QuickLinks() {
  const { user } = useAuth();
  const unread = useUnreadCount(!!user);
  return (
    <MenuList title={t("나의 활동")} items={[
      { href: "/me/saved", icon: <HeartIcon size={20} />, label: t("찜목록") },
      { href: "/notifications", icon: <BellIcon size={20} />, label: t("알림"),
        right: unread > 0 ? <span className="rounded-[14px] bg-sd-brand-solid px-2 text-t3 font-bold leading-6 text-sd-fg-on-brand">{t("안 읽은 알림 {n}", { n: unread > 99 ? "99+" : unread })}</span> : undefined },
      { href: "/me/payments", icon: "🧾", label: t("내 결제 내역") },
    ]} />
  );
}

// shortcuts: 위 바로가기 줄(레시피 박스·장보기·식단)이 보일 때는 같은 링크를 목록에서 빼 두 번 나오지 않게 한다
function MoreLinks({ shortcuts = false }: { shortcuts?: boolean }) {
  const groups: { title: string; links: { href: string; emoji: string; label: string }[] }[] = [
    { title: t("내 부엌"), links: [
      { href: "/kitchen/cook-now", emoji: "🥕", label: t("지금 만들 수 있는 요리") },
      { href: "/kitchen#cooks", emoji: "🍳", label: t("만든 요리") },
      ...(shortcuts ? [] : [
        { href: "/shopping", emoji: "🛒", label: t("장보기") }, { href: "/plan", emoji: "🗓️", label: t("식단") },
        { href: "/me/collections", emoji: "📦", label: t("레시피 박스") },
      ]),
      { href: "/me/recipes", emoji: "📝", label: t("내 레시피") },
      { href: "/me/feed", emoji: "👩‍🍳", label: t("팔로우 피드") }, { href: "/tools", emoji: "🧮", label: t("도구") },
    ] },
    { title: t("배움·일"), links: [
      { href: "/me/certificates", emoji: "🎓", label: t("수료 확인서") }, { href: "/me/applications", emoji: "📨", label: t("내 지원 내역") },
      { href: "/community?mine=1", emoji: "💬", label: t("커뮤니티 내 글") }, { href: "/jobs", emoji: "💼", label: t("채용") },
      { href: "/me/lives", emoji: "📺", label: t("내 라이브") },
    ] },
    { title: t("혜택·체험"), links: [
      { href: "/me/coupons", emoji: "🎟️", label: t("내 쿠폰") }, { href: "/me/testers", emoji: "🧪", label: t("내 체험단") },
      { href: "/testers", emoji: "🎁", label: t("체험단 모집") }, { href: "/magazine", emoji: "📖", label: t("매거진") },
    ] },
    { title: t("발효·양조"), links: [
      { href: "/kitchen/inventory", emoji: "🧂", label: t("재고") }, { href: "/kitchen/tastings", emoji: "🍶", label: t("시음 기록") },
      { href: "/brew-recipes", emoji: "📚", label: t("양조 레시피") }, { href: "/drinks", emoji: "🍵", label: t("음료 페어링") },
    ] },
  ];
  // 하단 탭에 없는 메뉴는 모두 여기서도 열 수 있게(DESIGN §10.1)
  const listed = new Set([...groups.flatMap((g) => g.links.map((l) => l.href)), ...(shortcuts ? ["/shopping", "/plan", "/me/collections"] : [])]);
  const rest = moreLinks.filter((l) => !listed.has(l.href));
  if (rest.length) groups.push({ title: t("둘러보기"), links: rest.map((l) => ({ href: l.href, emoji: l.emoji, label: t(l.label) })) });
  return (
    <div>
      {groups.map((g, i) => (
        <div key={g.title}>
          {i > 0 && <SectionBand />}
          <MenuList title={g.title} items={g.links.map((l) => ({ href: l.href, icon: l.emoji, label: l.label }))} />
        </div>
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
    setMsg(t("저장하는 중…"));
    try { setUser(await api.auth.preferences(next)); setMsg(t("저장했어요")); }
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
      <SectionTitle action={msg ? <span role="status" className="text-[13px] text-muted">{msg}</span> : undefined}>{t("못 먹는 재료")}</SectionTitle>
      <p className="mb-3 text-[15px] text-muted">{t("알레르기가 있거나 안 먹는 재료를 적으면 추천에서 빼 줘요.")}</p>
      <div className="flex flex-wrap gap-2">
        {avoid.map((a) => (
          <span key={a} className="inline-flex min-h-10 items-center gap-1 rounded-[14px] bg-stone pl-4 pr-1 text-[15px] font-semibold">
            {a}
            <button type="button" aria-label={t("{name} 빼기", { name: a })} onClick={() => { const next = avoid.filter((x) => x !== a); setAvoid(next); void save({ avoidIngredients: next }); }} className="flex h-10 w-10 items-center justify-center"><XIcon size={16} /></button>
          </span>
        ))}
      </div>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <label className="flex-1"><span className="sr-only">{t("못 먹는 재료")}</span><input className={inputCls} value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("예: 땅콩, 새우")} /></label>
        <SecondaryButton type="submit" className="h-14">{t("넣기")}</SecondaryButton>
      </form>

      <SectionTitle>{t("단위")}</SectionTitle>
      <div className="flex gap-2">
        <Chip selected={unit === "HOUSEHOLD"} onClick={() => { setUnit("HOUSEHOLD"); void save({ unit: "HOUSEHOLD" }); }}>{t("컵·숟가락")}</Chip>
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
      <SectionTitle>{t("구독")}</SectionTitle>
      {q.loading ? <Skeleton className="h-28" /> : q.error ? <ErrorState compact error={q.error} onRetry={q.reload} /> : s && (
        <div className="card p-[18px]">
          <p className="text-lg font-extrabold">{planName[s.plan] ?? s.plan}</p>
          <p className="text-[15px] text-muted">{statusText[s.status]}{s.currentPeriodEnd ? `, ${s.willRenew ? t("{date}에 다음 결제", { date: dateText(s.currentPeriodEnd) }) : t("{date}까지", { date: dateText(s.currentPeriodEnd) })}` : ""}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(s.plan === "FREE" || s.status === "EXPIRED" || s.status === "NONE") && <SecondaryButton href="/pricing">{t("요금제 보기")}</SecondaryButton>}
            {canCancel && <SecondaryButton onClick={() => { setStep("ask"); setMsg(null); setOpen(true); }}>{t("구독 해지")}</SecondaryButton>}
            <SecondaryButton href="/me/payments">{t("결제 내역")}</SecondaryButton>
          </div>
        </div>
      )}
      {/* 해지는 2번 안에: ① 이 시트에서 고르기 ② 끝. 일시정지 제안은 한 번만. */}
      <Sheet open={open} onClose={() => setOpen(false)} title={step === "done" ? t("처리했어요") : t("구독을 해지할까요?")}>
        {step === "ask" ? (
          appStore ? (
            <p className="text-[15px]">{t("{store}에서 결제한 구독은 휴대폰의 구독 설정에서 해지할 수 있어요.", { store: s?.channel === "APPLE" ? "App Store" : "Google Play" })}</p>
          ) : (
            <div className="space-y-3">
              {/* 확인 카드: 무엇이 일어나는지 한 장으로 */}
              <p className="text-[15px] font-bold">{t("해지하면 이렇게 돼요")}</p>
              <ul className="list-disc space-y-1.5 rounded-[18px] bg-stone py-4 pl-9 pr-4 text-[15px]">
                <li>{s?.currentPeriodEnd ? t("{date}까지 지금처럼 계속 쓸 수 있어요.", { date: dateText(s.currentPeriodEnd) }) : t("이번 기간 끝까지 지금처럼 계속 쓸 수 있어요.")}</li>
                <li>{t("그 뒤로는 결제되지 않고 무료로 바뀌어요.")}</li>
                <li>{t("저장한 레시피와 기록은 그대로 남아요.")}</li>
              </ul>
              {canPause && (
                <button type="button" disabled={busy} onClick={() => run(() => api.billing.pause(1), t("1달 동안 멈췄어요. 그동안 결제되지 않아요."))}
                  className="card w-full p-4 text-left disabled:opacity-50">
                  <span className="block font-bold">{t("대신 1달만 쉬어 갈래요")}</span>
                  <span className="block text-[14px] text-muted">{t("저장한 레시피와 기록은 그대로 있어요.")}</span>
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => run(() => api.billing.cancel(), t("해지했어요. 기간이 끝날 때까지는 계속 쓸 수 있어요."))}
                className="min-h-[54px] w-full rounded-[17px] bg-sage font-bold text-on-sage disabled:opacity-50">{busy ? t("처리하는 중…") : t("해지할게요")}</button>
              <button type="button" onClick={() => setOpen(false)} className="min-h-12 w-full font-bold text-muted">{t("취소")}</button>
              {msg && <p role="alert" className="text-center">{msg}</p>}
            </div>
          )
        ) : (
          <div className="space-y-4">
            <p className="text-[16px]">{msg}</p>
            <SecondaryButton onClick={() => setOpen(false)} className="w-full">{t("닫기")}</SecondaryButton>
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
      setMsg(u.adultVerified ? t("성인 확인을 마쳤어요.") : t("만 19세 이상만 확인할 수 있어요."));
    } catch (e) { setMsg(errorMessage(e)); } finally { setBusy(false); }
  }
  return (
    <section id="adult" className="scroll-mt-24">
      <SectionTitle>{t("성인 확인")}</SectionTitle>
      {user?.adultVerified ? (
        <p className="card p-[18px] text-[15px]">{t("성인 확인을 마쳤어요. 술 빚기·담금주 레시피와 전통주 상품을 볼 수 있어요.")}</p>
      ) : (
        <form onSubmit={submit} className="space-y-3 card p-[18px]">
          <p className="text-[15px] text-muted">{t("술 빚기·담금주 레시피는 만 19세 이상만 볼 수 있어요. 나중에는 휴대폰 본인 확인으로 바뀔 예정이에요.")}</p>
          <Field label={t("이름")}><input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
          <Field label={t("생년월일")}><input className={inputCls} required type="date" value={birthDate} onChange={(e) => setBirth(e.target.value)} autoComplete="bday" /></Field>
          {msg && <p role="status" className="font-semibold">{msg}</p>}
          <SecondaryButton type="submit" disabled={busy} className="w-full">{busy ? t("확인하는 중…") : t("확인하기")}</SecondaryButton>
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
    <div className="space-y-[22px]">
      <LanguagePicker />
      <div className="flex items-center justify-between gap-3.5">
        <div>
          <p className="text-[17px] font-semibold leading-[25px] tracking-[-0.6px]">{t("보호자 설정")}</p>
          <p className="text-[14px] leading-[21px] text-muted">{t("불·칼·뜨거운 단계 전에 “어른이 옆에 있나요?”라고 물어봐요.")}</p>
        </div>
        <button type="button" role="switch" aria-checked={s.guardian} aria-label={t("보호자 설정")} onClick={() => update({ ...s, guardian: !s.guardian })}
          className={`relative h-[30px] w-[50px] shrink-0 rounded-[15px] transition-colors ${s.guardian ? "bg-sage" : "bg-[#d6d3cc]"}`}>
          <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white transition-all ${s.guardian ? "left-[23px]" : "left-[3px]"}`} />
        </button>
      </div>
      <div>
        <p className="mb-2.5 text-[17px] font-semibold leading-[25px] tracking-[-0.6px]">{t("글자 크기")}</p>
        <div className="segment">
          {[{ v: 1, l: t("보통") }, { v: 1.15, l: t("크게") }, { v: 1.3, l: t("아주 크게") }].map((o) => (
            <button key={o.v} type="button" aria-pressed={s.textScale === o.v} onClick={() => update({ ...s, textScale: o.v })}>{o.l}</button>
          ))}
        </div>
      <p className="mx-0.5 mt-[9px] text-[14px] leading-[21px] text-muted">{t("이 설정은 이 기기에만 저장돼요.")} <Link href="/safety" className="underline">{t("담금주 안전 수칙")}</Link></p>
      </div>
    </div>
  );
}

function DeleteAccount() {
  const { signOut } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<{ needsPassword: boolean; confirmText: string } | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function start() {
    setOpen(true); setMsg(null); setPassword(""); setConfirm("");
    try { setInfo(await api.auth.deletionInfo()); } catch (e) { setMsg(errorMessage(e)); }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!info) return;
    setBusy(true); setMsg(null);
    try {
      await api.auth.deleteAccount({ confirm: confirm.trim(), ...(info.needsPassword ? { password } : {}) });
      signOut();
      router.push("/?deleted=1");
    } catch (e) { setMsg(errorMessage(e)); setBusy(false); }
  }
  // 한국어 화면은 '탈퇴', 다른 언어 화면은 'DELETE'(서버가 둘 다 받는다)
  const word = getLocale() === "ko" ? (info?.confirmText ?? "탈퇴") : "DELETE";
  return (
    <>
      <div className="mt-6 text-center">
        <button type="button" onClick={start} className="min-h-12 px-4 text-[14px] text-muted underline">{t("회원 탈퇴")}</button>
      </div>
      <Sheet open={open} onClose={() => !busy && setOpen(false)} title={t("회원 탈퇴")}>
        <form onSubmit={submit} className="space-y-4">
          <p className="text-[15px] font-bold">{t("탈퇴하면 되돌릴 수 없어요.")}</p>
          <ul className="list-disc space-y-1 pl-5 text-[14px]">
            <li>{t("이메일·닉네임·생년월일과 냉장고·장보기·저장한 레시피·내 레시피·알림은 바로 지워져요.")}</li>
            <li>{t("공개한 레시피·글·후기는 남고, 작성자가 '탈퇴한 회원'으로 바뀌어요. 먼저 지우고 싶으면 탈퇴 전에 지워 주세요.")}</li>
            <li>{t("결제·주문 기록은 법에 따라 5년 동안 보관한 뒤 지워요.")}</li>
            <li>{t("웹 정기 결제는 다음 결제부터 멈춰요. 앱 스토어 구독은 스토어에서 직접 해지해 주세요.")}</li>
          </ul>
          {info?.needsPassword && (
            <Field label={t("비밀번호")}><PasswordInput required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
          )}
          <Field label={t("확인을 위해 '{word}'라고 적어 주세요", { word })}>
            <input className={inputCls} required value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </Field>
          {msg && <p role="alert" className="font-semibold text-tomato">{msg}</p>}
          <div className="flex gap-2">
            <SecondaryButton type="button" onClick={() => setOpen(false)} disabled={busy} className="flex-1">{t("그만두기")}</SecondaryButton>
            <button type="submit" disabled={busy || !info || confirm.trim() !== word || (info.needsPassword && !password)}
              className="min-h-14 flex-1 rounded-[17px] bg-tomato font-bold text-white disabled:opacity-50">{busy ? t("탈퇴하는 중…") : t("탈퇴하기")}</button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
