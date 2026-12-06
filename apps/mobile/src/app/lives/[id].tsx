import { useEffect, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { levelLabel, t, type LiveSession } from "@sotdam/shared";
import { api, errorCode, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { dateTimeLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { joinWindow, liveAccessLabel, livePriceText, remainText, useNow } from "@/lib/v4labels";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Checklist, type CheckItem } from "@/ui/Checklist";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";
import { StatusPill } from "@/ui/V4";


/** 라이브 상세: 참석 신청 · 시작 10분 전부터 입장 · 남은 시간 · 다시 보기. */
export default function LiveDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useUser();
  const res = useAsync(() => api.lives.get(Number(id)), [id, user?.id]);
  const [l, setL] = useState<LiveSession | null>(null);
  useEffect(() => setL(res.data ?? null), [res.data]);
  if (!l) {
    return (
      <Screen back title={t("라이브")}>
        {res.loading ? (
          <Skeleton height={300} />
        ) : errorKind(res.error) === "notFound" ? (
          <EmptyState icon="tv-outline" title={t("라이브를 찾을 수 없어요")} body={t("취소됐거나 주소가 바뀌었을 수 있어요.")} />
        ) : (
          <ErrorState error={res.error} onRetry={res.reload} />
        )}
      </Screen>
    );
  }
  return <LiveBody l={l} setL={setL} reload={res.reload} />;
}

function LiveBody({ l, setL, reload }: { l: LiveSession; setL: (l: LiveSession) => void; reload: () => void }) {
  const p = usePalette();
  const now = useNow(1000);
  const w = joinWindow(l, now);
  const locked = l.access === "LOCKED";
  const full = !!l.capacity && l.rsvpCount >= l.capacity && !l.rsvpByMe;
  const [busy, setBusy] = useState<"rsvp" | "join" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const toggleRsvp = async () => {
    if (!requireLogin(t("참석 신청은 로그인하면 할 수 있어요."))) return;
    setBusy("rsvp");
    setMsg(null);
    try {
      setL(await (l.rsvpByMe ? api.lives.cancelRsvp(l.id) : api.lives.rsvp(l.id)));
      haptic.success();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const enter = async () => {
    if (!requireLogin(t("라이브에 들어가려면 로그인이 필요해요."))) return;
    setBusy("join");
    setMsg(null);
    try {
      const j = await api.lives.join(l.id);
      await Linking.openURL(j.url);
    } catch (e) {
      const code = errorCode(e);
      setMsg(
        code === "NOT_READY"
          ? t("아직 입장할 수 없어요. 시작 10분 전부터 들어갈 수 있어요.")
          : errorKind(e) === "plan"
            ? t("이 라이브는 결제하거나 마스터 패스가 있어야 볼 수 있어요.")
            : errorMessage(e),
      );
    } finally {
      setBusy(null);
    }
  };
  const openReplay = async () => {
    if (l.replayLessonId && l.classId) {
      router.push({ pathname: "/classes/[id]/lesson/[lessonId]", params: { id: String(l.classId), lessonId: String(l.replayLessonId), title: l.title } });
      return;
    }
    const url = l.replayUrl;
    if (url) {
      Linking.openURL(url).catch(() => setMsg(t("다시 보기 주소를 열지 못했어요.")));
      return;
    }
    await enter();
  };

  const steps: CheckItem[] = [
    { key: "rsvp", title: t("참석 신청"), sub: l.rsvpByMe ? t("신청했어요") : t("알림을 받으려면 신청해요"), state: l.rsvpByMe ? "done" : "current" },
    ...(l.priceKrw > 0
      ? [{ key: "pay", title: t("결제"), sub: locked ? livePriceText(l) : liveAccessLabel[l.access], state: (locked ? "current" : "done") as CheckItem["state"] }]
      : []),
    {
      key: "join",
      title: t("입장"),
      sub: w.open ? t("지금 들어갈 수 있어요") : now < w.opens ? `${t("시작 10분 전부터")} · ${remainText(w.start - now)}` : t("끝났어요"),
      state: now >= w.ends ? "done" : w.open && !locked ? "current" : "upcoming",
    },
  ];

  const footer =
    l.status === "CANCELED" ? undefined : l.status === "ENDED" ? (
      l.replayAvailable && !locked ? <PrimaryButton label={t("다시 보기")} onPress={openReplay} loading={busy === "join"} /> : undefined
    ) : locked ? undefined : (
      <PrimaryButton label={w.open ? t("라이브 입장하기") : t("시작 10분 전부터 입장해요")} onPress={enter} disabled={!w.open} loading={busy === "join"} />
    );

  return (
    <Screen back title={t("라이브")} headline={{ soft: `${l.creator.displayName}${l.creator.verified ? ` · ${t("인증 크리에이터")}` : ""}`, strong: l.title }} subtitle={dateTimeLabel(l.startsAt)} footer={footer} onRefresh={reload} refreshing={false}>
      <View>
        <Cover uri={l.coverUrl} style={styles.cover} rounded={radius.card} />
        {l.status === "LIVE" ? (
          <View style={styles.onAir}>
            <StatusPill label={t("● 방송 중")} tone="dark" />
          </View>
        ) : null}
      </View>
      <View style={styles.wrap}>
        <StatusPill label={levelLabel[l.level]} />
        <StatusPill label={minutesLabel(l.minutes)} />
        {l.classId ? <StatusPill label={t("클래스 라이브")} /> : null}
      </View>

      {l.status === "CANCELED" ? (
        <View style={[styles.card, glass(p)]}>
          <Text variant="h2">{t("취소된 라이브예요")}</Text>
          <Text variant="body" color={p.muted}>
            {t("결제했다면 결제 수단으로 돌려받아요.")}
          </Text>
        </View>
      ) : l.status === "ENDED" ? (
        <View style={[styles.card, glass(p)]}>
          <Text variant="h2">{t("끝난 라이브예요")}</Text>
          <Text variant="body" color={p.muted}>
            {l.replayAvailable ? (locked ? t("다시 보기가 있어요. 결제하거나 마스터 패스가 있으면 볼 수 있어요.") : t("다시 보기가 준비돼 있어요.")) : t("다시 보기가 아직 없어요. 연결되면 알림으로 알려 드려요.")}
          </Text>
          {l.replayAvailable && locked ? <WebOnly l={l} /> : null}
        </View>
      ) : (
        <View style={[styles.card, glass(p)]}>
          <View style={styles.rowBetween}>
            <Text variant="title">{livePriceText(l)}</Text>
            {l.status === "LIVE" ? <StatusPill label={t("● 방송 중")} tone="dark" /> : <StatusPill label={remainText(w.start - now)} />}
          </View>
          {!locked && l.priceKrw > 0 ? (
            <Text variant="bodyBold" color={p.success}>
              {liveAccessLabel[l.access]}
            </Text>
          ) : null}
          <Checklist items={steps} />
          {locked ? <WebOnly l={l} /> : null}
          <SecondaryButton
            label={busy === "rsvp" ? t("처리하는 중…") : l.rsvpByMe ? t("참석 신청 취소") : full ? t("정원이 찼어요") : t("참석 신청(알림 받기)")}
            icon={l.rsvpByMe ? "close-outline" : "notifications-outline"}
            onPress={toggleRsvp}
            disabled={busy !== null || full}
          />
        </View>
      )}
      {msg ? (
        <Text variant="body" accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}

      <Text variant="body">{l.summary}</Text>
      <View style={{ gap: 4 }}>
        <Text variant="caption" color={p.muted}>
          · {t("참석 신청 {n}명", { n: l.rsvpCount })}{l.capacity ? ` / ${t("정원 {n}명", { n: l.capacity })}` : ""}
        </Text>
        <Text variant="caption" color={p.muted}>
          · {t("시작 30분 전에 알림을 보내요(신청한 사람).")}
        </Text>
        <Text variant="caption" color={p.muted}>
          · {t("라이브는 크리에이터가 쓰는 방송 서비스에서 열려요.")}
        </Text>
        {l.includedInMaster ? (
          <Text variant="caption" color={p.muted}>
            · {t("마스터 패스 구독자는 무료로 봐요.")}
          </Text>
        ) : null}
        {l.classId ? (
          <Text variant="caption" color={p.muted}>
            · {t("이 클래스를 산 사람은 무료로 봐요.")}
          </Text>
        ) : null}
      </View>
      {l.classId ? <TextButton label={t("클래스 보기")} onPress={() => router.push({ pathname: "/classes/[id]", params: { id: String(l.classId) } })} /> : null}
    </Screen>
  );
}

/** 라이브는 앱스토어 상품이 없어 앱에서 결제하지 않는다(링크도 열지 않는다). */
function WebOnly({ l }: { l: LiveSession }) {
  const p = usePalette();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="bodyBold">{t("웹에서 구매할 수 있어요")}</Text>
      <Text variant="caption" color={p.muted}>
        {t("구매한 뒤에는 이 앱에서 같은 계정으로 바로 입장할 수 있어요.")}
      </Text>
      {l.includedInMaster ? <SecondaryButton label={t("마스터 패스면 무료로 봐요")} icon="sparkles-outline" onPress={() => router.push({ pathname: "/paywall", params: { reason: "live" } })} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { width: "100%", aspectRatio: 16 / 9 },
  onAir: { position: "absolute", top: 10, left: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  card: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 10 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
});
