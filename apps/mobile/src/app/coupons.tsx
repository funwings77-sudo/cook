import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t, won, type MyCoupon } from "@sotdam/shared";
import { api } from "@/lib/api";
import { dayLabel } from "@/lib/labels";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { rememberProduct } from "@/lib/v4labels";
import { SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { AdLabel, StatusPill } from "@/ui/V4";

/** 내 쿠폰: 받은 판촉 쿠폰. 주문할 때 장바구니에서 고른다. */
export default function Coupons() {
  const p = usePalette();
  const user = useUser();
  const [status, setStatus] = useState<"USABLE" | "ALL">("USABLE");
  const res = useAsync(() => api.promotions.myCoupons(status), [status, user?.id], !!user);
  return (
    <Screen back title={t("쿠폰")} headline={{ soft: t("주문할 때 쓰는"), strong: t("내 쿠폰") }} subtitle={t("받은 쿠폰은 장바구니에서 주문할 때 골라 써요.")} onRefresh={res.reload} refreshing={false}>
      {!user ? (
        <EmptyState icon="ticket-outline" title={t("로그인하면 쿠폰을 받을 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("쿠폰은 로그인하면 볼 수 있어요."))} />} />
      ) : (
        <>
          <View style={styles.wrap}>
            <Chip label={t("쓸 수 있는 쿠폰")} selected={status === "USABLE"} onPress={() => setStatus("USABLE")} />
            <Chip label={t("모두")} selected={status === "ALL"} onPress={() => setStatus("ALL")} />
          </View>
          {res.loading && !res.data ? (
            <Skeleton height={96} />
          ) : res.error ? (
            <ErrorState error={res.error} onRetry={res.reload} />
          ) : res.data?.length ? (
            <View style={{ gap: 10 }}>
              {res.data.map((c) => (
                <CouponRow key={c.id} c={c} />
              ))}
            </View>
          ) : (
            <EmptyState icon="ticket-outline" title={t("받은 쿠폰이 없어요")} body={t("레시피 재료나 상품 화면에서 '받기'를 누르면 여기에 모여요.")} />
          )}
          <Text variant="caption" color={p.muted}>
            {t("쿠폰은 브랜드가 내는 광고예요. 할인 금액은 주문할 때 서버가 마지막으로 계산해요.")}
          </Text>
        </>
      )}
    </Screen>
  );
}

function CouponRow({ c }: { c: MyCoupon }) {
  const p = usePalette();
  const expired = new Date(c.expiresAt).getTime() < Date.now();
  const state = c.usedAt ? t("사용함") : expired ? t("기한 지남") : null;
  return (
    <Pressable
      onPress={() => {
        rememberProduct(c.promotion.product);
        router.push({ pathname: "/products/[id]", params: { id: String(c.promotion.product.id) } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`${c.promotion.title}, ${t("{amount} 할인", { amount: won(c.promotion.discountKrw) })}, ${state ?? t("{date}까지", { date: dayLabel(c.expiresAt, false) })}`}
      style={({ pressed }) => [styles.row, glass(p), { opacity: state ? 0.6 : pressed ? 0.85 : 1 }]}
    >
      <Cover uri={c.promotion.product.imageUrl} style={styles.img} rounded={12} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.wrapSm}>
          <AdLabel />
          {state ? <StatusPill label={state} /> : null}
        </View>
        <Text variant="bodyBold" numberOfLines={2}>
          {c.promotion.title}
        </Text>
        <Text variant="caption" color={p.muted} numberOfLines={1}>
          {c.promotion.brand.displayName} · {c.promotion.product.title}
        </Text>
        <Text variant="caption" color={p.muted}>
          {t("{amount} 할인", { amount: won(c.promotion.discountKrw) })}{c.promotion.minQty > 1 ? ` · ${t("{n}개 이상", { n: c.promotion.minQty })}` : ""} · {t("{date}까지", { date: dayLabel(c.expiresAt, false) })}
          {c.orderNo ? ` · ${t("주문 {no}", { no: c.orderNo })}` : ""}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  wrapSm: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  row: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 12, alignItems: "center" },
  img: { width: 64, height: 64 },
});
