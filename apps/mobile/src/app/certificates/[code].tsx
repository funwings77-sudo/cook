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
import { getLocale, t } from "@sotdam/shared";

/** 수료 확인서 보기 · 확인 링크 공유. 공인 자격이 아니라는 안내를 함께 보여 준다. */
export default function CertificateView() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const p = usePalette();
  const res = useAsync(() => api.learning.verify(code), [code]);
  const c = res.data;
  return (
    <Screen back title={t("수료 확인서")} headline={c ? { soft: t("끝까지 해냈어요,"), strong: t("수료를 축하해요") } : undefined}>
      {c ? (
        <>
          <View style={[styles.cert, { borderColor: p.line, backgroundColor: p.surface }]} accessible accessibilityLabel={t("{name}님, {title} 수료, {date}", { name: c.userName, title: c.classTitle, date: dayLabel(c.issuedAt) })}>
            <Text variant="caption" color={p.muted} center>
              {t("솥담 수료 확인서")}
            </Text>
            <Text variant="serif" center>
              {c.userName}
            </Text>
            <Text variant="body" center>
              {t("「{title}」 {n}강({minutes})을 모두 마쳤어요.", { title: c.classTitle, n: c.lessons, minutes: minutesLabel(c.minutes) })}
            </Text>
            <Text variant="caption" color={p.muted} center>
              {c.creatorName} · {dayLabel(c.issuedAt)}
            </Text>
            <Text variant="caption" color={p.muted} center selectable>
              {t("확인 번호 {code}", { code: c.code })}
            </Text>
          </View>
          <Text variant="caption" color={p.muted}>
            {(getLocale() === "ko" && c.notice) || t("솥담 수료 확인서이며 국가·민간 공인 자격이 아니에요.")}
          </Text>
          <SecondaryButton label={t("확인 링크 공유")} icon="share-outline" onPress={() => Share.share({ message: `${t("{title} 수료 확인서", { title: c.classTitle })} ${c.verifyUrl}` }).catch(() => undefined)} />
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
