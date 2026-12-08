import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { localized, planFeature, planName, t, won, type BillingPeriod, type Plan, type PlanCode } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { buyPackage, findPackage, getCurrentOffering, restore, storeReady } from "@/lib/purchases";
import { refreshUser, requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { ConfirmSheet } from "@/ui/Confirm";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

const REASON: Record<string, string> = localized({
  ai: "오늘 쓸 수 있는 무료 AI 도우미를 다 썼어요. 구독하면 하루 30번까지 써요.",
  recipe: "구독하면 잠긴 레시피를 모두 볼 수 있어요.",
  batch: "무료로는 발효 기록을 3개까지 쓸 수 있어요.",
  box: "무료로는 레시피 박스를 3개까지 만들 수 있어요.",
  expert: "전문가 상담은 구독 회원만 쓸 수 있어요. 48시간 안에 검수 크리에이터가 답해요.",
  mealplan: "무료로는 하루치 식단만 제안받아요. 구독하면 일주일을 한 번에 채워요.",
  import: "이번 달 사진 가져오기를 다 썼어요. 구독하면 한 달 30번까지 써요.",
  class: "마스터 구독이면 포함된 클래스를 모두 볼 수 있어요.",
  magazine: "구독하면 매거진을 끝까지 읽을 수 있어요.",
  live: "마스터 패스 라이브는 마스터 구독이면 무료로 볼 수 있어요.",
});

const savingPct = (pl: Plan) => (pl.monthlyKrw > 0 ? Math.round((1 - pl.yearlyKrw / (pl.monthlyKrw * 12)) * 100) : 0);

/** 구독 페이월: 플랜은 API, 결제는 스토어 인앱결제(RevenueCat)만. */
export default function Paywall() {
  const p = usePalette();
  const user = useUser();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const plans = useAsync(() => api.billing.plans().then((l) => l.filter((x) => x.code !== "FREE")), []);
  const offering = useAsync(() => getCurrentOffering(), [], storeReady());
  const [period, setPeriod] = useState<BillingPeriod>("YEARLY");
  const [code, setCode] = useState<PlanCode>("PLUS");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (plans.data?.length && !plans.data.some((x) => x.code === code)) setCode(plans.data[0].code);
  }, [plans.data, code]);

  const plan = plans.data?.find((x) => x.code === code);
  const pkg = useMemo(() => findPackage(offering.data ?? null, code, period), [offering.data, code, period]);
  const ready = storeReady() && !!pkg;
  const maxSaving = Math.max(0, ...(plans.data ?? []).map(savingPct));

  const buy = async () => {
    if (!pkg) return;
    if (!requireLogin(t("구독을 계정에 연결하려면 로그인이 필요해요."))) return;
    setBusy(true);
    setMsg(null);
    try {
      if ((await buyPackage(pkg)) === "cancelled") return setConfirm(false);
      setConfirm(false);
      haptic.success();
      // 스토어 → RevenueCat → 서버 웹훅으로 반영되므로 잠깐 기다리며 확인
      for (let i = 0; i < 5; i++) {
        const u = await refreshUser().catch(() => null);
        if (u && u.plan !== "FREE") break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      router.back();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const onRestore = async () => {
    if (!requireLogin(t("구매를 복원하려면 로그인이 필요해요."))) return;
    setMsg(null);
    try {
      const ok = await restore();
      await refreshUser().catch(() => undefined);
      setMsg(ok ? t("구매를 복원했어요.") : t("복원할 구매가 없어요."));
    } catch (e) {
      setMsg(errorMessage(e));
    }
  };

  return (
    <Screen
      back
      title={t("솥담 구독")}
      headline={{ soft: t("광고 없이,"), strong: t("모든 레시피를 끝까지") }}
      subtitle={(reason && REASON[reason]) || undefined}
      footer={
        storeReady() ? (
          <PrimaryButton
            label={plan?.trialDays ? t("{n}일 무료로 시작", { n: plan.trialDays }) : t("구독 시작")}
            large
            onPress={() => requireLogin(t("구독을 계정에 연결하려면 로그인이 필요해요.")) && setConfirm(true)}
            disabled={!ready || !plan || user?.plan === code}
          />
        ) : (
          <View style={[styles.notReady, glass(p)]}>
            <Text variant="bodyBold" center>
              {t("스토어 결제 준비 중이에요")}
            </Text>
          </View>
        )
      }
    >
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Chip label={t("매달")} selected={period === "MONTHLY"} onPress={() => setPeriod("MONTHLY")} />
        </View>
        <View style={{ flex: 1 }}>
          <Chip label={maxSaving > 0 ? t("1년 (최대 {n}% 아껴요)", { n: maxSaving }) : t("1년")} selected={period === "YEARLY"} onPress={() => setPeriod("YEARLY")} />
        </View>
      </View>

      {plans.loading ? (
        <>
          <Skeleton height={120} />
          <Skeleton height={120} />
        </>
      ) : plans.error ? (
        <ErrorState error={plans.error} onRetry={plans.reload} />
      ) : (
        plans.data?.slice(0, 3).map((pl) => {
          const on = pl.code === code;
          const sp = findPackage(offering.data ?? null, pl.code, period);
          const price = sp?.product.priceString ?? won(period === "MONTHLY" ? pl.monthlyKrw : pl.yearlyKrw);
          return (
            <Pressable
              key={pl.code}
              onPress={() => setCode(pl.code)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[styles.plan, { borderColor: on ? p.text : p.line }]}
            >
              <View style={styles.planHead}>
                <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={p.text} />
                <Text variant="h2" style={{ flex: 1 }}>
                  {planName(pl)}
                </Text>
                <View style={{ alignItems: "flex-end" }}>
                  <Text variant="bodyBold">
                    {price}
                    <Text variant="caption" color={p.muted}>
                      {period === "MONTHLY" ? ` / ${t("달")}` : ` / ${t("년")}`}
                    </Text>
                  </Text>
                  {period === "YEARLY" && savingPct(pl) > 0 ? (
                    <Text variant="caption" color={p.muted}>
                      {t("한 달 {amount} · {n}% 아껴요", { amount: won(Math.round(pl.yearlyKrw / 12)), n: savingPct(pl) })}
                    </Text>
                  ) : null}
                </View>
              </View>
              {pl.features.slice(0, 4).map((f) => (
                <View key={f} style={styles.feature}>
                  <Ionicons name="checkmark" size={18} color={p.success} />
                  <Text variant="body" style={{ flex: 1 }}>
                    {planFeature(f)}
                  </Text>
                </View>
              ))}
              {pl.seats > 1 ? (
                <Text variant="caption" color={p.muted}>
                  {t("최대 {n}명이 함께 써요", { n: pl.seats })}
                </Text>
              ) : null}
            </Pressable>
          );
        })
      )}

      {storeReady() && offering.data !== undefined && !pkg && !offering.loading ? (
        <Text variant="body" color={p.muted}>
          {t("이 플랜은 스토어에 아직 올라가지 않았어요. 스토어 결제 준비 중이에요.")}
        </Text>
      ) : null}
      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}

      <Text variant="caption" color={p.muted}>
        {t("결제는 App Store·Google Play 계정으로 돼요. 기간이 끝나기 24시간 전까지 해지하지 않으면 자동으로 갱신돼요. 해지와 변경은 스토어의 구독 관리에서 할 수 있어요.")}
      </Text>
      {storeReady() ? <TextButton label={t("구매 복원하기")} onPress={onRestore} /> : null}
      {plan ? (
        <ConfirmSheet
          visible={confirm}
          title={t("{name} 구독을 시작할까요?", { name: planName(plan) })}
          amount={`${pkg?.product.priceString ?? won(period === "MONTHLY" ? plan.monthlyKrw : plan.yearlyKrw)} / ${period === "MONTHLY" ? t("달") : t("년")}`}
          points={[
            plan.trialDays ? t("처음 {n}일은 무료예요. 그 뒤부터 결제돼요.", { n: plan.trialDays }) : t("지금 바로 결제돼요."),
            t("{period} 자동으로 갱신돼요. 끝나기 24시간 전까지 스토어에서 해지할 수 있어요.", { period: period === "MONTHLY" ? t("매달") : t("매년") }),
            t("App Store·Google Play 계정으로 결제돼요."),
          ]}
          confirmLabel={t("구독하기")}
          onConfirm={buy}
          onCancel={() => setConfirm(false)}
          busy={busy}
          note={msg}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  plan: { borderRadius: radius.card, padding: 16, gap: 8, borderWidth: 2 },
  planHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  feature: { flexDirection: "row", alignItems: "center", gap: 8 },
  notReady: { minHeight: 56, borderRadius: radius.button, alignItems: "center", justifyContent: "center" },
});
