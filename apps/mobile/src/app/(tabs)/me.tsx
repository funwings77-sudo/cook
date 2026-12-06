import { useCallback, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Switch, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { refreshUnread, useUnread } from "@/lib/inbox";
import { useCartCount } from "@/lib/cart";
import { ConfirmSheet } from "@/ui/Confirm";
import { Ionicons } from "@expo/vector-icons";
import type { Subscription } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dayLabel } from "@/lib/labels";
import { STORE_SUBSCRIPTIONS_URL } from "@/lib/config";
import { AVOID_ITEMS } from "@/lib/ingredients";
import { prefsStore, setPrefs, usePrefs, type TextScale } from "@/lib/prefs";
import { managementUrl } from "@/lib/purchases";
import { logout, requireLogin, setUser, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Screen, Section } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

const PLAN_NAME = { FREE: "무료", PLUS: "플러스", FAMILY: "패밀리", MASTER: "마스터" } as const;
const STATUS: Record<Subscription["status"], string> = {
  NONE: "구독 안 함",
  TRIAL: "무료 체험 중",
  ACTIVE: "이용 중",
  PAUSED: "잠시 멈춤",
  GRACE: "결제 확인 중",
  CANCELED: "해지 예약됨",
  EXPIRED: "끝남",
};
const SCALES: { v: TextScale; label: string }[] = [
  { v: 1, label: "보통" },
  { v: 1.15, label: "크게" },
  { v: 1.3, label: "아주 크게" },
];

