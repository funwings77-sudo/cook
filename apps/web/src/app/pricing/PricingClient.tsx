"use client";

import { useState } from "react";
import type { BillingPeriod, Plan, PlanCode } from "@sotdam/shared";
import { planFeature, planName, won, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCheckout } from "@/lib/checkout";
import { useAsync } from "@/lib/hooks";
import { PrimaryButton, Screen } from "@/components/ui";
import { ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { CheckIcon, MinusIcon } from "@/components/Icons";

const savings = (p: Plan) => (p.monthlyKrw > 0 ? Math.round((1 - p.yearlyKrw / (p.monthlyKrw * 12)) * 100) : 0);

export function PricingClient({ initial }: { initial?: Plan[] }) {
  const { user, refresh } = useAuth();
  const pay = useCheckout();
  const plans = useAsync(() => api.billing.plans(), [], true, undefined, initial);
  const [period, setPeriod] = useState<BillingPeriod>("MONTHLY");
  const [busy, setBusy] = useState<PlanCode | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const list = (plans.data ?? []).slice().sort((a, b) => a.monthlyKrw - b.monthlyKrw);
  const paid = list.filter((p) => p.code !== "FREE");
  const maxSave = Math.max(0, ...paid.map(savings));
  // 가장 많이 고르는 플랜 하나만 강조(사프란은 한 곳)
  const featured: PlanCode | undefined = paid.find((p) => p.code === "PLUS")?.code ?? paid[0]?.code;

  async function checkout(code: Exclude<PlanCode, "FREE">) {
    setBusy(code); setMsg(null);
    // 웹 결제는 결제 페이지(토스)로 넘어간다. 개발용 INSTANT 모드면 바로 끝난다.
    await pay.start({ kind: "SUBSCRIPTION", plan: code, period }, {
      loggedIn: !!user,
      onDone: () => { void refresh(); setMsg(t("구독을 시작했어요. 고마워요!")); },
    });
    setBusy(null);
  }

  return (
    <Screen>
      <PageHead title={t("요금제")} back="/me" soft={t("무료로도 충분하고,")} strong={t("더 쓰고 싶으면 구독")} sub={t("무료로도 충분히 요리할 수 있어요. 더 많이 쓰고 싶을 때 구독해요.")} />

      <div role="radiogroup" aria-label={t("결제 주기")} className="segment mt-5">
        {(["MONTHLY", "YEARLY"] as const).map((p) => (
          <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}>
            {p === "MONTHLY" ? t("매달") : `${t("1년")}${maxSave > 0 ? `, ${t("최대 {n}% 아껴요", { n: maxSave })}` : ""}`}
          </button>
        ))}
      </div>

      {(msg || pay.error) && <p role="status" className="anim-fade mt-4 rounded-[18px] bg-stone px-4 py-[15px] text-[15px] font-semibold">{msg ?? pay.error}</p>}

      {plans.loading ? (
        <div className="mt-6 grid gap-3"><Skeleton className="h-80" /><Skeleton className="h-80" /><Skeleton className="h-80" /></div>
      ) : plans.error ? (
        <div className="mt-6"><ErrorState error={plans.error} onRetry={plans.reload} /></div>
      ) : (
        <div className="mt-6 grid gap-3">
          {list.map((p) => {
            const current = user?.plan === p.code;
            const price = period === "MONTHLY" ? p.monthlyKrw : p.yearlyKrw;
            const save = savings(p);
            return (
              <article key={p.code} className={`flex flex-col rounded-[24px] border p-5 ${p.code === featured ? "border-sage bg-sd-brand-weak" : "border-line bg-white"}`}>
                <div className="flex items-center justify-between gap-3">
                <h2 className="text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{planName(p)}</h2>
                <p className="text-[20px] font-semibold tracking-[-0.6px]">
                  {p.code === "FREE" ? won(0) : won(price)}
                  {p.code !== "FREE" && <span className="text-[15px] font-medium text-muted"> / {period === "MONTHLY" ? t("달") : t("년")}</span>}
                </p>
                </div>
                {p.code !== "FREE" && period === "YEARLY" && save > 0 && <p className="mt-1 text-[14px] leading-5 text-[#80590a]">{t("매달 내는 것보다 {n}% 아껴요 (한 달 {price})", { n: save, price: won(p.yearlyKrw / 12) })}</p>}
                {p.trialDays > 0 && p.code !== "FREE" && <p className="mt-1 text-[14px] leading-5 text-muted">{t("처음 {n}일은 무료 체험이에요. 체험이 끝나기 전에 해지하면 돈이 나가지 않아요.", { n: p.trialDays })}</p>}
                {p.seats > 1 && <p className="mt-1 text-[14px] leading-5 text-muted">{t("최대 {n}명이 함께 써요", { n: p.seats })}</p>}
                <ul className="mt-3.5 flex-1 space-y-[7px] text-[15px] leading-[22px] [&_svg]:!mr-2.5 [&_svg]:text-[#b07d00]">
                  {p.features.map((f) => <li key={f}><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{planFeature(f)}</li>)}
                  <li><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{t("AI 재료 추천")} {p.limits.aiPantryPerMonth < 0 || p.limits.aiPantryPerMonth > 999 ? t("넉넉하게") : t("한 달 {n}번", { n: p.limits.aiPantryPerMonth })}</li>
                  <li><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{t("발효 기록")} {p.limits.activeBatches < 0 || p.limits.activeBatches > 999 ? t("넉넉하게") : t("한 번에 {n}개", { n: p.limits.activeBatches })}</li>
                  <li>{p.limits.ads ? <MinusIcon size={14} className="mr-1.5 inline align-[-1px]" /> : <CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />}{p.limits.ads ? t("광고가 보여요(요리 모드에는 없어요)") : t("광고 없이")}</li>
                  {p.limits.offline && <li><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{t("인터넷 없이 보기")}</li>}
                  {p.limits.classesIncluded && <li><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{t("클래스 포함")}</li>}
                </ul>
                <div className="mt-[18px]">
                  {p.code === "FREE" ? (
                    <p className="text-[14px] leading-5 text-muted">{current || !user ? t("지금 쓰고 있어요") : t("무료 기능은 언제나 그대로예요")}</p>
                  ) : current ? (
                    <p className="text-center font-bold">{t("지금 쓰고 있어요")}</p>
                  ) : p.code === featured ? (
                    <PrimaryButton onClick={() => checkout(p.code as Exclude<PlanCode, "FREE">)} disabled={busy !== null}>
                      {busy === p.code ? t("결제를 준비하는 중…") : p.trialDays ? t("무료 체험 시작") : t("구독하기")}
                    </PrimaryButton>
                  ) : (
                    <PrimaryButton accent={false} onClick={() => checkout(p.code as Exclude<PlanCode, "FREE">)} disabled={busy !== null}>
                      {busy === p.code ? t("결제를 준비하는 중…") : p.trialDays ? t("무료 체험 시작") : t("구독하기")}
                    </PrimaryButton>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="mt-[22px] rounded-[18px] bg-stone px-4 py-[15px] text-[14px] leading-[21px]">
        <h2 className="font-bold">{t("무료로 쓸 수 있는 것 (솔직하게 알려 드려요)")}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>{t("무료 레시피는 처음부터 끝까지 다 볼 수 있고, 요리 모드·타이머·음성 명령도 다 돼요.")}</li>
          <li>{t("구독 레시피도 사진, 재료, 앞 2단계는 무료로 볼 수 있어요.")}</li>
          <li>{t("가진 재료로 AI 추천은 한 달에 3번, 발효 기록은 한 번에 3개까지예요.")}</li>
          <li>{t("목록에 광고가 6장에 1개까지 보일 수 있어요. 요리 모드에는 광고가 절대 없어요.")}</li>
          <li>{t("해지는 ‘나’에서 두 번만 누르면 끝나요. 해지해도 남은 기간은 계속 쓸 수 있어요.")}</li>
        </ul>
        <p className="mt-3 text-[13px] text-muted">{t("앱에서 결제한 구독은 App Store·Google Play에서 관리해요. 가격은 부가세 포함이에요.")}</p>
      </section>
    </Screen>
  );
}
