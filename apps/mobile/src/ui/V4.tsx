import { memo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { won, type MyCoupon, type Promotion, type SponsorLabel } from "@sotdam/shared";
import { api, errorCode, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel } from "@/lib/labels";
import { pickMedia } from "@/lib/media";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { remainText, useNow } from "@/lib/v4labels";
import { IconButton, SecondaryButton } from "./Button";
import { Text } from "./Text";
import { color, radius, size, usePalette } from "./theme";

/** '광고' 표기(표시광고법). 판촉 쿠폰·협찬 레시피에서 빼지 않는다. */
export function AdLabel() {
  const p = usePalette();
  return (
    <View style={[styles.tag, { borderColor: p.line, backgroundColor: p.bg }]} accessibilityLabel="광고">
      <Text variant="caption" style={styles.bold}>
        광고
      </Text>
    </View>
  );
}

/** 협찬 레시피 표시: "광고 · {브랜드} 협찬" */
export const SponsorBadge = memo(function SponsorBadge({ sponsor, overlay }: { sponsor?: SponsorLabel | null; overlay?: boolean }) {
  const p = usePalette();
  if (!sponsor) return null;
  return (
    <View style={[styles.tag, overlay ? { backgroundColor: "rgba(255,255,255,0.92)", borderColor: "transparent" } : { borderColor: p.line }]}>
      <Text variant="caption" color={overlay ? color.ink : p.text} style={styles.bold} numberOfLines={1}>
        {sponsor.label ?? "광고"} · {sponsor.brand} 협찬
      </Text>
    </View>
  );
});

/** 체험단 표시(무상 제공 고지) */
export function TesterBadge() {
  const p = usePalette();
  return (
    <View style={[styles.tag, { backgroundColor: p.tileButter, borderColor: p.tileButter }]}>
      <Text variant="caption" color={p.tileText} style={styles.bold}>
        체험단
      </Text>
    </View>
  );
}

/** 작은 상태 알약 */
export function StatusPill({ label, tone = "plain" }: { label: string; tone?: "plain" | "ok" | "dark" }) {
  const p = usePalette();
  const bg = tone === "ok" ? p.olive : tone === "dark" ? p.primaryBg : p.surface;
  const fg = tone === "ok" ? p.onOlive : tone === "dark" ? p.primaryText : p.text;
  return (
    <View style={[styles.tag, { backgroundColor: bg, borderColor: bg }]}>
      <Text variant="caption" color={fg} style={styles.bold} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** 별점(읽기 전용) */
export function Stars({ value, count }: { value?: number; count?: number }) {
  const p = usePalette();
  if (!value && !count) return null;
  const v = (value ?? 0).toFixed(1);
  return (
    <View style={styles.row} accessibilityLabel={`별점 ${v}점${count !== undefined ? `, 리뷰 ${count}개` : ""}`}>
      <Text variant="caption" color={color.saffron}>
        ★
      </Text>
      <Text variant="caption" style={styles.bold}>
        {v}
      </Text>
      {count !== undefined ? (
        <Text variant="caption" color={p.muted}>
          ({count})
        </Text>
      ) : null}
    </View>
  );
}

/** 별 1~5 고르기(48px 버튼) */
export function RatingPicker({ value, onChange, label = "별점" }: { value: number; onChange: (n: number) => void; label?: string }) {
  const p = usePalette();
  return (
    <View style={{ gap: 4 }}>
      <Text variant="caption" color={p.muted}>
        {label}
      </Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === n }}
            accessibilityLabel={`${n}점`}
            style={styles.star}
          >
            <Ionicons name={n <= value ? "star" : "star-outline"} size={28} color={n <= value ? color.saffron : p.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** 0~max 점수 고르기: − 숫자 + (모두 48px) */
export function ScoreStepper({ label, value, onChange, max = 5 }: { label: string; value: number; onChange: (n: number) => void; max?: number }) {
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max, now: value, text: `${value}점` }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => onChange(e.nativeEvent.actionName === "increment" ? Math.min(max, value + 1) : Math.max(0, value - 1))}
    >
      <Text variant="bodyBold" style={{ flex: 1 }}>
        {label}
      </Text>
      <IconButton icon="remove" label={`${label} 줄이기`} onPress={() => onChange(Math.max(0, value - 1))} />
      <Text variant="bodyBold" style={{ width: 52, textAlign: "center" }}>
        {value} / {max}
      </Text>
      <IconButton icon="add" label={`${label} 늘리기`} onPress={() => onChange(Math.min(max, value + 1))} />
    </View>
  );
}

/** 남은 시간(1초마다) */
export function Countdown({ to, color: c }: { to: string; color?: string }) {
  const now = useNow(1000);
  const p = usePalette();
  return (
    <Text variant="caption" color={c ?? p.muted}>
      {remainText(new Date(to).getTime() - now)}
    </Text>
  );
}

/** 목록 한 줄(48px 이상, 화살표) */
export function NavRow({ icon, label, sub, right, onPress }: { icon?: keyof typeof Ionicons.glyphMap; label: string; sub?: string; right?: ReactNode; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={sub ? `${label}, ${sub}` : label}
      style={({ pressed }) => [styles.navRow, { borderColor: p.line, opacity: pressed ? 0.8 : 1 }]}
    >
      {icon ? <Ionicons name={icon} size={22} color={p.text} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyBold">{label}</Text>
        {sub ? (
          <Text variant="caption" color={p.muted} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
      <Ionicons name="chevron-forward" size={20} color={p.muted} />
    </Pressable>
  );
}

/** 사진 한 장 고르기(찍기 · 사진첩 · 빼기) */
export function PhotoField({ uri, onChange, label = "사진 (안 넣어도 돼요)" }: { uri: string | null; onChange: (u: string | null) => void; label?: string }) {
  const p = usePalette();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="caption" color={p.muted}>
        {label}
      </Text>
      {uri ? (
        <View>
          <Image source={{ uri }} style={[styles.preview, { backgroundColor: p.surface }]} contentFit="cover" accessibilityLabel="고른 사진" />
          <View style={{ position: "absolute", top: 6, right: 6 }}>
            <IconButton icon="close" label="사진 빼기" onPress={() => onChange(null)} bg="rgba(0,0,0,0.5)" fg="#fff" />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <SecondaryButton label="사진 찍기" icon="camera-outline" style={{ flex: 1 }} onPress={async () => { const m = await pickMedia({ camera: true }); if (m) onChange(m.uri); }} />
          <SecondaryButton label="사진첩" icon="images-outline" style={{ flex: 1 }} onPress={async () => { const m = await pickMedia(); if (m) onChange(m.uri); }} />
        </View>
      )}
    </View>
  );
}

/**
 * 판촉 쿠폰 칩: 레시피 재료(recipeId)나 상품(productId)에 걸린 쿠폰을 보여 주고 '받기'.
 * 항상 '광고' 표기. 쿠폰이 없거나 못 불러오면 조용히 숨긴다(본문을 가리지 않게).
 */
export function CouponChips({ recipeId, productId, title = "받을 수 있는 쿠폰" }: { recipeId?: number; productId?: number; title?: string }) {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const q = useAsync(() => api.promotions.list({ recipeId, productId }), [recipeId, productId, user?.id]);
  const [claimed, setClaimed] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const list = (q.data ?? []).filter((x) => x.status === "ACTIVE" && (!x.product.adultOnly || adult));
  if (q.loading || q.error || !list.length) return null;

  const claim = async (x: Promotion) => {
    if (!requireLogin("쿠폰을 받으려면 로그인이 필요해요.")) return;
    setBusy(x.id);
    setMsg(null);
    setOk(false);
    try {
      await api.promotions.claim(x.id);
      haptic.success();
      setClaimed((c) => ({ ...c, [x.id]: true }));
      setOk(true);
      setMsg("쿠폰을 받았어요. 주문할 때 고를 수 있어요.");
    } catch (e) {
      setMsg(errorCode(e) === "SOLD_OUT" ? "쿠폰이 다 나갔어요." : errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.card, { borderColor: p.line }]} accessibilityLabel={title}>
      <View style={styles.row}>
        <Text variant="bodyBold">{title}</Text>
        <AdLabel />
      </View>
      {list.map((x) => {
        const got = x.claimedByMe || claimed[x.id];
        const out = x.remaining <= 0;
        return (
          <View key={x.id} style={styles.couponRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyBold" numberOfLines={2}>
                {x.title}
              </Text>
              <Text variant="caption" color={p.muted}>
                {x.brand.displayName} · {won(x.discountKrw)} 할인{x.minQty > 1 ? ` · ${x.minQty}개 이상` : ""} · {dayLabel(x.endsAt, false)}까지
                {x.remaining <= 20 && !out ? ` · ${x.remaining}장 남음` : ""}
              </Text>
            </View>
            <Pressable
              onPress={() => claim(x)}
              disabled={got || out || busy === x.id}
              accessibilityRole="button"
              accessibilityLabel={got ? "받았어요" : out ? "다 나갔어요" : `${x.title} 쿠폰 받기`}
              style={[styles.claim, got || out ? { backgroundColor: p.surface } : { backgroundColor: p.primaryBg }]}
            >
              <Text variant="caption" color={got || out ? p.muted : p.primaryText} style={styles.bold}>
                {got ? "받았어요" : out ? "다 나갔어요" : busy === x.id ? "받는 중…" : "받기"}
              </Text>
            </Pressable>
          </View>
        );
      })}
      {msg ? (
        <View style={styles.row} accessibilityLiveRegion="polite">
          <Text variant="body" style={{ flex: 1 }}>
            {msg}
          </Text>
          {ok ? <SecondaryButton label="내 쿠폰" onPress={() => router.push("/coupons")} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** 쿠폰이 이 장바구니에 쓸 수 있는지(상품·최소 수량·기한·미사용) */
export function couponApplies(c: MyCoupon, lines: { productId: number; qty: number }[], now = Date.now()): boolean {
  if (c.usedAt) return false;
  if (new Date(c.expiresAt).getTime() < now) return false;
  const line = lines.find((l) => l.productId === c.promotion.product.id);
  return !!line && line.qty >= Math.max(1, c.promotion.minQty);
}

/** 주문할 때 쓸 쿠폰 고르기. 상품 하나에 쿠폰 하나. 할인 합계는 화면 표시용(최종 금액은 서버가 계산). */
export function useCouponPicker(lines: { productId: number; qty: number }[], enabled: boolean) {
  const p = usePalette();
  const q = useAsync(() => api.promotions.myCoupons("USABLE"), [enabled], enabled);
  const [picked, setPicked] = useState<number[]>([]);
  const usable = (q.data ?? []).filter((c) => couponApplies(c, lines));
  const valid = picked.filter((id) => usable.some((c) => c.id === id));
  const discount = usable.filter((c) => valid.includes(c.id)).reduce((n, c) => n + c.promotion.discountKrw, 0);
  const toggle = (c: MyCoupon) =>
    setPicked((cur) => {
      if (cur.includes(c.id)) return cur.filter((x) => x !== c.id);
      const same = usable.filter((u) => u.promotion.product.id === c.promotion.product.id).map((u) => u.id);
      return [...cur.filter((x) => !same.includes(x)), c.id];
    });
  const node =
    !enabled || q.loading || q.error || !usable.length ? null : (
      <View style={[styles.card, { borderColor: p.line }]}>
        <View style={styles.row}>
          <Text variant="bodyBold">쓸 수 있는 쿠폰</Text>
          <AdLabel />
        </View>
        {usable.map((c) => {
          const on = valid.includes(c.id);
          return (
            <Pressable
              key={c.id}
              onPress={() => toggle(c)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${c.promotion.title}, ${won(c.promotion.discountKrw)} 할인`}
              style={styles.couponRow}
            >
              <Ionicons name={on ? "checkbox" : "square-outline"} size={24} color={on ? p.olive : p.muted} />
              <View style={{ flex: 1 }}>
                <Text variant="body" numberOfLines={1}>
                  {c.promotion.title}
                </Text>
                <Text variant="caption" color={p.muted} numberOfLines={1}>
                  {c.promotion.product.title} · {dayLabel(c.expiresAt, false)}까지
                </Text>
              </View>
              <Text variant="bodyBold">−{won(c.promotion.discountKrw)}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  return { couponIds: valid, discount, node, reset: () => setPicked([]) };
}

export const v4styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  kv: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
});

const styles = StyleSheet.create({
  tag: { borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: 8, paddingVertical: 1, alignSelf: "flex-start" },
  bold: { fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  star: { width: size.touchMin, height: size.touchMin, alignItems: "center", justifyContent: "center" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: size.touchMin },
  navRow: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 14, minHeight: size.buttonH },
  preview: { width: "100%", height: 180, borderRadius: radius.small },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 10 },
  couponRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin },
  claim: { minHeight: size.touchMin, minWidth: 72, borderRadius: radius.chip, paddingHorizontal: 14, alignItems: "center", justifyContent: "center" },
});
