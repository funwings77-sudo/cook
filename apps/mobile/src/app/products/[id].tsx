import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { intlLocale, t, won, type Product, type ProductReview } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { uploadImage } from "@/lib/upload";
import { addToCart, useCartCount } from "@/lib/cart";
import { haptic } from "@/lib/haptics";
import { allergenLabel } from "@/lib/labels";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { recalledProduct } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Field } from "@/ui/Field";
import { Screen, Section } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { CouponChips, PhotoField, RatingPicker, Stars, TesterBadge } from "@/ui/V4";
import { IconCircle } from "@/ui/V5";

/** 상품 상세: 쿠폰(광고) · 리뷰(체험단 표시) · 구매자 리뷰 쓰기 · 장바구니. */
export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const pid = Number(id);
  const res = useAsync(() => api.products.get(pid), [pid]);
  const reviews = useAsync(() => api.products.reviews(pid, 0), [pid]);
  const [extra, setExtra] = useState<ProductReview[]>([]);
  const [added, setAdded] = useState(false);
  const [write, setWrite] = useState(false);
  const cartCount = useCartCount();
  // 넘어오기 전 화면에서 본 상품이 있으면 불러오는 동안 먼저 보여 준다
  const x: Product | undefined = res.data ?? (res.error ? undefined : recalledProduct(pid));

  if (!x) {
    return (
      <Screen back title={t("상품")}>
        {res.loading ? <Skeleton height={300} /> : errorKind(res.error) === "notFound" ? <EmptyState icon="bag-outline" title={t("상품을 찾을 수 없어요")} body={t("판매가 끝났을 수 있어요.")} /> : <ErrorState error={res.error} onRetry={res.reload} />}
      </Screen>
    );
  }
  if (x.adultOnly && !adult) {
    return (
      <Screen back title={t("상품")}>
        <EmptyState icon="wine-outline" title={t("성인 확인 뒤에 볼 수 있어요")} action={<SecondaryButton label={t("성인 확인하기")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")} />} />
      </Screen>
    );
  }
  const list = [...extra, ...(reviews.data?.items ?? [])];
  return (
    <Screen
      back
      title={t("상품")}
      headline={{ soft: x.seller.displayName, strong: x.title }}
      subtitle={won(x.priceKrw)}
      right={cartCount ? <IconCircle icon="cart-outline" label={t("장바구니")} badge={cartCount} onPress={() => router.push("/cart")} /> : undefined}
      footer={
        x.stock > 0 ? (
          <PrimaryButton
            label={added ? t("담았어요 · 장바구니 보기") : t("장바구니에 담기")}
            onPress={() => {
              if (added) return router.push("/cart");
              addToCart(x);
              haptic.tap();
              setAdded(true);
            }}
          />
        ) : (
          <SecondaryButton label={t("품절이에요")} onPress={() => undefined} disabled />
        )
      }
    >
      <Cover uri={x.imageUrl} style={styles.cover} rounded={radius.card} />
      <Stars value={x.rating} count={x.reviewCount} />
      <CouponChips productId={x.id} />
      {x.netGrams || x.ingredientsText || x.allergens?.length ? (
        <View style={[styles.card, glass(p)]}>
          {x.netGrams ? <Text variant="body">{t("내용량 {n}g", { n: x.netGrams })}{x.unitPricePer100gKrw ? ` · ${t("100g당 {amount}", { amount: won(x.unitPricePer100gKrw) })}` : ""}</Text> : null}
          {x.ingredientsText ? (
            <Text variant="caption" color={p.muted}>
              {t("원재료: {text}", { text: x.ingredientsText })}
            </Text>
          ) : null}
          {x.allergens?.length ? (
            <Text variant="caption" color={p.muted}>
              {t("알레르기: {list}", { list: x.allergens.map((a) => allergenLabel[a]).join(", ") })}
            </Text>
          ) : null}
          <Text variant="caption" color={p.muted}>
            {t("판매자가 적은 정보예요. 실제 포장의 표시를 꼭 확인해 주세요.")}
          </Text>
        </View>
      ) : null}

      <Section title={t("리뷰")} action={<TextButton label={t("리뷰 쓰기")} onPress={() => requireLogin(t("리뷰를 쓰려면 로그인이 필요해요.")) && setWrite(true)} />}>
        {reviews.loading && !reviews.data ? (
          <Skeleton height={80} />
        ) : reviews.error ? (
          <ErrorState error={reviews.error} onRetry={reviews.reload} compact />
        ) : list.length ? (
          <View style={{ gap: 10 }}>
            {list.map((r) => (
              <ReviewRow key={r.id} r={r} />
            ))}
          </View>
        ) : (
          <EmptyState icon="star-outline" title={t("아직 리뷰가 없어요")} body={t("이 상품을 샀다면 첫 리뷰를 남겨 주세요.")} />
        )}
        <Text variant="caption" color={p.muted}>
          {t("'체험단' 표시는 상품을 무료로 받고 쓴 리뷰예요. 리뷰는 산 사람만 1번 쓸 수 있어요.")}
        </Text>
      </Section>
      {user ? <ReviewSheet visible={write} productId={x.id} onClose={() => setWrite(false)} onDone={(r) => setExtra((l) => [r, ...l])} /> : null}
    </Screen>
  );
}

function ReviewRow({ r }: { r: ProductReview }) {
  const p = usePalette();
  return (
    <View style={[styles.card, glass(p)]}>
      <View style={styles.row}>
        <Text variant="caption" color="#d79a1a">
          {"★".repeat(r.rating)}
          <Text variant="caption" color={p.line}>
            {"★".repeat(5 - r.rating)}
          </Text>
        </Text>
        {r.tester ? <TesterBadge /> : null}
        <Text variant="caption" color={p.muted} style={{ marginLeft: "auto" }}>
          {r.user.displayName} · {new Date(r.createdAt).toLocaleDateString(intlLocale())}
        </Text>
      </View>
      {r.photoUrl ? <Cover uri={r.photoUrl} style={{ width: "100%", aspectRatio: 1.6 }} rounded={radius.small} /> : null}
      <Text variant="body">{r.text}</Text>
    </View>
  );
}

function ReviewSheet({ visible, productId, onClose, onDone }: { visible: boolean; productId: number; onClose: () => void; onDone: (r: ProductReview) => void }) {
  const p = usePalette();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const up = photo ? await uploadImage(photo, "PRODUCT_REVIEW") : null;
      const r = await api.products.review(productId, { rating, text: text.trim(), photoUploadId: up?.id });
      haptic.success();
      onDone(r);
      setText("");
      setPhoto(null);
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t("구매 리뷰 쓰기")}</Text>
      <Text variant="caption" color={p.muted}>
        {t("이 상품을 산 사람만 1번 쓸 수 있어요.")}
      </Text>
      <RatingPicker value={rating} onChange={setRating} />
      <Field label={t("어땠나요?")} value={text} onChangeText={setText} multiline maxLength={1000} placeholder={t("맛, 양, 쓰기 편했는지 적어 주세요")} />
      <PhotoField uri={photo} onChange={setPhoto} label={t("사진 (안 넣어도 돼요, 리뷰와 함께 공개돼요)")} />
      {msg ? (
        <Text variant="body" accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <PrimaryButton label={t("리뷰 올리기")} onPress={send} loading={busy} disabled={text.trim().length < 5} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  cover: { width: "100%", aspectRatio: 1.2 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
});
