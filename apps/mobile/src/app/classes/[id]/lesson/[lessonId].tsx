import { useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import * as WebBrowser from "expo-web-browser";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, t } from "@sotdam/shared";
import { api, errorKind } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { IconButton, PrimaryButton, SecondaryButton } from "@/ui/Button";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { space } from "@/ui/theme";

/** 강의 재생(expo-video). 앱이 앞에 있고 재생 중일 때만 시청 분을 1~30분 묶음으로 보고한다. */
export default function LessonPlayer() {
  const { id, lessonId, title, assignment } = useLocalSearchParams<{ id: string; lessonId: string; title?: string; assignment?: string }>();
  const [ended, setEnded] = useState(false);
  const insets = useSafeAreaInsets();
  const play = useAsync(() => api.classes.play(Number(id), Number(lessonId)), [id, lessonId]);
  const pb = play.data;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar style="light" />
      <View style={styles.top}>
        <IconButton icon="chevron-back" label={t("이전")} onPress={() => router.back()} bg={color.cookCard} fg={color.cookText} />
        <Text variant="bodyBold" color={color.cookText} numberOfLines={1} style={{ flex: 1 }}>
          {title ?? t("강의")}
        </Text>
      </View>
      {!pb ? (
        <View style={{ padding: space.screenX }}>
          {play.loading ? (
            <Skeleton height={220} />
          ) : errorKind(play.error) === "plan" ? (
            <View style={{ gap: 12 }}>
              <Text variant="h2" color={color.cookText}>
                {t("잠긴 강의예요")}
              </Text>
              <PrimaryButton label={t("클래스로 돌아가기")} tone="light" onPress={() => router.back()} />
            </View>
          ) : (
            <ErrorState error={play.error} onRetry={play.reload} />
          )}
        </View>
      ) : pb.kind === "EXTERNAL" ? (
        <View style={{ padding: space.screenX, gap: 12 }}>
          <Text variant="body" color={color.cookMuted}>
            {t("이 강의는 영상 서비스 페이지에서 열려요.")}
          </Text>
          <SecondaryButton label={t("영상 열기")} icon="open-outline" onPress={() => WebBrowser.openBrowserAsync(pb.url)} style={{ backgroundColor: color.cookCard }} fg={color.cookText} />
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <Player url={pb.url} classId={Number(id)} lessonId={Number(lessonId)} onEnd={() => setEnded(true)} />
          {ended ? (
            <View style={{ paddingHorizontal: space.screenX, gap: 10 }} accessibilityLiveRegion="polite">
              <Text variant="h2" color={color.cookText}>
                {t("다 봤어요. 진도에 표시했어요.")}
              </Text>
              {assignment ? (
                <Text variant="body" color={color.cookMuted}>
                  {t("이 강의에는 과제가 있어요. 클래스 화면에서 사진으로 낼 수 있어요.")}
                </Text>
              ) : null}
              <PrimaryButton label={t("클래스로 돌아가기")} tone="light" onPress={() => router.back()} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Player({ url, classId, lessonId, onEnd }: { url: string; classId: number; lessonId: number; onEnd: () => void }) {
  const player = useVideoPlayer(url, (pl) => {
    pl.play();
  });
  const watchedSec = useRef(0);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;

  // 끝까지 보면 진도 '다 봄'으로 저장
  useEffect(() => {
    let sent = false;
    const sub = player.addListener("playToEnd", () => {
      if (sent) return;
      sent = true;
      api.learning.complete(classId, lessonId, true).catch(() => undefined);
      endRef.current();
    });
    return () => sub.remove();
  }, [player, classId, lessonId]);

  useEffect(() => {
    const id = setInterval(() => {
      if (player.playing && AppState.currentState === "active") watchedSec.current += 1;
      // 5분마다 보고(서버는 1~30분 단위)
      if (watchedSec.current >= 300) {
        watchedSec.current -= 300;
        api.classes.watch(classId, 5).catch(() => undefined);
      }
    }, 1000);
    return () => {
      clearInterval(id);
      const minutes = Math.min(30, Math.floor(watchedSec.current / 60));
      if (minutes >= 1) api.classes.watch(classId, minutes).catch(() => undefined);
    };
  }, [player, classId]);

  return <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.cookBg },
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: space.screenX - 4, paddingBottom: 8 },
  video: { width: "100%", aspectRatio: 16 / 9, backgroundColor: "#000" },
});
