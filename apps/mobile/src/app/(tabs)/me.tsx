import { useCallback, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Switch, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { refreshUnread, useUnread } from "@/lib/inbox";
import { useCartCount } from "@/lib/cart";
import { ConfirmSheet } from "@/ui/Confirm";
import { Ionicons } from "@expo/vector-icons";
import { t, type Subscription, tk, localized, intlLocale } from "@sotdam/shared";
import { LanguagePicker } from "@/ui/LanguagePicker";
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

const PLAN_NAME = localized({ FREE: "무료", PLUS: "플러스", FAMILY: "패밀리", MASTER: "마스터" } as const);
const STATUS: Record<Subscription["status"], string> = localized({
  NONE: "구독 안 함",
  TRIAL: "무료 체험 중",
  ACTIVE: "이용 중",
  PAUSED: "잠시 멈춤",
  GRACE: "결제 확인 중",
  CANCELED: "해지 예약됨",
  EXPIRED: "끝남",
});
const SCALES: { v: TextScale; label: string }[] = [
  { v: 1, label: tk("보통") },
  { v: 1.15, label: tk("크게") },
  { v: 1.3, label: tk("아주 크게") },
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
  const pushTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pushPrefs = () => {
    if (!user) return;
    clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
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
    <Screen tabs topTitle={t("나")} headline={{ soft: user ? t("{name}님의", { name: user.displayName }) : t("나의"), strong: t("솥담 공간") }}>
      <View style={[styles.card, glass(p)]}>
        {user ? (
          <>
            <Text variant="h2">{t("{name}님", { name: user.displayName })}</Text>
            <Text variant="caption" color={p.muted}>
              {user.email}
            </Text>
          </>
        ) : (
          <>
            <Text variant="bodyBold">{t("로그인하지 않아도 쓸 수 있어요")}</Text>
            <Text variant="body" color={p.muted}>
              {t("저장하고 기록하려면 로그인해요.")}
            </Text>
            <SecondaryButton label={t("로그인 · 가입")} icon="log-in-outline" onPress={() => requireLogin(t("로그인하면 저장한 레시피가 계정에 남아요."))} />
          </>
        )}
      </View>

      {team.data ? (
        <View style={[styles.card, glass(p)]} accessibilityLiveRegion="polite">
          <Text variant="bodyBold">{team.data.status === "ACTIVE" ? t("{studio} 팀 이용권", { studio: team.data.studio }) : t("{studio}에서 팀 이용권에 초대했어요", { studio: team.data.studio })}</Text>
          <Text variant="caption" color={p.muted}>
            {team.data.status === "ACTIVE"
              ? t("클래스를 모두 볼 수 있어요 · {date}까지", { date: dayLabel(team.data.expiresAt) })
              : t("받으면 {date}까지 클래스를 모두 볼 수 있어요. 회사에서 내 진도와 수료 여부를 볼 수 있어요.", { date: dayLabel(team.data.expiresAt) })}
          </Text>
          {team.data.status === "ACTIVE" ? (
            <SecondaryButton label={t("클래스 보기")} icon="play-circle-outline" onPress={() => router.push("/classes")} />
          ) : (
            <PrimaryButton label={t("초대 받기")} onPress={acceptTeam} loading={teamBusy} />
          )}
          {teamMsg ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {teamMsg}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.list, glass(p)]}>
        <Row icon="restaurant-outline" label={t("내 주방 · 저장한 레시피 · 장보기")} onPress={() => router.navigate("/kitchen")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="sparkles-outline" label={t("솥담 AI에게 물어보기")} onPress={() => router.push("/ai")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="file-tray-stacked-outline" label={t("레시피 박스")} onPress={need(t("레시피 박스는 로그인하면 쓸 수 있어요."), () => router.push("/collections"))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="create-outline" label={t("내 레시피")} onPress={need(t("내 레시피는 로그인하면 쓸 수 있어요."), () => router.push("/my-recipes"))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="people-outline" label={t("팔로우")} onPress={() => router.push("/following")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="chatbubbles-outline" label={t("커뮤니티")} onPress={() => router.push("/community")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="briefcase-outline" label={t("채용")} onPress={() => router.push("/jobs")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="ribbon-outline" label={t("수료 확인서")} onPress={need(t("수료 확인서는 로그인하면 볼 수 있어요."), () => router.push("/certificates"))} />
      </View>

      <View style={[styles.list, glass(p)]}>
        <Row icon="tv-outline" label={t("라이브")} onPress={() => router.push("/lives")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="newspaper-outline" label={t("매거진")} onPress={() => router.push("/magazine")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="gift-outline" label={t("체험단")} onPress={() => router.push("/testers")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="ticket-outline" label={t("내 쿠폰")} onPress={need(t("쿠폰은 로그인하면 볼 수 있어요."), () => router.push("/coupons"))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="wine-outline" label={t("시음 기록")} onPress={need(t("시음 기록은 로그인하면 쓸 수 있어요."), () => router.push("/tastings"))} />
      </View>

      <View style={[styles.list, glass(p)]}>
        <Row icon="notifications-outline" label={t("알림")} badge={unread} onPress={() => (user ? router.push("/inbox") : requireLogin(t("알림은 로그인하면 볼 수 있어요.")))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="receipt-outline" label={t("주문 · 예약 내역")} onPress={() => (user ? router.push("/orders") : requireLogin(t("내역은 로그인하면 볼 수 있어요.")))} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="bag-outline" label={t("장바구니")} badge={cartCount} onPress={() => router.push("/cart")} />
        <View style={[styles.divider, { backgroundColor: p.divider }]} />
        <Row icon="images-outline" label={t("사진·레시피 출처")} onPress={() => router.push("/credits")} />
      </View>

      <Section title={t("구독")}>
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
              {s.willRenew ? t("다음 결제일") : t("이용 끝나는 날")} {new Date(s.currentPeriodEnd).toLocaleDateString(intlLocale())}
            </Text>
          ) : null}
          {!user || user.plan === "FREE" ? (
            <SecondaryButton label={t("구독 알아보기")} icon="sparkles-outline" onPress={() => router.push("/paywall")} />
          ) : webChannel ? (
            <Text variant="body" color={p.muted}>
              {t("웹에서 가입한 구독이에요. 바꾸거나 해지하는 것도 웹에서 할 수 있어요.")}
            </Text>
          ) : (
            <SecondaryButton label={t("스토어에서 구독 관리")} icon="open-outline" onPress={manage} />
          )}
        </View>
      </Section>

      <Section title={t("못 먹는 재료")}>
        <View style={styles.wrap}>
          {AVOID_ITEMS.map((it) => (
            <Chip key={it.name} label={t(it.name)} emoji={it.emoji} selected={avoid.includes(it.name)} onPress={() => toggleAvoid(it.name)} check />
          ))}
        </View>
      </Section>

      <Section title={t("단위")}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Chip label={t("컵 · 숟가락")} selected={unit === "HOUSEHOLD"} onPress={() => (setPrefs({ unit: "HOUSEHOLD" }), pushPrefs())} />
          </View>
          <View style={{ flex: 1 }}>
            <Chip label={t("그램")} selected={unit === "METRIC"} onPress={() => (setPrefs({ unit: "METRIC" }), pushPrefs())} />
          </View>
        </View>
      </Section>

      <Section title={`${t("언어")} · Language`}>
        <LanguagePicker />
      </Section>

      <Section title={t("글자 크기")}>
        <View style={styles.row}>
          {SCALES.map((o) => (
            <View key={o.v} style={{ flex: 1 }}>
              <Chip label={t(o.label)} selected={scale === o.v} onPress={() => setPrefs({ textScale: o.v })} />
            </View>
          ))}
        </View>
      </Section>

      <Section title={t("안전")}>
        <View style={[styles.card, glass(p)]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text variant="bodyBold">{t("보호자 모드")}</Text>
              <Text variant="caption" color={p.muted}>
                {t("불·칼을 쓰는 단계에서 \"어른이 옆에 있나요?\"를 물어봐요.")}
              </Text>
            </View>
            <Switch value={guardian} onValueChange={(v) => setPrefs({ guardian: v })} accessibilityLabel={t("보호자 모드")} />
          </View>
          <View style={[styles.divider, { backgroundColor: p.divider }]} />
          <Pressable
            style={styles.rowBetween}
            accessibilityRole="button"
            disabled={!!user?.adultVerified}
            onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")}
          >
            <View style={{ flex: 1, minHeight: size.touchMin, justifyContent: "center" }}>
              <Text variant="bodyBold">{t("성인 확인")}</Text>
              <Text variant="caption" color={p.muted}>
                {user?.adultVerified ? t("확인했어요. 술 빚기 레시피를 볼 수 있어요.") : t("술 빚기·담금주는 성인 확인 뒤에 보여요.")}
              </Text>
            </View>
            {user?.adultVerified ? <Ionicons name="checkmark-circle" size={24} color={p.success} /> : <Ionicons name="chevron-forward" size={22} color={p.muted} />}
          </Pressable>
        </View>
      </Section>

      <Section title={t("배우고 체험하기")}>
        <View style={styles.row}>
          <SecondaryButton label={t("클래스")} icon="play-circle-outline" onPress={() => router.push("/classes")} style={{ flex: 1 }} />
          <SecondaryButton label={t("체험 예약")} icon="ticket-outline" onPress={() => router.push("/experiences")} style={{ flex: 1 }} />
        </View>
      </Section>

      {user ? (
        <TextButton label={t("로그아웃")} onPress={() => setConfirmLogout(true)} />
      ) : null}
      <ConfirmSheet
        visible={confirmLogout}
        title={t("로그아웃할까요?")}
        points={[t("이 기기에서는 주문·예약·구독 푸시 알림이 오지 않아요."), t("저장한 레시피, 장볼 목록, 장바구니는 기기에 그대로 남아요."), t("다시 로그인하면 알림도 다시 켜져요.")]}
        confirmLabel={t("로그아웃")}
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
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={badge ? t("{label}, {n}개", { label, n: badge }) : label} style={styles.navRow}>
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
