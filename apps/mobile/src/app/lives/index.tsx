import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t } from "@sotdam/shared";
import type { LiveSession } from "@sotdam/shared";
import { LiveRow } from "@/features/LiveRow";
import { api } from "@/lib/api";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { IconCircle } from "@/ui/V5";

type Tab = "UPCOMING" | "ENDED";

/** 라이브 강좌: 다가오는 라이브 · 다시 보기. */
export default function Lives() {
  const user = useUser();
  const [tab, setTab] = useState<Tab>("UPCOMING");
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<LiveSession[]>([]);
  useEffect(() => setPage(0), [tab]);
  const res = useAsync(
    async () => {
      const r = await api.lives.list({ status: tab, page });
      setItems((l) => (page === 0 ? r.items : [...l, ...r.items]));
      return r;
    },
    [tab, page, user?.id],
  );
  return (
    <Screen
      back
      title={t("라이브")}
      headline={{ soft: t("크리에이터와 같은 시간에"), strong: t("함께 만들어요") }}
      onRefresh={() => (page === 0 ? res.reload() : setPage(0))}
      refreshing={false}
      right={user ? <IconCircle icon="tv-outline" label={t("내 라이브")} onPress={() => router.push("/lives/mine")} /> : undefined}
    >
      <View style={styles.wrap}>
        <Chip label={t("다가오는 라이브")} selected={tab === "UPCOMING"} onPress={() => setTab("UPCOMING")} />
        <Chip label={t("다시 보기")} selected={tab === "ENDED"} onPress={() => setTab("ENDED")} />
      </View>
      {res.loading && !items.length ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={110} />
          <Skeleton height={110} />
        </View>
      ) : res.error && !items.length ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : items.length ? (
        <View style={{ gap: 10 }}>
          {items.map((l) => (
            <LiveRow key={l.id} l={l} />
          ))}
          {res.data && items.length < res.data.total ? <SecondaryButton label={t("더 보기")} onPress={() => setPage((n) => n + 1)} /> : null}
        </View>
      ) : (
        <EmptyState
          icon="tv-outline"
          title={tab === "UPCOMING" ? t("예정된 라이브가 없어요") : t("다시 볼 라이브가 없어요")}
          body={tab === "UPCOMING" ? t("새 라이브가 열리면 여기에 보여요.") : t("끝난 라이브에 다시 보기가 연결되면 여기에 보여요.")}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
