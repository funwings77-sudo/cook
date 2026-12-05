import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { won } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { runCheckout } from "@/lib/checkout";
import { minutesLabel } from "@/lib/recipes";
import { requireLogin, useIsAdult } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { IconButton, PrimaryButton } from "@/ui/Button";
import { ConfirmSheet } from "@/ui/Confirm";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";
import { Headline } from "@/ui/V5";

/** 체험(실물 서비스) 예약은 웹 결제(토스)로 — 인앱결제 대상이 아니다. */
export default function ExperienceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const adult = useIsAdult();
  const res = useAsync(() => api.experiences.get(Number(id)), [id, adult]);
  const [slotId, setSlotId] = useState<number>();
  const [people, setPeople] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const e = res.data;
  const slot = e?.slots.find((s) => s.id === slotId);

  const book = async () => {
    if (!e || !slotId) return;
    setBusy(true);
    setMsg(null);
    try {
      const intent = await runCheckout({ kind: "BOOKING", experienceId: e.id, slotId, people });
      setConfirm(false);
      router.push({ pathname: "/checkout-result", params: { orderNo: intent.orderNo } });
    } catch (err) {
      setMsg(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!e) {
    return (
      <Screen back title="체험">
        {res.loading ? (
          <Skeleton height={240} />
        ) : errorKind(res.error) === "adult" ? (
          <EmptyState icon="wine-outline" title="성인만 예약할 수 있는 체험이에요" body="'나'에서 성인 확인을 하면 볼 수 있어요." />
        ) : (
          <ErrorState error={res.error} onRetry={res.reload} />
        )}
      </Screen>
    );
  }
  if (e.adultOnly && !adult) {
    return (
      <Screen back title="체험">
        <EmptyState icon="wine-outline" title="성인만 예약할 수 있는 체험이에요" body="'나'에서 성인 확인을 하면 볼 수 있어요." />
      </Screen>
    );
  }

  const open = e.slots.filter((s) => s.remaining > 0 && new Date(s.startsAt).getTime() > Date.now());
  return (
    <Screen
      back
      title="체험"
      footer={<PrimaryButton label={slot ? `${won(e.priceKrw * people)} 예약하기` : "날짜를 골라요"} onPress={() => requireLogin("예약하려면 로그인이 필요해요.") && setConfirm(true)} disabled={!slot} />}
    >
      <Cover uri={e.coverUrl} style={{ width: "100%", aspectRatio: 1.5 }} rounded={radius.card} />
      <Headline soft={e.host.displayName} strong={e.title} />
      <Text variant="caption" color={p.muted}>
        {e.region} · {minutesLabel(e.minutes)}
      </Text>
      <Text variant="body">{e.summary}</Text>

      <Text variant="h2">날짜</Text>
      {open.length ? (
        <View style={{ gap: 8 }}>
          {open.slice(0, 8).map((s) => {
            const on = s.id === slotId;
            return (
              <Pressable
                key={s.id}
                onPress={() => {
                  setSlotId(s.id);
                  setPeople((n) => Math.min(n, s.remaining));
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.slot, on ? { backgroundColor: p.primaryBg } : glass(p)]}
              >
                <Text variant="bodyBold" color={on ? p.primaryText : p.text} style={{ flex: 1 }}>
                  {fmt(s.startsAt)}
                </Text>
                <Text variant="caption" color={on ? p.primaryText : p.muted}>
                  {s.remaining}자리 남음
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <EmptyState icon="calendar-outline" title="남은 자리가 없어요" body="다음 일정이 열리면 다시 와 주세요." />
      )}

      {slot ? (
        <View style={styles.people}>
          <Text variant="h2" style={{ flex: 1 }}>
            인원
          </Text>
          <IconButton icon="remove" label="인원 줄이기" onPress={() => setPeople((n) => Math.max(1, n - 1))} />
          <Text variant="h2" accessibilityLabel={`${people}명`}>
            {people}
          </Text>
          <IconButton icon="add" label="인원 늘리기" onPress={() => setPeople((n) => Math.min(slot.remaining, n + 1))} />
        </View>
      ) : null}
      <ConfirmSheet
        visible={confirm && !!slot}
        title="이 일정으로 예약할까요?"
        amount={won(e.priceKrw * people)}
        points={[
          slot ? `${fmt(slot.startsAt)} · ${people}명` : "",
          "결제 창이 열리고, 결제가 끝나면 예약이 확정돼요.",
          "취소·환불은 체험 장소의 규정을 따라요.",
        ]}
        confirmLabel="결제하러 가기"
        onConfirm={book}
        onCancel={() => setConfirm(false)}
        busy={busy}
        note={msg}
      />
    </Screen>
  );
}

const fmt = (iso: string) => new Date(iso).toLocaleString("ko-KR", { month: "long", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" });

const styles = StyleSheet.create({
  slot: { minHeight: size.buttonH, borderRadius: radius.small, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  people: { flexDirection: "row", alignItems: "center", gap: 12 },
});
