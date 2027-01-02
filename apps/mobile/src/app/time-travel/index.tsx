import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { countryName, oldBookNote, t, type OldBook } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { MeasureRows, bookYear } from "@/features/recipe/OldMeasures";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";
import { SectionHead, SoftBadge } from "@/ui/V6";

/** 요리책 시간 여행: 오늘의 옛 레시피 하나 → 연도순 책장 */
export default function ShelfScreen() {
  const p = usePalette();
  const q = useAsync(() => api.oldBooks.shelf(), []);
  const d = q.data, now = new Date().getFullYear();
  const eras = d ? [...new Set(d.books.map((b) => Math.floor(b.year / 50) * 50))] : [];
  return (
    <Screen back title={t("요리책 시간 여행")} headline={{ soft: t("옛날 부엌으로 떠나는"), strong: t("요리책 시간 여행") }} subtitle={t("저작권이 끝난 옛 요리책의 레시피예요. 낯선 옛 계량은 오늘의 양으로 풀었어요.")}>
      {q.error && !d ? <ErrorState error={q.error} onRetry={q.reload} /> : !d ? <Skeleton height={360} /> : (
        <>
          {d.today ? (
            <View style={[styles.today, glass(p)]}>
              <Pressable onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(d.today!.recipe.id) } })} accessibilityRole="button" accessibilityLabel={`${t("오늘의 옛 레시피")}, ${d.today.recipe.title}`}>
                <Cover uri={d.today.recipe.coverUrl} category={d.today.recipe.category} dish={d.today.recipe} emojiSize={72} style={{ width: "100%", aspectRatio: 4 / 3 }} />
                <View style={{ padding: 16, paddingBottom: 4, gap: 8 }}>
                  <SoftBadge label={`${t("오늘의 옛 레시피")} · ${d.today.book.about ? bookYear(d.today.book) : t("{n}년 전", { n: now - d.today.book.year })}`} />
                  <Text variant="h2">{d.today.recipe.title}</Text>
                </View>
              </Pressable>
              <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><MeasureRows items={d.today.measures} /></View>
            </View>
          ) : null}
          <Text variant="bodyBold">{t("책 {b}권 · 레시피 {n}개", { b: d.books.length, n: d.total.toLocaleString() })}</Text>
          {eras.map((e) => (
            <View key={e} style={{ gap: 10 }}>
              <SectionHead title={t("{a}년 ~ {b}년", { a: e, b: e + 49 })} />
              {d.books.filter((b) => Math.floor(b.year / 50) * 50 === e).map((b) => <BookRow key={b.code} b={b} />)}
            </View>
          ))}
          <Text variant="caption" color={p.muted}>{t("저작권 보호 기간이 끝난 책만 실었어요. 책과 자료의 출처는 레시피마다 적혀 있어요.")}</Text>
          <TextButton label={t("지도에서 보기")} onPress={() => router.push({ pathname: "/map", params: { old: "1" } })} />
        </>
      )}
    </Screen>
  );
}

function BookRow({ b }: { b: OldBook }) {
  const p = usePalette();
  return (
    <Pressable onPress={() => router.push({ pathname: "/time-travel/[code]", params: { code: b.code } })} accessibilityRole="button" style={({ pressed }) => [styles.book, glass(p, pressed)]}>
      <View style={styles.spine}><Text variant="bodyBold" color="#ffe9c0" allowFontScaling={false}>{b.about ? "18··" : b.year}</Text></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyBold" numberOfLines={2}>{b.title}</Text>
        <Text variant="caption" color={p.muted}>{flagEmoji(b.country)} {countryName[b.country] ?? b.country}{b.author ? ` · ${b.author}` : ""}</Text>
        {oldBookNote[b.code] ? <Text variant="caption">{oldBookNote[b.code]}</Text> : null}
        <Text variant="bodyBold" style={{ fontSize: 14 }}>{t("레시피 {n}개", { n: b.count.toLocaleString() })}{b.original ? ` · ${t("원문 그대로")}` : ""}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  today: { borderRadius: 24, overflow: "hidden" },
  book: { flexDirection: "row", gap: 14, padding: 14, borderRadius: 20 },
  spine: { width: 66, minHeight: 90, alignItems: "center", justifyContent: "center", backgroundColor: "#8c2f1b", borderLeftWidth: 6, borderLeftColor: "#5d2413", borderTopRightRadius: 10, borderBottomRightRadius: 10, borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
});
