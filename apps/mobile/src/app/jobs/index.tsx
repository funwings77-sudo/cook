import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { regionLabel, t } from "@sotdam/shared";
import type { Employment, Job, JobRole } from "@sotdam/shared";
import { api } from "@/lib/api";
import { EMPLOYMENTS, employmentLabel, JOB_ROLES, jobRoleLabel } from "@/lib/labels";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";
import { IconCircle } from "@/ui/V5";

/** 채용: 주방·제과·양조 일자리. 지원은 수료 확인서를 함께 낼 수 있다. */
export default function Jobs() {
  const p = usePalette();
  const user = useUser();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<JobRole>();
  const [emp, setEmp] = useState<Employment>();
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<Job[]>([]);
  useEffect(() => {
    const tm = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(tm);
  }, [text]);
  useEffect(() => setPage(0), [q, role, emp]);
  const res = useAsync(
    async () => {
      const r = await api.jobs.list({ q: q || undefined, role, employment: emp, page });
      setItems((l) => (page === 0 ? r.items : [...l, ...r.items]));
      return r;
    },
    [q, role, emp, page],
  );
  return (
    <Screen back title={t("채용")} headline={{ soft: t("부엌에서"), strong: t("일할 곳을 찾아요") }} right={user ? <IconCircle icon="document-text-outline" label={t("내 지원")} onPress={() => router.push("/jobs/applications")} /> : undefined}>
      <Field placeholder={t("찾기 (예: 제빵, 성수)")} value={text} onChangeText={setText} returnKeyType="search" accessibilityLabel={t("공고 찾기")} />
      <View style={styles.wrap}>
        {JOB_ROLES.map((r) => (
          <Chip key={r} label={jobRoleLabel[r]} selected={role === r} onPress={() => setRole(role === r ? undefined : r)} />
        ))}
      </View>
      <View style={styles.wrap}>
        {EMPLOYMENTS.map((e) => (
          <Chip key={e} label={employmentLabel[e]} selected={emp === e} onPress={() => setEmp(emp === e ? undefined : e)} />
        ))}
      </View>
      {res.loading && !items.length ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={96} />
          <Skeleton height={96} />
        </View>
      ) : res.error && !items.length ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : items.length ? (
        <View style={{ gap: 10 }}>
          {items.map((j) => (
            <JobRow key={j.id} j={j} />
          ))}
          {res.data && items.length < res.data.total ? <SecondaryButton label={t("더 보기")} onPress={() => setPage((n) => n + 1)} /> : null}
        </View>
      ) : (
        <EmptyState icon="briefcase-outline" title={t("맞는 공고가 없어요")} body={t("조건을 줄여 볼까요?")} />
      )}
      <Text variant="caption" color={p.muted}>
        {t("공고 내용은 회사가 쓴 거예요. 지원하기 전에 조건을 꼭 확인해 주세요.")}
      </Text>
    </Screen>
  );
}

function JobRow({ j }: { j: Job }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/jobs/[id]", params: { id: String(j.id) } })}
      accessibilityRole="button"
      accessibilityLabel={`${j.studio.name}, ${j.title}, ${regionLabel(j.region)}${j.appliedByMe ? `, ${t("지원함")}` : ""}`}
      style={({ pressed }) => [styles.row, glass(p), { opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="caption" color={p.muted}>
          {j.studio.name}
          {j.featured ? ` · ${t("추천 공고")}` : ""}
        </Text>
        <Text variant="bodyBold" numberOfLines={2}>
          {j.title}
        </Text>
        <Text variant="caption" color={p.muted}>
          {jobRoleLabel[j.role]} · {employmentLabel[j.employment]} · {regionLabel(j.region)} · {j.salaryText}
        </Text>
        {j.appliedByMe ? <Text variant="caption">{t("지원했어요")}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={p.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: radius.card, padding: 14, minHeight: size.buttonH },
});
