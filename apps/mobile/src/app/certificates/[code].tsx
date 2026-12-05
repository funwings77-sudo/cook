import { Share, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { dayLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, usePalette } from "@/ui/theme";

/** 수료 확인서 보기 · 확인 링크 공유. 공인 자격이 아니라는 안내를 함께 보여 준다. */
export default function CertificateView() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const p = usePalette();
  const res = useAsync(() => api.learning.verify(code), [code]);
  const c = res.data;
  return (
    <Screen back title="수료 확인서" headline={c ? { soft: "끝까지 해냈어요,", strong: "수료를 축하해요" } : undefined}>
      {c ? (
        <>
          <View style={[styles.cert, { borderColor: p.line, backgroundColor: p.surface }]} accessible accessibilityLabel={`${c.userName}님, ${c.classTitle} 수료, ${dayLabel(c.issuedAt)}`}>
            <Text variant="caption" color={p.muted} center>
              솥담 수료 확인서
            </Text>
            <Text variant="serif" center>
              {c.userName}
            </Text>
            <Text variant="body" center>
              「{c.classTitle}」 {c.lessons}강({minutesLabel(c.minutes)})을 모두 마쳤어요.
            </Text>
            <Text variant="caption" color={p.muted} center>
              {c.creatorName} · {dayLabel(c.issuedAt)}
            </Text>
            <Text variant="caption" color={p.muted} center selectable>
              확인 번호 {c.code}
            </Text>
          </View>
          <Text variant="caption" color={p.muted}>
            {c.notice}
          </Text>
          <SecondaryButton label="확인 링크 공유" icon="share-outline" onPress={() => Share.share({ message: `${c.classTitle} 수료 확인서 ${c.verifyUrl}` }).catch(() => undefined)} />
        </>
      ) : res.loading ? (
        <Skeleton height={240} />
      ) : (
        <ErrorState error={res.error} onRetry={res.reload} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ cert: { borderWidth: 1, borderRadius: radius.card, padding: 24, gap: 10 } });
