import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { intlLocale, notificationBody, notificationTitle, t } from "@sotdam/shared";
import type { AppNotification } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { refreshUnread, setUnread } from "@/lib/inbox";
import { openNotification } from "@/lib/links";
import { isV4Notification, v4NotificationLabel } from "@/lib/v4labels";
import { useUser } from "@/lib/session";
import { Headline, IconCircle, TopBar } from "@/ui/V5";
import { useScrollTop } from "@/ui/ScrollTop";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, skyBg, space, usePalette } from "@/ui/theme";
import { router } from "expo-router";

const ICON: Partial<Record<AppNotification["type"], keyof typeof Ionicons.glyphMap>> = {
  ORDER_PAID: "bag-check-outline",
  BOOKING_CONFIRMED: "ticket-outline",
  PAYMENT_CANCELED: "close-circle-outline",
  SUBSCRIPTION_RENEWED: "sparkles-outline",
  SUBSCRIPTION_RENEWAL_FAILED: "alert-circle-outline",
  RECIPE_APPROVED: "checkmark-circle-outline",
  RECIPE_REJECTED: "create-outline",
  // v4
  LIVE_STARTING: "tv-outline",
  LIVE_CANCELED: "close-circle-outline",
  LIVE_REPLAY: "play-circle-outline",
  COUPON_EXPIRING: "ticket-outline",
  SPONSOR_APPLICATION: "people-outline",
  SPONSOR_STATUS: "people-outline",
  TESTER_APPLICATION: "mail-outline",
  TESTER_SELECTED: "gift-outline",
  PRODUCT_REVIEWED: "star-outline",
  MAGAZINE_ISSUE: "newspaper-outline",
  INVENTORY_LOW: "cube-outline",
  INVENTORY_EXPIRING: "hourglass-outline",
  BREW_RECIPE_CLONED: "library-outline",
};

/** 알림함: 누르면 읽음 처리 + 링크 화면으로. */
export default function Inbox() {
  const p = usePalette();
  const top = useScrollTop();
  const insets = useSafeAreaInsets();
  const user = useUser();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(
    async (pg: number) => {
      if (!user) return setLoading(false);
      setLoading(true);
      setError(undefined);
      try {
        const res = await api.notifications.list(pg);
        setItems((l) => (pg === 0 ? res.items : [...l, ...res.items]));
        setPage(pg);
        setTotal(res.total);
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [user],
  );

  useFocusEffect(
    useCallback(() => {
      load(0);
      refreshUnread(!!user);
    }, [load, user]),
  );

  const open = (n: AppNotification) => {
    if (!n.read) {
      setItems((l) => l.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      api.notifications.read([n.id]).then(() => refreshUnread(true)).catch(() => undefined);
    }
    if (!openNotification(n.type, n.link)) setNote(n.link || isV4Notification(n.type) ? t("이 알림은 웹이나 콘솔에서 열 수 있어요.") : null);
  };
  const readAll = () => {
    setItems((l) => l.map((x) => ({ ...x, read: true })));
    setUnread(0);
    api.notifications.read().catch((e) => setNote(errorMessage(e)));
  };

  const renderItem = useCallback(
    ({ item }: { item: AppNotification }) => (
      <Pressable onPress={() => open(item)} accessibilityRole="button" accessibilityLabel={`${item.read ? "" : `${t("안 읽음")}, `}${notificationTitle(item)}, ${notificationBody(item)}`} style={[styles.row, glass(p), !item.read && { backgroundColor: p.glassStrong }]}>
        <Ionicons name={ICON[item.type] ?? "notifications-outline"} size={22} color={p.text} />
        <View style={{ flex: 1, gap: 2 }}>
          {isV4Notification(item.type) ? (
            <Text variant="caption" color={p.muted}>
              {v4NotificationLabel[item.type]}
            </Text>
          ) : null}
          <Text variant={item.read ? "body" : "bodyBold"}>{notificationTitle(item)}</Text>
          <Text variant="caption" color={p.muted} numberOfLines={2}>
            {notificationBody(item)}
          </Text>
          <Text variant="caption" color={p.muted}>
            {new Date(item.createdAt).toLocaleString(intlLocale(), { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </Text>
        </View>
        {!item.read ? <View style={[styles.unread, { backgroundColor: p.sage }]} /> : null}
      </Pressable>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p],
  );

  return (
    <View style={[{ flex: 1, paddingTop: insets.top + 4 }, skyBg(p)]}>
      <OfflineBanner />
      <FlashList
        ref={top.ref}
        {...top.scrollProps}
        data={items}
        renderItem={renderItem}
        keyExtractor={(n) => String(n.id)}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        onEndReached={() => !loading && items.length < total && load(page + 1)}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View style={{ gap: 8, paddingBottom: 16 }}>
            <TopBar
              back
              title={t("알림")}
              right={items.some((n) => !n.read) ? <IconCircle icon="checkmark-done-outline" label={t("모두 읽음")} onPress={readAll} /> : undefined}
            />
            <Headline soft={t("놓친 소식을")} strong={t("모아 뒀어요")} />
            {note ? (
              <Text variant="body" color={p.muted}>
                {note}
              </Text>
            ) : null}
            {!user ? <EmptyState icon="notifications-outline" title={t("로그인하면 알림을 받아요")} /> : null}
            {user && loading && !items.length ? <Skeleton height={72} /> : null}
            {error ? <ErrorState error={error} onRetry={() => load(0)} /> : null}
            {user && !loading && !error && !items.length ? <EmptyState icon="notifications-outline" title={t("새 알림이 없어요")} body={t("주문·예약·구독 소식을 여기서 알려 드려요.")} /> : null}
          </View>
        }
      />
      {top.button(insets.bottom + 20)}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  row: { flexDirection: "row", gap: 12, borderRadius: radius.card, padding: 14, alignItems: "flex-start", minHeight: 56 },
  unread: { width: 10, height: 10, borderRadius: 5, marginTop: 8 },
});
