import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { t, type TesterApplication } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel } from "@/lib/labels";
import { requireLogin, useUser } from "@/lib/session";
import { uploadImage } from "@/lib/upload";
import { useAsync } from "@/lib/useAsync";
import { testerAppStatusLabel } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { PhotoField, RatingPicker, StatusPill } from "@/ui/V4";

/** 내 체험단: 지원 상태 · 선정되면 배송지 · 받은 뒤 리뷰. */
export default function MyTesters() {
  const p = usePalette();
  const user = useUser();
  const res = useAsync(() => api.testers.mine(), [user?.id], !!user);
  const [list, setList] = useState<TesterApplication[] | null>(null);
  const items = list ?? res.data ?? [];
  const [ship, setShip] = useState<TesterApplication | null>(null);
  const [review, setReview] = useState<TesterApplication | null>(null);
  const replace = (a: TesterApplication) => setList(items.map((x) => (x.id === a.id ? a : x)));
  return (
    <Screen back title={t("내 체험단")} headline={{ soft: t("지원한 체험단을"), strong: t("한눈에 봐요") }} onRefresh={() => (setList(null), res.reload())} refreshing={false}>
      {!user ? (
        <EmptyState icon="gift-outline" title={t("로그인하면 체험단에 지원할 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("체험단은 로그인하면 쓸 수 있어요."))} />} />
      ) : res.loading && !res.data ? (
        <Skeleton height={110} />
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : items.length ? (
        <View style={{ gap: 10 }}>
          {items.map((a) => (
            <View key={a.id} style={[styles.card, glass(p)]}>
              <View style={styles.row}>
                <Cover uri={a.campaign.product.imageUrl} style={styles.img} rounded={12} />
                <View style={{ flex: 1, gap: 3 }}>
                  <StatusPill label={testerAppStatusLabel[a.status]} tone={a.status === "SELECTED" ? "dark" : a.status === "REVIEWED" ? "ok" : "plain"} />
                  <Text variant="bodyBold" numberOfLines={2}>
                    {a.campaign.title}
                  </Text>
                  <Text variant="caption" color={p.muted}>
                    {a.campaign.brand.displayName} · {t("리뷰 기한 {date}", { date: dayLabel(a.campaign.reviewBy, false) })}
                  </Text>
                </View>
              </View>
              {a.status === "SELECTED" ? (
                <>
                  {a.shipping ? (
                    <Text variant="caption" color={p.muted}>
                      {t("배송지: {name} · {address}", { name: a.shipping.name, address: a.shipping.address })}
                    </Text>
                  ) : (
                    <Text variant="body">{t("선정됐어요! 상품을 받을 배송지를 적어 주세요.")}</Text>
                  )}
                  <View style={styles.actions}>
                    <SecondaryButton label={a.shipping ? t("배송지 고치기") : t("배송지 적기")} icon="home-outline" onPress={() => setShip(a)} style={{ flex: 1 }} />
                    <SecondaryButton label={t("리뷰 쓰기")} icon="create-outline" onPress={() => setReview(a)} style={{ flex: 1 }} />
                  </View>
                </>
              ) : null}
              <SecondaryButton label={t("체험단 보기")} onPress={() => router.push({ pathname: "/testers/[id]", params: { id: String(a.campaign.id) } })} />
            </View>
          ))}
        </View>
      ) : (
        <EmptyState icon="gift-outline" title={t("지원한 체험단이 없어요")} action={<SecondaryButton label={t("체험단 둘러보기")} onPress={() => router.push("/testers")} />} />
      )}
      <ShippingSheet a={ship} onClose={() => setShip(null)} onDone={replace} />
      <ReviewSheet a={review} onClose={() => setReview(null)} onDone={() => (setList(null), res.reload())} />
    </Screen>
  );
}

function ShippingSheet({ a, onClose, onDone }: { a: TesterApplication | null; onClose: () => void; onDone: (a: TesterApplication) => void }) {
  const p = usePalette();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [lastId, setLastId] = useState<number | null>(null);
  if (a && a.id !== lastId) {
    setLastId(a.id);
    setName(a.shipping?.name ?? "");
    setPhone(a.shipping?.phone ?? "");
    setAddress(a.shipping?.address ?? "");
    setMsg(null);
  }
  const send = async () => {
    if (!a) return;
    setBusy(true);
    setMsg(null);
    try {
      onDone(await api.testers.shipping(a.id, { name: name.trim(), phone: phone.trim(), address: address.trim() }));
      haptic.success();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={!!a} onClose={onClose}>
      <Text variant="h2">{t("배송지")}</Text>
      <Text variant="body" color={p.muted}>
        {t("브랜드만 보고 캠페인 종료 30일 뒤 지워져요.")}
      </Text>
      <Field label={t("받는 분")} value={name} onChangeText={setName} autoComplete="name" />
      <Field label={t("연락처")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
      <Field label={t("주소")} value={address} onChangeText={setAddress} multiline style={{ minHeight: 80 }} autoComplete="street-address" />
      {msg ? (
        <Text variant="body" accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <PrimaryButton label={t("저장")} onPress={send} loading={busy} disabled={!name.trim() || phone.replace(/\D/g, "").length < 9 || address.trim().length < 5} />
    </Sheet>
  );
}

function ReviewSheet({ a, onClose, onDone }: { a: TesterApplication | null; onClose: () => void; onDone: () => void }) {
  const p = usePalette();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const send = async () => {
    if (!a) return;
    setBusy(true);
    setMsg(null);
    try {
      const up = photo ? await uploadImage(photo, "TESTER_REVIEW") : null;
      await api.testers.review(a.id, { rating, text: text.trim(), photoUploadId: up?.id });
      haptic.success();
      setText("");
      setPhoto(null);
      onDone();
      onClose();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={!!a} onClose={onClose}>
      <Text variant="h2">{t("체험 리뷰")}</Text>
      <Text variant="caption" color={p.muted}>
        {t("상품 화면에 '체험단' 표시와 함께 올라가요. 써 본 그대로 적어 주세요.")}
      </Text>
      <RatingPicker value={rating} onChange={setRating} />
      <Field label={t("써 보니 어땠나요?")} value={text} onChangeText={setText} multiline maxLength={1000} />
      <PhotoField uri={photo} onChange={setPhoto} />
      {msg ? (
        <Text variant="body" accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      <PrimaryButton label={t("리뷰 올리기")} onPress={send} loading={busy} disabled={text.trim().length < 10} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 12, gap: 10 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  img: { width: 64, height: 64 },
  actions: { flexDirection: "row", gap: 8 },
});
