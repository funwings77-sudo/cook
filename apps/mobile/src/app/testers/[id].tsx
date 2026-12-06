import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { t, won } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel } from "@/lib/labels";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { rememberProduct, testerAppStatusLabel, testerCampaignStatusLabel } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { ConfirmCard } from "@/ui/Confirm";
import { Cover } from "@/ui/Cover";
import { Field } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen, Section } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { StatusPill } from "@/ui/V4";

/** 체험단 상세 + 지원(질문 답하기 → 확인 → 지원). */
export default function TesterDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const res = useAsync(() => api.testers.get(Number(id)), [id, user?.id]);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const c = res.data;
  if (!c) {
    return (
      <Screen back title={t("체험단")}>
        {res.loading ? <Skeleton height={260} /> : errorKind(res.error) === "notFound" ? <EmptyState icon="gift-outline" title={t("체험단을 찾을 수 없어요")} /> : <ErrorState error={res.error} onRetry={res.reload} />}
      </Screen>
    );
  }
  if (c.product.adultOnly && !adult) {
    return (
      <Screen back title={t("체험단")}>
        <EmptyState icon="wine-outline" title={t("성인 확인 뒤에 볼 수 있어요")} action={<SecondaryButton label={t("성인 확인하기")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")} />} />
      </Screen>
    );
  }
  const applied = done || !!c.myApplication;
  const recruiting = c.status === "RECRUITING" && new Date(c.applyBy).getTime() > Date.now();
  return (
    <Screen
      back
      title={t("체험단")}
      headline={{ soft: `${c.brand.displayName} · ${t("{n}명 모집", { n: c.slots })}`, strong: c.title }}
      footer={
        applied ? (
          <SecondaryButton label={t("내 체험단 보기")} icon="checkmark" onPress={() => router.push("/testers/mine")} />
        ) : recruiting ? (
          <PrimaryButton label={t("지원하기")} onPress={() => requireLogin(t("지원하려면 로그인이 필요해요.")) && setOpen(true)} />
        ) : (
          <SecondaryButton label={t("모집이 끝났어요")} onPress={() => undefined} disabled />
        )
      }
    >
      <View style={styles.pills}>
        <StatusPill label={testerCampaignStatusLabel[c.status]} tone={c.status === "RECRUITING" ? "dark" : "plain"} />
        {c.myApplication ? <StatusPill label={testerAppStatusLabel[c.myApplication.status]} tone="ok" /> : null}
      </View>
      <View style={[styles.card, glass(p)]}>
        <Cover uri={c.product.imageUrl} style={styles.img} rounded={12} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyBold" numberOfLines={2}>
            {c.product.title}
          </Text>
          <Text variant="caption" color={p.muted}>
            {c.product.seller.displayName} · {won(c.product.priceKrw)}
          </Text>
          <TextButton
            label={t("상품 보기")}
            onPress={() => {
              rememberProduct(c.product);
              router.push({ pathname: "/products/[id]", params: { id: String(c.product.id) } });
            }}
          />
        </View>
      </View>
      <Text variant="body">{c.description}</Text>
      <View style={{ gap: 4 }}>
        <Text variant="caption" color={p.muted}>
          · {t("지원 마감 {date}", { date: dayLabel(c.applyBy) })} · {t("지원 {n}명", { n: c.applicants })}
        </Text>
        <Text variant="caption" color={p.muted}>
          · {t("리뷰 기한 {date}", { date: dayLabel(c.reviewBy) })}
        </Text>
        <Text variant="caption" color={p.muted}>
          · {t("선정되면 배송지를 적어요. 배송지는 이 브랜드만 보고, 캠페인이 끝나고 30일 뒤 지워져요.")}
        </Text>
        <Text variant="caption" color={p.muted}>
          · {t("리뷰에는 '체험단' 표시가 붙어요.")}
        </Text>
      </View>
      {c.questions.length ? (
        <Section title={t("지원할 때 답할 질문")}>
          {c.questions.map((q, i) => (
            <Text key={i} variant="body">
              {i + 1}. {q}
            </Text>
          ))}
        </Section>
      ) : null}
      {done ? <ResultCard icon="checkmark-circle-outline" title={t("지원했어요")} summary={t("선정 결과는 알림으로 알려 드려요.")} /> : null}
      <ApplySheet campaignId={c.id} title={c.title} questions={c.questions} visible={open} onClose={() => setOpen(false)} onDone={() => setDone(true)} />
    </Screen>
  );
}

function ApplySheet({ campaignId, title, questions, visible, onClose, onDone }: { campaignId: number; title: string; questions: string[]; visible: boolean; onClose: () => void; onDone: () => void }) {
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const ok = answers.every((a) => a.trim().length >= 2);
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.testers.apply(campaignId, answers.map((a) => a.trim()));
      haptic.success();
      onDone();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose}>
      {confirm ? (
        <ConfirmCard
          title={t("이대로 지원할까요?")}
          points={[t("체험단: {title}", { title }), t("내 이름과 답이 브랜드에 전달돼요."), t("보낸 뒤에는 고칠 수 없어요.")]}
          confirmLabel={t("지원하기")}
          busy={busy}
          onConfirm={send}
          onCancel={() => setConfirm(false)}
        />
      ) : (
        <>
          <Text variant="h2">{t("지원하기")}</Text>
          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            {questions.length ? (
              questions.map((q, i) => (
                <Field key={i} label={q} value={answers[i] ?? ""} onChangeText={(v) => setAnswers((l) => l.map((x, k) => (k === i ? v : x)))} multiline maxLength={500} />
              ))
            ) : (
              <Text variant="body">{t("따로 답할 질문이 없어요. 바로 지원할 수 있어요.")}</Text>
            )}
            {msg ? (
              <Text variant="body" accessibilityRole="alert">
                {msg}
              </Text>
            ) : null}
          </ScrollView>
          <PrimaryButton label={t("다음")} onPress={() => setConfirm(true)} disabled={!ok} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  card: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 12, alignItems: "center" },
  img: { width: 72, height: 72 },
});
