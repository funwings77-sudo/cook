import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { FOOD_TYPES, continentLabel, continentOf, countryName, foodTypeLabel, levelLabel, regionLabel, t, type CookingMethod, type FoodType, type Level, type MapFilter, type RecipeCard } from "@sotdam/shared";
import { bookYear } from "@/features/recipe/OldMeasures";
import { api } from "@/lib/api";
import { cookingMethodLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { ErrorState, Skeleton } from "@/ui/States";
import { Ic } from "@/ui/Icon";
import { Text } from "@/ui/Text";
import { fonts } from "@/ui/theme";
import { FoodIcon } from "./WorldMap";

/** 지도 카드 색: 흰 바탕 + 회색 칸(웹과 같다) */
export const INK = "#1b1a18", SUB = "#6e6b65", CREAM = "#ffffff";
const num = (n: number) => n.toLocaleString();
export const Head = ({ children }: { children: string }) => <Text variant="bodyBold" color={INK} accessibilityRole="header" style={{ fontSize: 17, lineHeight: 25, marginTop: 12 }}>{children}</Text>;

/** 나라 하나를 자세히(웹 CountryCard와 같은 내용) */
export function CountryCard({ code, region, filter, onRegion, onType, onDish, onClose }: {
  code: string; region?: string; filter: MapFilter; onRegion: (r?: string) => void; onType: (x: FoodType) => void; onDish: (r: RecipeCard) => void; onClose: () => void;
}) {
  const key = JSON.stringify(filter), name = countryName[code] ?? code;
  const q = useAsync(() => api.worldMap.country(code, filter), [code, key]);
  const d = q.data;
  const facts: [string, string, string?][] = !d ? [] : [
    [t("레시피"), t("{n}개", { n: num(d.count) })],
    [t("사진 있는 것"), t("{n}개", { n: num(d.withPhoto) })],
    [t("30분 안에 되는 것"), t("{n}개", { n: num(d.quick) })],
    ...(d.avgMinutes ? [[t("보통 걸리는 시간"), minutesLabel(d.avgMinutes), t("가운데 값")] as [string, string, string]] : []),
    ...(d.avgKcal ? [[t("1인분 열량"), `${num(d.avgKcal)}kcal`, t("가운데 값, 추정")] as [string, string, string]] : []),
    ...(d.withStepPhotos ? [[t("단계 사진 있는 것"), t("{n}개", { n: num(d.withStepPhotos) })] as [string, string]] : []),
    ...(d.untranslated ? [[t("원문 그대로인 것"), t("{n}개", { n: num(d.untranslated) }), t("아직 번역 전")] as [string, string, string]] : []),
  ];
  const max = d ? Math.max(1, ...Object.values(d.types)) : 1;
  return (
    <View>
      <View style={styles.card}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text variant="title" color={INK} accessibilityRole="header" style={{ flex: 1, fontSize: 21, lineHeight: 29, letterSpacing: -0.7 }}>{name}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("닫기")} style={styles.close}><Ic name="close" size={19} /></Pressable>
        </View>
        {q.error && !d ? <ErrorState compact error={q.error} onRetry={q.reload} /> : !d ? <Skeleton height={240} /> : (
          <>
            <Text variant="caption" color={SUB}>{continentLabel[continentOf(code)]}, {t("나라 {of}곳 가운데 레시피가 {rank}번째로 많아요", { of: d.ofCountries, rank: d.rank })}</Text>
            <View style={styles.wrap}>
              {facts.map(([k, v, s]) => (
                <View key={k} style={styles.fact} accessible accessibilityLabel={`${k} ${v}${s ? `, ${s}` : ""}`}>
                  <Text variant="caption" color={SUB}>{k}</Text><Text variant="number">{v}</Text>{s ? <Text variant="caption" color={SUB} style={{ fontSize: 12 }}>{s}</Text> : null}
                </View>
              ))}
            </View>
            {d.picks.length ? (
              <>
                <Head>{t("대표 요리")}</Head>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 18 }}>
                  {d.picks.map((r) => (
                    <Pressable key={r.id} onPress={() => onDish(r)} accessibilityRole="button" accessibilityLabel={r.title} style={{ width: 136, gap: 4 }}>
                      <Cover uri={r.coverUrl} category={r.category} dish={r} rounded={15} style={{ width: 136, height: 136 }} />
                      <Text variant="bodyBold" color={INK} numberOfLines={2} style={{ fontSize: 15, lineHeight: 20 }}>{r.title}</Text>
                      <Text variant="caption" color={SUB}>{minutesLabel(r.minutes)}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}
            <Head>{t("음식 종류")}</Head>
            <View>
              {FOOD_TYPES.filter((x) => d.types[x]).sort((a, b) => d.types[b]! - d.types[a]!).map((x) => (
                <Pressable key={x} onPress={() => onType(x)} accessibilityRole="button" accessibilityState={{ selected: filter.type === x }} accessibilityLabel={`${foodTypeLabel[x]} ${num(d.types[x]!)}`} style={[styles.bar, filter.type === x && styles.white]}>
                  <FoodIcon type={x} size={28} />
                  <Text variant="caption" color={INK} style={{ width: 104, fontFamily: fonts.bold }}>{foodTypeLabel[x]}</Text>
                  <View style={styles.track}><View style={{ height: 10, borderRadius: 5, width: `${Math.max(2, (d.types[x]! / max) * 100)}%`, backgroundColor: "#f7be2b" }} /></View>
                  <Text variant="caption" color={INK} style={{ fontFamily: fonts.bold }}>{num(d.types[x]!)}</Text>
                </Pressable>
              ))}
            </View>
            <Head>{t("난이도와 조리법")}</Head>
            <View style={styles.wrap}>
              {(["EASY", "MEDIUM", "CHALLENGE"] as Level[]).filter((l) => d.levels[l]).map((l) => <Tag key={l} label={`${levelLabel[l]} ${num(d.levels[l]!)}`} />)}
              {Object.entries(d.methods).map(([m, n]) => <Tag key={m} dark label={`${cookingMethodLabel[m as CookingMethod] ?? m} ${num(Number(n))}`} />)}
            </View>
            {d.ingredients.length ? (
              <>
                <Head>{t("자주 쓰는 재료")}</Head>
                <View style={styles.wrap}>{d.ingredients.map((x) => <Tag key={x.name} label={`${x.name} ${num(x.count)}`} onPress={() => router.navigate({ pathname: "/search", params: { country: code, q: x.name } })} />)}</View>
                <Text variant="caption" color={SUB}>{t("물·소금·설탕처럼 어디에나 쓰는 것은 뺐어요. 한국어로 옮긴 레시피만 셌어요.")}</Text>
              </>
            ) : null}
            {d.regions.length ? (
              <>
                <Head>{t("향토 지역")}</Head>
                <View style={styles.wrap}>{d.regions.map((x) => <Tag key={x.name} dark={region === x.name} label={`${regionLabel(x.name)} ${num(x.count)}`} onPress={() => onRegion(region === x.name ? undefined : x.name)} />)}</View>
              </>
            ) : null}
            {d.fastest || d.longest ? (
              <>
                <Head>{t("가장 빠른 요리와 오래 걸리는 요리")}</Head>
                {[["bolt", d.fastest] as const, ["clock", d.longest] as const].map(([e, x]) => x ? (
                  <Pressable key={e} onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(x.id) } })} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}><Text variant="bodyBold" color={INK} style={{ textDecorationLine: "underline" }}>{e} {x.title}</Text></Pressable>
                ) : null)}
              </>
            ) : null}
            {d.books.length ? (
              <>
                <Head>{t("옛 요리책에 실린 것")}</Head>
                {d.books.map((b) => (
                  <Pressable key={b.code} onPress={() => router.push({ pathname: "/time-travel/[code]", params: { code: b.code } })} accessibilityRole="button" style={[styles.book, styles.white]}>
                    <Text variant="bodyBold" color={INK}>{bookYear(b)}</Text><Text variant="caption" color={INK} numberOfLines={1} style={{ flex: 1 }}>{b.title}</Text><Text variant="bodyBold" color={INK}>{t("{n}개", { n: num(b.count) })}</Text>
                  </Pressable>
                ))}
              </>
            ) : null}
            <SecondaryButton label={t("찾기에서 더 자세히 거르기")} onPress={() => router.navigate({ pathname: "/search", params: { country: code } })} />
          </>
        )}
      </View>
      {d ? <Dishes key={`${code}:${region ?? ""}:${key}`} code={code} region={region} filter={filter} onDish={onDish} onAll={() => onRegion(undefined)} /> : null}
    </View>
  );
}

