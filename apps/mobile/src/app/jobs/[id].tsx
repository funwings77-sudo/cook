import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { regionLabel, t } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel, employmentLabel, jobRoleLabel } from "@/lib/labels";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { ConfirmCard } from "@/ui/Confirm";
import { Field } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen, Section } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** 공고 상세 + 지원(한마디 · 포트폴리오 링크 · 수료 확인서 고르기 → 확인 → 지원). */
export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const user = useUser();
  const res = useAsync(() => api.jobs.get(Number(id)), [id, user?.id]);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const j = res.data;
  if (!j) return <Screen back title={t("공고")}>{res.loading ? <Skeleton height={240} /> : <ErrorState error={res.error} onRetry={res.reload} />}</Screen>;
  const applied = done || !!j.appliedByMe;
  const closed = j.status !== "OPEN";
  return (
    <Screen
      back
      title={t("공고")}
      headline={{ soft: `${j.studio.name} · ${regionLabel(j.region)}`, strong: j.title }}
      footer={
        applied ? (
          <SecondaryButton label={t("내 지원 보기")} icon="checkmark" onPress={() => router.push("/jobs/applications")} />
        ) : closed ? (
          <SecondaryButton label={t("마감된 공고예요")} onPress={() => undefined} disabled />
        ) : (
          <PrimaryButton label={t("지원하기")} onPress={() => requireLogin(t("지원하려면 로그인이 필요해요.")) && setOpen(true)} />
        )
      }
    >
      <View style={[styles.card, glass(p)]}>
        <Row k={t("하는 일")} v={jobRoleLabel[j.role]} />
        <Row k={t("고용 형태")} v={employmentLabel[j.employment]} />
        <Row k={t("급여")} v={j.salaryText} />
        <Row k={t("지역")} v={regionLabel(j.region)} />
        {j.closesAt ? <Row k={t("마감")} v={dayLabel(j.closesAt)} /> : null}
      </View>
      <Text variant="body">{j.description}</Text>
      {j.requirements.length ? (
        <Section title={t("이런 분을 찾아요")}>
          {j.requirements.map((r) => (
            <Text key={r} variant="body">
              · {r}
            </Text>
          ))}
        </Section>
      ) : null}
      {j.benefits.length ? (
        <Section title={t("함께하면")}>
          {j.benefits.map((r) => (
            <Text key={r} variant="body">
              · {r}
            </Text>
          ))}
        </Section>
      ) : null}
      {applied ? <ResultCard icon="checkmark-circle-outline" title={t("지원했어요")} summary={t("회사가 검토하면 알림으로 알려 드려요.")} /> : null}
      <ApplySheet jobId={j.id} title={j.title} visible={open} onClose={() => setOpen(false)} onDone={() => setDone(true)} />
    </Screen>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  const p = usePalette();
  return (
    <View style={styles.row}>
      <Text variant="caption" color={p.muted} style={{ width: 72 }}>
        {k}
      </Text>
      <Text variant="body" style={{ flex: 1 }}>
        {v}
      </Text>
    </View>
  );
}

function ApplySheet({ jobId, title, visible, onClose, onDone }: { jobId: number; title: string; visible: boolean; onClose: () => void; onDone: () => void }) {
  const p = usePalette();
  const certs = useAsync(() => api.learning.myCertificates(), [visible], visible);
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.jobs.apply(jobId, { message: message.trim(), portfolioUrl: url.trim() || undefined, certificateCodes: codes.length ? codes : undefined });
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
          points={[t("공고: {title}", { title }), codes.length ? t("수료 확인서 {n}장을 함께 보내요", { n: codes.length }) : t("수료 확인서 없이 보내요"), t("보낸 뒤에는 고칠 수 없어요. 내 이름과 이메일이 회사에 전달돼요.")]}
          confirmLabel={t("지원하기")}
          busy={busy}
          onConfirm={send}
          onCancel={() => setConfirm(false)}
        />
      ) : (
        <>
          <Text variant="h2">{t("지원하기")}</Text>
          <ScrollView style={{ maxHeight: 440 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            <Field label={t("한마디")} value={message} onChangeText={setMessage} placeholder={t("경험과 일할 수 있는 시간을 적어 주세요")} multiline maxLength={1000} style={{ minHeight: 120 }} />
            <Field label={t("포트폴리오 링크 (안 써도 돼요)")} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://" />
            <Text variant="bodyBold">{t("수료 확인서 함께 보내기")}</Text>
            {certs.data?.length ? (
              <View style={styles.wrap}>
                {certs.data.map((c) => (
                  <Chip key={c.code} label={c.classTitle} check selected={codes.includes(c.code)} onPress={() => setCodes((l) => (l.includes(c.code) ? l.filter((x) => x !== c.code) : [...l, c.code]))} />
                ))}
              </View>
            ) : (
              <Text variant="caption" color={p.muted}>
                {certs.loading ? t("불러오는 중…") : t("아직 받은 수료 확인서가 없어요.")}
              </Text>
            )}
            {msg ? (
              <Text variant="body" color={p.muted} accessibilityRole="alert">
                {msg}
              </Text>
            ) : null}
          </ScrollView>
          <PrimaryButton label={t("다음")} onPress={() => setConfirm(true)} disabled={message.trim().length < 5} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 8 },
  row: { flexDirection: "row", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