export default function Me() {
  const p = usePalette();
  const user = useUser();
  const avoid = usePrefs((s) => s.avoidIngredients);
  const unit = usePrefs((s) => s.unit);
  const scale = usePrefs((s) => s.textScale);
  const guardian = usePrefs((s) => s.guardian);
  const unread = useUnread();
  const cartCount = useCartCount();
  const [confirmLogout, setConfirmLogout] = useState(false);
  useFocusEffect(
    useCallback(() => {
      refreshUnread(!!user);
    }, [user]),
  );
  const sub = useAsync(() => api.billing.subscription(), [user?.id, user?.plan], !!user);
  // 회사 팀 이용권 초대(없으면 null)
  const team = useAsync(() => api.team.mine().catch(() => null), [user?.id], !!user);
  const [teamBusy, setTeamBusy] = useState(false);
  const [teamMsg, setTeamMsg] = useState<string | null>(null);
  const acceptTeam = async () => {
    setTeamBusy(true);
    setTeamMsg(null);
    try {
      await api.team.accept();
      haptic.success();
      team.reload();
    } catch (e) {
      setTeamMsg(errorMessage(e));
    } finally {
      setTeamBusy(false);
    }
  };
  const need = (msg: string, go: () => void) => () => (user ? go() : requireLogin(msg));

  // 설정은 기기에 바로 반영하고, 로그인했으면 잠시 뒤 서버에도 저장
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pushPrefs = () => {
    if (!user) return;
    clearTimeout(t.current);
    t.current = setTimeout(() => {
      const { avoidIngredients, unit: u } = prefsStore.get();
      api.auth.preferences({ avoidIngredients, unit: u }).then(setUser).catch(() => undefined);
    }, 700);
  };
  const toggleAvoid = (n: string) => {
    setPrefs({ avoidIngredients: avoid.includes(n) ? avoid.filter((x) => x !== n) : [...avoid, n] });
    pushPrefs();
  };

  const manage = async () => {
    const url = (await managementUrl()) ?? STORE_SUBSCRIPTIONS_URL;
    Linking.openURL(url).catch(() => undefined);
  };

  const s = sub.data;
  const webChannel = s?.channel === "WEB_PG";

  return (
    <Screen tabs topTitle="나" headline={{ soft: user ? `${user.displayName}님의` : "나의", strong: "솥담 공간" }}>
      <View style={[styles.card, glass(p)]}>
        {user ? (
          <>
            <Text variant="h2">{user.displayName}님</Text>
            <Text variant="caption" color={p.muted}>
              {user.email}
            </Text>
          </>
        ) : (
          <>
            <Text variant="bodyBold">로그인하지 않아도 쓸 수 있어요</Text>
            <Text variant="body" color={p.muted}>
              저장하고 기록하려면 로그인해요.
            </Text>
            <SecondaryButton label="로그인 · 가입" icon="log-in-outline" onPress={() => requireLogin("로그인하면 저장한 레시피가 계정에 남아요.")} />
          </>
        )}
      </View>

      {team.data ? (
        <View style={[styles.card, glass(p)]} accessibilityLiveRegion="polite">
          <Text variant="bodyBold">{team.data.status === "ACTIVE" ? `${team.data.studio} 팀 이용권` : `${team.data.studio}에서 팀 이용권에 초대했어요`}</Text>
          <Text variant="caption" color={p.muted}>
            {team.data.status === "ACTIVE"
              ? `클래스를 모두 볼 수 있어요 · ${dayLabel(team.data.expiresAt)}까지`
              : `받으면 ${dayLabel(team.data.expiresAt)}까지 클래스를 모두 볼 수 있어요. 회사에서 내 진도와 수료 여부를 볼 수 있어요.`}
          </Text>
          {team.data.status === "ACTIVE" ? (
            <SecondaryButton label="클래스 보기" icon="play-circle-outline" onPress={() => router.push("/classes")} />
          ) : (
            <PrimaryButton label="초대 받기" onPress={acceptTeam} loading={teamBusy} />
          )}
          {teamMsg ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {teamMsg}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.list, glass(p)]}>
        <Row icon="restaurant-outline" label="내 주방 · 저장한 레시피 · 장보기" onPress={() => router.navigate("/kitchen")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="sparkles-outline" label="솥담 AI에게 물어보기" onPress={() => router.push("/ai")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="file-tray-stacked-outline" label="레시피 박스" onPress={need("레시피 박스는 로그인하면 쓸 수 있어요.", () => router.push("/collections"))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="create-outline" label="내 레시피" onPress={need("내 레시피는 로그인하면 쓸 수 있어요.", () => router.push("/my-recipes"))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="people-outline" label="팔로우" onPress={() => router.push("/following")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="chatbubbles-outline" label="커뮤니티" onPress={() => router.push("/community")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="briefcase-outline" label="채용" onPress={() => router.push("/jobs")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="ribbon-outline" label="수료 확인서" onPress={need("수료 확인서는 로그인하면 볼 수 있어요.", () => router.push("/certificates"))} />
      </View>

      <View style={[styles.list, glass(p)]}>
        <Row icon="tv-outline" label="라이브" onPress={() => router.push("/lives")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="newspaper-outline" label="매거진" onPress={() => router.push("/magazine")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="gift-outline" label="체험단" onPress={() => router.push("/testers")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="ticket-outline" label="내 쿠폰" onPress={need("쿠폰은 로그인하면 볼 수 있어요.", () => router.push("/coupons"))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="wine-outline" label="시음 기록" onPress={need("시음 기록은 로그인하면 쓸 수 있어요.", () => router.push("/tastings"))} />
      </View>

      <View style={[styles.list, glass(p)]}>
        <Row icon="notifications-outline" label="알림" badge={unread} onPress={() => (user ? router.push("/inbox") : requireLogin("알림은 로그인하면 볼 수 있어요."))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="receipt-outline" label="주문 · 예약 내역" onPress={() => (user ? router.push("/orders") : requireLogin("내역은 로그인하면 볼 수 있어요."))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="bag-outline" label="장바구니" badge={cartCount} onPress={() => router.push("/cart")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="images-outline" label="사진·레시피 출처" onPress={() => router.push("/credits")} />
      </View>

      <Section title="구독">
        <View style={[styles.card, glass(p)]}>
          <View style={styles.rowBetween}>
            <Text variant="bodyBold">{PLAN_NAME[user?.plan ?? "FREE"]}</Text>
            {s ? (
              <Text variant="caption" color={p.muted}>
                {STATUS[s.status]}
              </Text>
            ) : null}
          </View>
          {s?.currentPeriodEnd ? (
            <Text variant="caption" color={p.muted}>
              {s.willRenew ? "다음 결제일" : "이용 끝나는 날"} {new Date(s.currentPeriodEnd).toLocaleDateString("ko-KR")}
            </Text>
          ) : null}
          {!user || user.plan === "FREE" ? (
            <SecondaryButton label="구독 알아보기" icon="sparkles-outline" onPress={() => router.push("/paywall")} />
          ) : webChannel ? (
            <Text variant="body" color={p.muted}>
              웹에서 가입한 구독이에요. 바꾸거나 해지하는 것도 웹에서 할 수 있어요.
            </Text>
          ) : (
            <SecondaryButton label="스토어에서 구독 관리" icon="open-outline" onPress={manage} />
          )}
        </View>
      </Section>

      <Section title="못 먹는 재료">
        <View style={styles.wrap}>
          {AVOID_ITEMS.map((it) => (
            <Chip key={it.name} label={it.name} emoji={it.emoji} selected={avoid.includes(it.name)} onPress={() => toggleAvoid(it.name)} check />
          ))}
        </View>
      </Section>

      <Section title="단위">
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Chip label="컵 · 숟가락" selected={unit === "HOUSEHOLD"} onPress={() => (setPrefs({ unit: "HOUSEHOLD" }), pushPrefs())} />
          </View>
          <View style={{ flex: 1 }}>
            <Chip label="그램" selected={unit === "METRIC"} onPress={() => (setPrefs({ unit: "METRIC" }), pushPrefs())} />
          </View>
        </View>
      </Section>

      <Section title="글자 크기">
        <View style={styles.row}>
          {SCALES.map((o) => (
            <View key={o.v} style={{ flex: 1 }}>
              <Chip label={o.label} selected={scale === o.v} onPress={() => setPrefs({ textScale: o.v })} />
            </View>
          ))}
        </View>
      </Section>

      <Section title="안전">
        <View style={[styles.card, glass(p)]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text variant="bodyBold">보호자 모드</Text>
              <Text variant="caption" color={p.muted}>
                불·칼을 쓰는 단계에서 "어른이 옆에 있나요?"를 물어봐요.
              </Text>
            </View>
            <Switch value={guardian} onValueChange={(v) => setPrefs({ guardian: v })} accessibilityLabel="보호자 모드" />
          </View>
          <View style={[styles.divider, { backgroundColor: p.divider }]} />
          <Pressable
            style={styles.rowBetween}
            accessibilityRole="button"
            disabled={!!user?.adultVerified}
            onPress={() => requireLogin("성인 확인은 로그인한 뒤에 할 수 있어요.") && router.push("/adult-verify")}
          >
            <View style={{ flex: 1, minHeight: size.touchMin, justifyContent: "center" }}>
              <Text variant="bodyBold">성인 확인</Text>
              <Text variant="caption" color={p.muted}>
                {user?.adultVerified ? "확인했어요. 술 빚기 레시피를 볼 수 있어요." : "술 빚기·담금주는 성인 확인 뒤에 보여요."}
              </Text>
            </View>
            {user?.adultVerified ? <Ionicons name="checkmark-circle" size={24} color={p.success} /> : <Ionicons name="chevron-forward" size={22} color={p.muted} />}
          </Pressable>
        </View>
      </Section>

      <Section title="배우고 체험하기">
        <View style={styles.row}>
          <SecondaryButton label="클래스" icon="play-circle-outline" onPress={() => router.push("/classes")} style={{ flex: 1 }} />
          <SecondaryButton label="체험 예약" icon="ticket-outline" onPress={() => router.push("/experiences")} style={{ flex: 1 }} />
        </View>
      </Section>

      {user ? (
        <TextButton label="로그아웃" onPress={() => setConfirmLogout(true)} />
      ) : null}
      <ConfirmSheet
        visible={confirmLogout}
        title="로그아웃할까요?"
        points={["이 기기에서는 주문·예약·구독 푸시 알림이 오지 않아요.", "저장한 레시피, 장볼 목록, 장바구니는 기기에 그대로 남아요.", "다시 로그인하면 알림도 다시 켜져요."]}
        confirmLabel="로그아웃"
        onConfirm={async () => {
          setConfirmLogout(false);
          await logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </Screen>
  );
}

function Row({ icon, label, badge, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; badge?: number; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge}개` : label} style={styles.navRow}>
      <Ionicons name={icon} size={22} color={p.accent} />
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: p.surface2 }]}>
          <Text variant="caption" color={p.text}>
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={20} color={p.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 16, gap: 8, borderWidth: 1 },
  list: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 16 },
  navRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  badge: { minWidth: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  row: { flexDirection: "row", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  divider: { height: StyleSheet.hairlineWidth },
});
