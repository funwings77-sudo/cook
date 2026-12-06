import { View } from "react-native";
import { router } from "expo-router";
import { LiveRow } from "@/features/LiveRow";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";

/** 내 라이브: 참석 신청했거나 결제한 라이브. */
export default function MyLives() {
  const user = useUser();
  const res = useAsync(() => api.lives.mine(), [user?.id], !!user);
  const list = res.data ?? [];
  const upcoming = list.filter((l) => l.status === "SCHEDULED" || l.status === "LIVE");
  const past = list.filter((l) => l.status === "ENDED" || l.status === "CANCELED");
  return (
    <Screen back title={t("내 라이브")} headline={{ soft: t("신청했거나 결제한"), strong: t("내 라이브") }} onRefresh={res.reload} refreshing={false}>
      {!user ? (
        <EmptyState icon="tv-outline" title={t("로그인하면 내 라이브를 볼 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("내 라이브는 로그인하면 볼 수 있어요."))} />} />
      ) : res.loading && !res.data ? (
        <Skeleton height={110} />
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : list.length ? (
        <View style={{ gap: 10 }}>
          {upcoming.map((l) => (
            <LiveRow key={l.id} l={l} />
          ))}
          {past.map((l) => (
            <LiveRow key={l.id} l={l} />
          ))}
        </View>
      ) : (
        <EmptyState icon="tv-outline" title={t("신청한 라이브가 없어요")} body={t("라이브에서 참석 신청을 하면 시작 전에 알려 드려요.")} action={<SecondaryButton label={t("라이브 둘러보기")} onPress={() => router.push("/lives")} />} />
      )}
    </Screen>
  );
}
