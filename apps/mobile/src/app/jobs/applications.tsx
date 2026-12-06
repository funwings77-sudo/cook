import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { applicationStatusLabel, dayLabel } from "@/lib/labels";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** 내 지원 현황. */
export default function MyApplications() {
  const p = usePalette();
  const user = useUser();
  const res = useAsync(() => api.jobs.myApplications(), [user?.id], !!user);
  return (
    <Screen back title={t("내 지원")} headline={{ soft: t("지원한 공고를"), strong: t("한눈에 봐요") }} onRefresh={res.reload} refreshing={false}>
      {res.loading && !res.data ? (
        <Skeleton height={96} />
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : res.data?.length ? (
        <View style={{ gap: 10 }}>
          {res.data.map((a) => (
            <Pressable
              key={a.id}
              onPress={() => router.push({ pathname: "/jobs/[id]", params: { id: String(a.job.id) } })}
              accessibilityRole="button"
              style={[styles.row, glass(p)]}
            >
              <Text variant="caption" color={p.muted}>
                {a.job.studio.name} · {dayLabel(a.createdAt)}
              </Text>
              <Text variant="bodyBold">{a.job.title}</Text>
              <Text variant="body">{applicationStatusLabel[a.status]}</Text>
              {a.certificates.length ? (
                <Text variant="caption" color={p.muted}>
                  {t("수료 확인서 {n}장 함께 보냄", { n: a.certificates.length })}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : (
        <EmptyState icon="briefcase-outline" title={t("아직 지원한 공고가 없어요")} action={<SecondaryButton label={t("공고 보기")} onPress={() => router.replace("/jobs")} />} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 4 } });
