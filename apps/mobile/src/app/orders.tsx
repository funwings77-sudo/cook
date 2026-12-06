import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { intlLocale, t, won } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { Chip } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

const dt = (s: string) => new Date(s).toLocaleString(intlLocale(), { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

/** 주문·예약 내역. */
export default function Orders() {
  const p = usePalette();
  const user = useUser();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<"orders" | "bookings">(params.tab === "bookings" ? "bookings" : "orders");
  const orders = useAsync(() => api.commerce.myOrders(), [user?.id], !!user && tab === "orders");
  const bookings = useAsync(() => api.commerce.myBookings(), [user?.id], !!user && tab === "bookings");
  const cur = tab === "orders" ? orders : bookings;

  return (
    <Screen back title={t("주문 내역")} headline={{ soft: t("주문과 예약을"), strong: t("한곳에서 봐요") }} onRefresh={cur.reload} refreshing={false}>
      <View style={styles.tabs}>
        <View style={{ flex: 1 }}>
          <Chip label={t("주문")} selected={tab === "orders"} onPress={() => setTab("orders")} />
        </View>
        <View style={{ flex: 1 }}>
          <Chip label={t("체험 예약")} selected={tab === "bookings"} onPress={() => setTab("bookings")} />
        </View>
      </View>
      {!user ? (
        <EmptyState icon="person-outline" title={t("로그인하면 볼 수 있어요")} />
      ) : cur.loading ? (
        <>
          <Skeleton height={80} />
          <Skeleton height={80} />
        </>
      ) : cur.error ? (
        <ErrorState error={cur.error} onRetry={cur.reload} />
      ) : tab === "orders" ? (
        orders.data?.length ? (
          orders.data.map((o) => (
            <Pressable
              key={o.id}
              disabled={!o.paymentOrderNo}
              onPress={() => o.paymentOrderNo && router.push({ pathname: "/checkout-result", params: { orderNo: o.paymentOrderNo } })}
              style={[styles.row, glass(p)]}
              accessibilityRole="button"
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyBold" numberOfLines={2}>
                  {o.items}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {o.seller} · {dt(o.createdAt)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text variant="bodyBold">{won(o.amountKrw)}</Text>
                <Text variant="caption" color={p.muted}>
                  {o.status === "PAID" ? t("결제 완료") : t("취소됨")}
                </Text>
              </View>
            </Pressable>
          ))
        ) : (
          <EmptyState icon="bag-outline" title={t("주문한 상품이 없어요")} />
        )
      ) : bookings.data?.length ? (
        bookings.data.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => router.push({ pathname: "/experiences/[id]", params: { id: String(b.experienceId) } })}
            style={[styles.row, glass(p)]}
            accessibilityRole="button"
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyBold" numberOfLines={2}>
                {b.experience}
              </Text>
              <Text variant="caption" color={p.muted}>
                {dt(b.startsAt)} · {t("{n}명", { n: b.people })}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text variant="bodyBold">{won(b.amountKrw)}</Text>
              <Text variant="caption" color={p.muted}>
                {b.status === "CONFIRMED" ? t("예약 확정") : t("취소됨")}
              </Text>
            </View>
          </Pressable>
        ))
      ) : (
        <EmptyState icon="ticket-outline" title={t("예약한 체험이 없어요")} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 8 },
  row: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 14, alignItems: "center" },
});
