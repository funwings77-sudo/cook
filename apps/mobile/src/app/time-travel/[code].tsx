import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { countryName, oldBookNote, oldUnit, t, type RecipeCard } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { bookYear } from "@/features/recipe/OldMeasures";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { RecipeRowView } from "@/ui/RecipeCardView";
import { Screen } from "@/ui/Screen";
import { CardGridSkeleton, ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";
import { SectionHead } from "@/ui/V6";

/** 옛 요리책 한 권: 어떤 책인지 · 이 책의 단위 · 레시피 */
export default function BookScreen() {
  const p = usePalette();
  const { code } = useLocalSearchParams<{ code: string }>();
  const q = useAsync(() => api.oldBooks.book(code), [code]);
  const [more, setMore] = useState<RecipeCard[]>([]), [page, setPage] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null);
  const b = q.data?.book, items = [...(q.data?.recipes.items ?? []), ...more], units = (b?.units ?? []).map(oldUnit).filter((u) => !!u);
  async function next() {
    setBusy(true); setErr(null);
    try { const r = await api.oldBooks.book(code, page + 1); setMore((m) => [...m, ...r.recipes.items]); setPage(page + 1); } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  return (
    <Screen back title={t("요리책 시간 여행")} headline={b ? { soft: bookYear(b), strong: b.title } : undefined} subtitle={b ? `${flagEmoji(b.country)} ${countryName[b.country] ?? b.country}${b.author ? ` · ${b.author}` : ""}` : undefined}>
      {q.error && !b ? <ErrorState error={q.error} onRetry={q.reload} /> : !b ? <CardGridSkeleton count={4} /> : (
        <>
          {oldBookNote[b.code] ? <Text variant="body">{oldBookNote[b.code]}</Text> : null}
          {b.original ? <View style={[styles.card, glass(p)]}><Text variant="bodyBold">{t("아직 번역하지 않은 원문 레시피예요. 옛 계량은 오늘의 양으로 볼 수 있어요.")}</Text></View> : null}
          {units.length ? (
            <>
              <SectionHead title={t("이 책에 나오는 단위")} />
              <View style={[styles.card, glass(p)]}>{units.map((u) => <View key={u.name} style={styles.unit}><Text variant="body">{u.name}</Text><Text variant="bodyBold" style={{ flex: 1, textAlign: "right" }}>{u.now}</Text></View>)}</View>
            </>
          ) : null}
          <SectionHead title={t("레시피 {n}개", { n: b.count.toLocaleString() })} />
          <View>{items.map((r) => <RecipeRowView key={r.id} r={r} />)}</View>
          {err ? <ErrorState compact error={err} onRetry={() => void next()} /> : items.length < (q.data?.recipes.total ?? 0) ? <SecondaryButton disabled={busy} label={busy ? t("불러오는 중") : t("더 보기")} onPress={() => void next()} /> : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  unit: { flexDirection: "row", gap: 12, paddingVertical: 10 },
});
