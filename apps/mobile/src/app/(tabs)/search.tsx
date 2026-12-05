import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { countryName, won, type Allergen, type Course, type Diet, type RecipeQuery, type RecipeQueryV3 } from "@sotdam/shared";
import { api } from "@/lib/api";
import { usePantry } from "@/lib/offline";
import { ALLERGENS, allergenLabel, COURSES, courseLabel, DIETS, dietLabel } from "@/lib/labels";
import { usePrefs } from "@/lib/prefs";
import { PrimaryButton, TextButton } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Sheet } from "@/ui/Sheet";
import { ScrollView } from "react-native";
import { isAd, visibleCards, withAd, type FeedItem } from "@/lib/recipes";
import { useIsAdult, useIsPaid } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { Chip } from "@/ui/Chip";
import { CardGrid } from "@/ui/CardGrid";
import { AdCardView, RecipeCardView } from "@/ui/RecipeCardView";
import { TAB_BAR_SPACE } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState, OfflineBanner } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, radius, size, space, usePalette } from "@/ui/theme";

type Mode = "have" | "country" | "time" | null;
const TIMES = [15, 30, 60];

export default function Search() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const paid = useIsPaid();
  const adult = useIsAdult();
  const pantry = usePantry();
  const params = useLocalSearchParams<{ q?: string; mode?: string; focus?: string }>();
  const [text, setText] = useState("");
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  // 홈 입력창에서 넘어오면 그 말로 바로 찾는다
  useEffect(() => {
    if (params.q !== undefined) {
      setText(params.q);
      setQ(params.q.trim());
    }
    if (params.mode === "have" || params.mode === "country" || params.mode === "time") setMode(params.mode);
    if (params.focus) setTimeout(() => inputRef.current?.focus(), 250);
  }, [params.q, params.mode, params.focus]);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>(null);
  const [country, setCountry] = useState<string>();
  const [maxMinutes, setMaxMinutes] = useState<number>();
  // 자세한 조건(빼고 싶은 재료 · 식단 · 알레르기 · 1인분 재료비 · 코스 · 인원)
  const [filters, setFilters] = useState<RecipeQueryV3>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const avoid = usePrefs((s) => s.avoidIngredients);
  const filterCount =
    (filters.exclude?.length ?? 0) + (filters.diets?.length ?? 0) + (filters.allergenFree?.length ?? 0) + (filters.maxCostKrw ? 1 : 0) + (filters.course ? 1 : 0) + (filters.servings ? 1 : 0);

  // 입력이 멈추면 검색(초성 검색은 API가 처리)
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);

  const query: (RecipeQuery & RecipeQueryV3) | null = useMemo(() => {
    const base: RecipeQuery & RecipeQueryV3 = { q: q || undefined, size: 30, ...filters };
    if (mode === "have") return pantry.length ? { ...base, have: pantry } : null;
    if (mode === "country") return country ? { ...base, country } : q ? base : null;
    if (mode === "time") return maxMinutes ? { ...base, maxMinutes } : q ? base : null;
    return q || filterCount ? base : null;
  }, [q, mode, pantry, country, maxMinutes, filters, filterCount]);

  const res = useAsync(
    async () => {
      const [page, ad] = await Promise.all([
        api.recipes.search(query!),
        paid ? Promise.resolve(null) : api.ads.serve("SEARCH_TOP").catch(() => null),
      ]);
      return withAd(page.items, ad, paid);
    },
    [JSON.stringify(query), paid],
    !!query,
  );
  const items = useMemo(() => (res.data ? visibleCards(res.data, adult, paid) : []), [res.data, adult, paid]);
  const realCount = items.filter((i) => !isAd(i)).length;

  // 0건이면 비슷한 레시피 3개: 검색어가 있으면 /recipes/suggest, 아니면 인기순
  const similar = useAsync(
    () =>
      q
        ? api.recipes.suggest(q, 3)
        : api.recipes.list({ sort: "POPULAR", size: 6, country: mode === "country" ? country : undefined }).then((r) => r.items),
    [q, country, mode],
    !!query && !res.loading && !res.error && realCount === 0,
  );

  const renderItem = useCallback(
    ({ item }: { item: FeedItem }) => <View style={styles.cell}>{isAd(item) ? <AdCardView ad={item} /> : <RecipeCardView r={item} />}</View>,
    [],
  );

  const header = (
    <View style={{ gap: space.blockLg, paddingBottom: 16, paddingHorizontal: 6 }}>
      <Text variant="title" accessibilityRole="header" style={{ paddingTop: 8 }}>
        찾기
      </Text>
      <View style={[styles.search, { borderColor: p.line, borderWidth: 1 }]}>
        <Ionicons name="search" size={20} color={p.muted} />
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={setText}
          placeholder="요리 이름, 재료, 초성(ㄱㅊㅂㅇㅂ)"
          placeholderTextColor={p.muted}
          returnKeyType="search"
          onSubmitEditing={() => setQ(text.trim())}
          style={[styles.input, { color: p.text }]}
          accessibilityLabel="레시피 검색"
          clearButtonMode="while-editing"
        />
      </View>
      <View style={styles.tiles}>
        <BigTile icon="basket-outline" label="가진 재료로" on={mode === "have"} onPress={() => setMode(mode === "have" ? null : "have")} />
        <BigTile icon="earth-outline" label="나라로" on={mode === "country"} onPress={() => setMode(mode === "country" ? null : "country")} />
        <BigTile icon="time-outline" label="시간으로" on={mode === "time"} onPress={() => setMode(mode === "time" ? null : "time")} />
      </View>
      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setFilterOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={filterCount ? `자세한 조건, ${filterCount}개 고름` : "자세한 조건"}
          style={[styles.filterBtn, { borderColor: filterCount ? p.text : p.line }]}
        >
          <Ionicons name="options-outline" size={18} color={p.text} />
          <Text variant="bodyBold">자세한 조건{filterCount ? ` ${filterCount}` : ""}</Text>
        </Pressable>
        {filterCount ? <TextButton label="조건 지우기" onPress={() => setFilters({})} /> : null}
      </View>
      {filterCount ? (
        <Text variant="caption" color={p.muted}>
          {[
            filters.exclude?.length ? `${filters.exclude.join("·")} 빼고` : "",
            ...(filters.diets ?? []).map((d) => dietLabel[d]),
            filters.allergenFree?.length ? `${filters.allergenFree.map((a) => allergenLabel[a]).join("·")} 없이` : "",
            filters.maxCostKrw ? `1인분 ${won(filters.maxCostKrw)} 이하` : "",
            filters.course ? courseLabel[filters.course] : "",
            filters.servings ? `${filters.servings}인분 기준` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      ) : null}
      {mode === "have" && pantry.length === 0 ? (
        <EmptyState icon="basket-outline" title="가진 재료가 아직 없어요" body="'내 주방'에서 가진 재료를 눌러 두면 그걸로 찾아 줘요." />
      ) : null}
      {mode === "have" && pantry.length > 0 ? (
        <Text variant="body" color={p.muted}>
          {pantry.slice(0, 6).join(", ")}
          {pantry.length > 6 ? ` 외 ${pantry.length - 6}개` : ""}로 찾아요
        </Text>
      ) : null}
      {mode === "country" ? (
        <View style={styles.wrap}>
          {Object.keys(countryName).map((c) => (
            <Chip key={c} label={countryName[c]} selected={country === c} onPress={() => setCountry(country === c ? undefined : c)} />
          ))}
        </View>
      ) : null}
      {mode === "time" ? (
        <View style={styles.wrap}>
          {TIMES.map((t) => (
            <Chip key={t} label={t === 60 ? "1시간 안" : `${t}분 안`} selected={maxMinutes === t} onPress={() => setMaxMinutes(maxMinutes === t ? undefined : t)} />
          ))}
        </View>
      ) : null}
      {query && res.loading ? <CardGridSkeleton count={4} /> : null}
      {query && res.error ? <ErrorState error={res.error} onRetry={res.reload} /> : null}
      {query && !res.loading && !res.error && realCount === 0 ? (
        <View style={{ gap: 12 }}>
          <EmptyState icon="search-outline" title="딱 맞는 레시피가 없어요" body="대신 비슷한 레시피 3개를 골라 봤어요." />
          {similar.data ? <CardGrid items={visibleCards(similar.data, adult, true).slice(0, 3)} /> : similar.loading ? <CardGridSkeleton count={2} /> : null}
        </View>
      ) : null}
      {!query ? (
        <Text variant="body" color={p.muted}>
          이름을 쓰거나, 위 세 가지 중 하나로 찾아보세요.
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <OfflineBanner />
      <FlashList
        data={query && !res.loading && !res.error && realCount > 0 ? items : []}
        renderItem={renderItem}
        numColumns={2}
        keyExtractor={(it) => (isAd(it) ? `ad-${it.impressionId}` : String(it.id))}
        getItemType={(it) => (isAd(it) ? "ad" : "recipe")}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: space.screenX - 6, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
      <FilterSheet visible={filterOpen} value={filters} avoid={avoid} onClose={() => setFilterOpen(false)} onApply={(f) => (setFilters(f), setFilterOpen(false))} />
    </View>
  );
}

const COSTS = [3000, 5000, 8000, 12000];
const SERVINGS = [1, 2, 3, 4, 6];
const toggle = <T,>(l: T[] | undefined, v: T) => {
  const n = (l ?? []).includes(v) ? (l ?? []).filter((x) => x !== v) : [...(l ?? []), v];
  return n.length ? n : undefined;
};

function FilterSheet({ visible, value, avoid, onClose, onApply }: { visible: boolean; value: RecipeQueryV3; avoid: string[]; onClose: () => void; onApply: (f: RecipeQueryV3) => void }) {
  const p = usePalette();
  const [f, setF] = useState<RecipeQueryV3>(value);
  const [ex, setEx] = useState("");
  useEffect(() => {
    if (visible) setF(value);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const addEx = (n: string) => {
    const v = n.trim();
    if (v && !(f.exclude ?? []).includes(v)) setF({ ...f, exclude: [...(f.exclude ?? []), v] });
    setEx("");
  };
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">자세한 조건</Text>
      <ScrollView style={{ maxHeight: 480 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
        <Text variant="bodyBold">빼고 싶은 재료</Text>
        <Field placeholder="예: 오이" value={ex} onChangeText={setEx} onSubmitEditing={() => addEx(ex)} returnKeyType="done" accessibilityLabel="빼고 싶은 재료" />
        <View style={styles.wrap}>
          {(f.exclude ?? []).map((n) => (
            <Chip key={n} label={`${n} ✕`} selected onPress={() => setF({ ...f, exclude: toggle(f.exclude, n) })} />
          ))}
          {avoid
            .filter((n) => !(f.exclude ?? []).includes(n))
            .map((n) => (
              <Chip key={n} label={`+ ${n}`} onPress={() => addEx(n)} />
            ))}
        </View>
        <Text variant="bodyBold">식단</Text>
        <View style={styles.wrap}>
          {DIETS.map((d) => (
            <Chip key={d} label={dietLabel[d as Diet]} check selected={!!f.diets?.includes(d)} onPress={() => setF({ ...f, diets: toggle(f.diets, d) })} />
          ))}
        </View>
        <Text variant="bodyBold">알레르기 재료 없이</Text>
        <View style={styles.wrap}>
          {ALLERGENS.map((a) => (
            <Chip key={a} label={allergenLabel[a as Allergen]} check selected={!!f.allergenFree?.includes(a)} onPress={() => setF({ ...f, allergenFree: toggle(f.allergenFree, a) })} />
          ))}
        </View>
        <Text variant="caption" color={p.muted}>
          알레르기 표시는 레시피 재료로 추정한 거예요. 실제 제품의 원재료 표시를 꼭 확인해 주세요.
        </Text>
        <Text variant="bodyBold">1인분 재료비 (추정)</Text>
        <View style={styles.wrap}>
          {COSTS.map((c) => (
            <Chip key={c} label={`${won(c)} 이하`} selected={f.maxCostKrw === c} onPress={() => setF({ ...f, maxCostKrw: f.maxCostKrw === c ? undefined : c })} />
          ))}
        </View>
        <Text variant="bodyBold">코스</Text>
        <View style={styles.wrap}>
          {COURSES.map((c) => (
            <Chip key={c} label={courseLabel[c as Course]} selected={f.course === c} onPress={() => setF({ ...f, course: f.course === c ? undefined : c })} />
          ))}
        </View>
        <Text variant="bodyBold">몇 명이 먹나요</Text>
        <View style={styles.wrap}>
          {SERVINGS.map((n) => (
            <Chip key={n} label={`${n}명`} selected={f.servings === n} onPress={() => setF({ ...f, servings: f.servings === n ? undefined : n })} />
          ))}
        </View>
      </ScrollView>
      <PrimaryButton label="이 조건으로 찾기" onPress={() => onApply(f)} />
    </Sheet>
  );
}

function BigTile({ icon, label, on, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; on: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.tile, on ? { backgroundColor: p.primaryBg, borderColor: p.primaryBg, borderWidth: 1 } : { borderColor: p.line, borderWidth: 1 }, { opacity: pressed ? 0.85 : 1 }]}
    >
      <Ionicons name={icon} size={28} color={on ? p.primaryText : p.text} />
      <Text variant="bodyBold" color={on ? p.primaryText : p.text} center>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: size.buttonH, borderRadius: radius.button, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18 },
  input: { flex: 1, fontSize: 16, fontFamily: fonts.regular, minHeight: size.touchMin },
  tiles: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, minHeight: 96, borderRadius: radius.card, alignItems: "center", justifyContent: "center", gap: 6, padding: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { flex: 1, paddingHorizontal: 6, paddingBottom: 18 },
  filterRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  filterBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: 16, minHeight: size.touchMin },
});