export function Tag({ label, dark, onPress }: { label: string; dark?: boolean; onPress?: () => void }) {
  return <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? "button" : "text"} accessibilityState={onPress ? { selected: !!dark } : undefined} style={[styles.tag, onPress && styles.tagTap, { backgroundColor: dark ? "#fff5d9" : onPress ? "#fff" : "#f7f6f4" }, onPress && dark && { borderColor: "#f7be2b" }]}><Text variant="caption" color={INK}>{label}</Text></Pressable>;
}

function Dishes({ code, region, filter, onDish, onAll }: { code: string; region?: string; filter: MapFilter; onDish: (r: RecipeCard) => void; onAll: () => void }) {
  const q = useAsync(() => api.worldMap.recipes(code, { ...filter, region, size: 20 }), []);
  const [more, setMore] = useState<RecipeCard[]>([]), [page, setPage] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null);
  const items = [...(q.data?.items ?? []), ...more], total = q.data?.total ?? 0;
  async function next() {
    setBusy(true); setErr(null);
    try { const p = await api.worldMap.recipes(code, { ...filter, region, page: page + 1, size: 20 }); setMore((m) => [...m, ...p.items]); setPage(page + 1); } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  return (
    <View style={{ paddingHorizontal: 20, paddingVertical: 22, gap: 8 }}>
      <Text variant="h2">{region ? regionLabel(region) : countryName[code] ?? code} {q.data ? t("레시피 {n}개", { n: num(total) }) : ""}</Text>
      {region ? <TextButton label={t("나라 전체 보기")} onPress={onAll} /> : null}
      {q.error && !q.data ? <ErrorState compact error={q.error} onRetry={q.reload} /> : !q.data ? <Skeleton height={180} /> : items.map((r) => (
        <Pressable key={r.id} onPress={() => onDish(r)} accessibilityRole="button" style={styles.row}>
          <Cover uri={r.coverUrl} category={r.category} dish={r} rounded={14} emojiSize={22} style={{ width: 56, height: 56 }} />
          <View style={{ flex: 1 }}><Text variant="bodyBold" numberOfLines={2}>{r.title}</Text>
            <Text variant="caption" numberOfLines={1}>{[minutesLabel(r.minutes), t("재료 {n}가지", { n: r.totalIngredients }), r.region && regionLabel(r.region)].filter(Boolean).join(", ")}</Text></View>
        </Pressable>
      ))}
      {err ? <ErrorState compact error={err} onRetry={() => void next()} /> : items.length < total ? <PrimaryButton loading={busy} label={t("더 보기 ({n}개 남음)", { n: num(total - items.length) })} onPress={() => void next()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: CREAM, marginHorizontal: 20, borderWidth: 1, borderColor: "#eceae6", borderRadius: 22, padding: 18, gap: 10 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginRight: -12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { flexBasis: "47%", flexGrow: 1, backgroundColor: "#f7f6f4", borderRadius: 17, paddingHorizontal: 15, paddingVertical: 13 },
  bar: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, paddingHorizontal: 4 },
  white: { backgroundColor: "#f7f6f4" },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: "#f7f6f4", overflow: "hidden" },
  tag: { minHeight: 30, borderRadius: 10, paddingHorizontal: 11, justifyContent: "center" },
  tagTap: { minHeight: 42, borderRadius: 14, borderWidth: 1, borderColor: "#eceae6", paddingHorizontal: 13 },
  book: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 76, borderWidth: 1, borderColor: "#eceae6", borderRadius: 20, paddingVertical: 8, paddingLeft: 10, paddingRight: 16 },
});
