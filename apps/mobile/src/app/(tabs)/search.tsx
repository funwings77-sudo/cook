import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { continentEmoji, continentLabel, countryName, intlLocale, NO_REGION, parseCountries, wholeContinent, regionLabel, won, type RecipeCard, type Allergen, type Course, type Diet, type RecipeQuery, type RecipeQueryV3, type RecipeTheme, t, localized, themeLabel, themeEmoji } from "@sotdam/shared";
import { api } from "@/lib/api";
import { usePantry } from "@/lib/offline";
import { ALLERGENS, allergenLabel, COOKING_METHODS, cookingMethodLabel, COURSES, courseLabel, DIETS, dietLabel } from "@/lib/labels";
import { usePrefs } from "@/lib/prefs";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Sheet } from "@/ui/Sheet";
import { ScrollView } from "react-native";
import { isAd, visibleCards, withAd, type FeedItem } from "@/lib/recipes";
import { useIsAdult, useIsPaid } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { Chip } from "@/ui/Chip";
import { CountryRegionSheet, flagEmoji } from "@/features/CountryRegionSheet";
import { SearchSuggest } from "@/features/SearchSuggest";
import { CardGrid } from "@/ui/CardGrid";
import { AdCardView, AdRowView, RecipeCardView, RecipeRowView } from "@/ui/RecipeCardView";
import { readJson, writeJson } from "@/lib/storage";
import { useScrollTop } from "@/ui/ScrollTop";
import { TAB_BAR_SPACE } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState, OfflineBanner } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, glass, press, r5, size, skyBg, space, usePalette } from "@/ui/theme";
import { Headline, TopBar } from "@/ui/V5";

type Mode = "have" | "country" | "time" | "theme" | null;
const TIMES = [15, 30, 60];
/** 자세한 조건: v3 거르기 + 정렬(v6 열량 낮은 순) */
type Filters = RecipeQueryV3 & { sort?: RecipeQuery["sort"] };
const sourceLabel = localized({ PUBLIC: "공개 레시피", CREATOR: "크리에이터" } as const);

export default function Search() {
  const p = usePalette();
  const top = useScrollTop();
  const insets = useSafeAreaInsets();
  // 결과 보기: 목록 줄(기본, DESIGN.md 14.2) 또는 2열 카드. 고른 것은 기기에 기억한다
  const [layout, setLayout] = useState<"list" | "grid">("list");
  useEffect(() => { void readJson<"list" | "grid">(LAYOUT_KEY, "list").then(setLayout); }, []);
  const chooseLayout = useCallback((l: "list" | "grid") => { setLayout(l); void writeJson(LAYOUT_KEY, l); }, []);
  const paid = useIsPaid();
  const adult = useIsAdult();
  const pantry = usePantry();
  const params = useLocalSearchParams<{ q?: string; mode?: string; focus?: string; country?: string; region?: string; theme?: string }>();
  const [text, setText] = useState("");
  // 검색 모드(자동완성 화면)
  const [suggestOpen, setSuggestOpen] = useState(false);
  // 홈 입력창에서 넘어오면 그 말로 바로 찾는다
  useEffect(() => {
    if (params.q !== undefined) {
      setText(params.q);
      setQ(params.q.trim());
    }
    if (params.mode === "have" || params.mode === "country" || params.mode === "time" || params.mode === "theme") setMode(params.mode);
    if (params.focus) setSuggestOpen(true);
    // 레시피 화면의 지역 칩에서 넘어오면 그 나라·지역으로
    if (params.country) setCountry(params.country);
    if (params.region) setFilters((f) => ({ ...f, region: params.region }));
    if (params.theme) setTheme(params.theme as RecipeTheme);
  }, [params.q, params.mode, params.focus, params.country, params.region, params.theme]);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>(null);
  const [country, setCountry] = useState<string>();
  const [maxMinutes, setMaxMinutes] = useState<number>();
  const [theme, setTheme] = useState<RecipeTheme>();
  // 자세한 조건(빼고 싶은 재료 · 식단 · 알레르기 · 1인분 재료비 · 코스 · 인원)
  const [filters, setFilters] = useState<Filters>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const avoid = usePrefs((s) => s.avoidIngredients);
  const filterCount =
    (filters.exclude?.length ?? 0) + (filters.diets?.length ?? 0) + (filters.allergenFree?.length ?? 0) + (filters.maxCostKrw ? 1 : 0) + (filters.course ? 1 : 0) + (filters.servings ? 1 : 0) +
    (filters.region ? 1 : 0) + (filters.sponsored === false ? 1 : 0) +
    (filters.cookingMethod ? 1 : 0) + (filters.maxKcal ? 1 : 0) + (filters.source ? 1 : 0) + (filters.stepPhotos ? 1 : 0) + (filters.sort === "KCAL_ASC" ? 1 : 0);
  // 나라를 고르면 그 나라의 향토 지역(레시피 수와 함께)
  // 지역은 쉼표로 여러 곳(같은 나라 안)
  const regionList = filters.region ? filters.region.split(",").filter(Boolean) : [];
  const [regionSheet, setRegionSheet] = useState(false);
  const countries = useAsync(() => api.recipes.countries(), [], mode === "country" || regionSheet);
  // 레시피가 있는 나라만, 많은 순(못 받으면 원래 순서로 다)
  const countryList = countries.data ? countries.data.filter((x) => x.count > 0 && (countryName[x.country] || x.country === "ZZ")).sort((a, b) => Number(a.country === "ZZ") - Number(b.country === "ZZ")) : Object.keys(countryName).map((c) => ({ country: c, count: -1 }));
  // 테마별(향토요리·정밀 레시피…) 레시피 수
  const themes = useAsync(() => api.recipes.themes(), [], mode === "theme");

  // 입력이 멈추면 검색(초성 검색은 API가 처리)
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);

  const picked = parseCountries(country); // 나라는 여러 개(쉼표)
  const whole = countries.data ? wholeContinent(picked, countryList.map((x) => x.country)) : null;
  const nameOf = (c: string) => countryName[c] ?? t("기타");
  const placeName = whole ? continentLabel[whole] : picked.length > 1 ? t("{first} 외 {n}곳", { first: nameOf(picked[0]), n: picked.length - 1 }) : picked.length ? nameOf(picked[0]) : "";
  // 고른 나라 · 지역 요약 칩(누르면 지운다)
  const placeChip = country ? (
            <Chip
              emoji={whole ? continentEmoji[whole] : flagEmoji(picked[0] ?? "")}
              label={`${placeName}${regionList.length ? ` · ${regionList.length > 1 ? t("{first} 외 {n}곳", { first: regionLabel(regionList[0]), n: regionList.length - 1 }) : regionLabel(regionList[0])}` : ""}`}
              trailing="close"
              accessibilityLabel={t("나라·지역 필터 지우기")}
              selected
              onPress={() => { setCountry(undefined); setFilters((f) => ({ ...f, region: undefined })); }}
            />
  ) : null;

  const query: (RecipeQuery & RecipeQueryV3) | null = useMemo(() => {
    // 나라 · 지역은 결과 머리글의 거르기로도 고르므로 어느 찾기 방식에서든 들어간다
    const base: RecipeQuery & RecipeQueryV3 = { q: q || undefined, size: 30, ...filters, country };
    if (mode === "have") return pantry.length ? { ...base, have: pantry } : null;
    if (mode === "country") return base; // 전체: 모든 나라
    if (mode === "time") return maxMinutes ? { ...base, maxMinutes } : q || country ? base : null;
    if (mode === "theme") return theme ? { ...base, theme } : q || country ? base : null;
    return q || filterCount || country ? base : null;
  }, [q, mode, pantry, country, maxMinutes, theme, filters, filterCount]);

  const res = useAsync(
    async () => {
      const [page, ad] = await Promise.all([
        api.recipes.search(query!),
        paid ? Promise.resolve(null) : api.ads.serve("SEARCH_TOP").catch(() => null),
      ]);
      return { feed: withAd(page.items, ad, paid), total: page.total };
    },
    [JSON.stringify(query), paid],
    !!query,
  );
  // 더 보기(끝까지 내리면 다음 쪽): 조건이 바뀌면(qKey) 버린다 — 찾은 수와 볼 수 있는 수가 맞게
  const qKey = JSON.stringify(query);
  const [extra, setExtra] = useState<{ key: string; items: RecipeCard[]; page: number; done?: boolean }>({ key: "", items: [], page: 0 });
  const [moreBusy, setMoreBusy] = useState(false);
  const moreRef = useRef(false);
  const extraItems = extra.key === qKey ? extra.items : [];
  const loaded = (res.data?.feed.filter((i) => !isAd(i)).length ?? 0) + extraItems.length;
  const canMore = !!res.data && !res.loading && loaded < res.data.total && !(extra.key === qKey && extra.done);
  const loadMore = useCallback(async () => {
    if (!query || !canMore || moreRef.current) return;
    moreRef.current = true;
    setMoreBusy(true);
    const page = (extra.key === qKey ? extra.page : 0) + 1;
    try {
      const r = await api.recipes.search({ ...query, page });
      setExtra((e) => ({ key: qKey, items: [...(e.key === qKey ? e.items : []), ...r.items], page, done: r.items.length === 0 }));
    } catch {
      /* 다음에 다시 내리면 또 시도 */
    } finally {
      moreRef.current = false;
      setMoreBusy(false);
    }
  }, [query, qKey, canMore, extra]);
  const items = useMemo(() => {
    if (!res.data) return [];
    const seen = new Set(res.data.feed.filter((i) => !isAd(i)).map((i) => (i as RecipeCard).id));
    const all: FeedItem[] = [...res.data.feed, ...extraItems.filter((x) => !seen.has(x.id))];
    return visibleCards(all, adult, paid).filter((it) => isAd(it) || filters.sponsored !== false || !it.sponsor);
  }, [res.data, extraItems, adult, paid, filters.sponsored]);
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
    ({ item }: { item: FeedItem }) =>
      layout === "list"
        ? <View style={styles.listCell}>{isAd(item) ? <AdRowView ad={item} /> : <RecipeRowView r={item} />}</View>
        : <View style={styles.cell}>{isAd(item) ? <AdCardView ad={item} /> : <RecipeCardView r={item} />}</View>,
    [layout],
  );
  const hasResults = !!query && !res.loading && !res.error && realCount > 0;

  const header = (
    <View style={{ gap: space.blockLg, paddingBottom: 16, paddingHorizontal: 6 }}>
      <TopBar title={t("찾기")} />
      <Headline strong={t("무엇을 찾아볼까요?")} />
      {/* 누르면 '검색 모드'(자동완성 · 최근 검색어 · 인기 검색어)가 화면 전체로 열린다 */}
      <View style={[styles.search, glass(p)]}>
        <Pressable
          onPress={() => setSuggestOpen(true)}
          accessibilityRole="search"
          accessibilityLabel={text ? t("레시피 검색, 지금 검색어 {q}", { q: text }) : t("레시피 검색")}
          accessibilityHint={t("누르면 자동완성과 최근 검색어가 열려요")}
          style={styles.searchField}
        >
          <Ionicons name="search" size={20} color={p.muted} />
          <Text variant="body" color={text ? p.text : p.muted} numberOfLines={1} style={{ flex: 1 }}>
            {text || t("레시피나 재료를 검색하세요")}
          </Text>
        </Pressable>
        {text ? (
          <Pressable onPress={() => { setText(""); setQ(""); }} accessibilityRole="button" accessibilityLabel={t("지우기")} hitSlop={6} style={styles.searchBtn}>
            <Ionicons name="close-circle" size={20} color={p.faint} />
          </Pressable>
        ) : null}
      </View>
      <Pressable
        onPress={() => router.push("/ai")}
        accessibilityRole="button"
        accessibilityLabel={t("AI에게 물어보기. 가진 재료·보관법·대체 재료를 물어봐요")}
        style={({ pressed }) => [styles.aiCard, glass(p), { opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={[styles.aiIcon, { backgroundColor: p.accentSoft, borderColor: p.gold }]}>
          <Text style={{ color: p.gold, fontSize: 18, lineHeight: 22 }}>✦</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="bodyBold">{t("AI에게 물어보기")}</Text>
          <Text variant="caption" color={p.muted} numberOfLines={1}>
            {t("가진 재료·보관법·대체 재료를 물어봐요")}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={p.muted} />
      </Pressable>
      <View style={styles.tiles}>
        <BigTile icon="snow-outline" label={t("가진 재료로")} on={false} onPress={() => router.navigate("/fridge")} />
        <BigTile icon="earth-outline" label={t("나라로")} on={mode === "country"} onPress={() => setMode(mode === "country" ? null : "country")} />
        <BigTile icon="time-outline" label={t("시간으로")} on={mode === "time"} onPress={() => setMode(mode === "time" ? null : "time")} />
        <BigTile icon="pricetags-outline" label={t("테마로")} on={mode === "theme"} onPress={() => setMode(mode === "theme" ? null : "theme")} />
      </View>
      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setFilterOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={filterCount ? t("자세한 조건, {n}개 고름", { n: filterCount }) : t("자세한 조건")}
          style={[styles.filterBtn, glass(p), filterCount ? { borderColor: p.text } : null]}
        >
          <Ionicons name="options-outline" size={18} color={p.text} />
          <Text variant="bodyBold">{t("자세한 조건")}{filterCount ? ` ${filterCount}` : ""}</Text>
        </Pressable>
        <Chip emoji="📷" label={t("단계 사진 있는 요리")} selected={!!filters.stepPhotos} onPress={() => setFilters((f) => ({ ...f, stepPhotos: f.stepPhotos ? undefined : true }))} />
        {filterCount ? <TextButton label={t("조건 지우기")} onPress={() => setFilters({})} /> : null}
      </View>
      {filterCount ? (
        <Text variant="caption" color={p.muted}>
          {[
            filters.exclude?.length ? t("{items} 빼고", { items: filters.exclude.join("·") }) : "",
            ...(filters.diets ?? []).map((d) => dietLabel[d]),
            filters.allergenFree?.length ? t("{items} 없이", { items: filters.allergenFree.map((a) => allergenLabel[a]).join("·") }) : "",
            filters.maxCostKrw ? t("1인분 {amount} 이하", { amount: won(filters.maxCostKrw) }) : "",
            filters.course ? courseLabel[filters.course] : "",
            filters.cookingMethod ? cookingMethodLabel[filters.cookingMethod] : "",
            filters.maxKcal ? t("1인분 {n}kcal 이하", { n: filters.maxKcal }) : "",
            filters.source ? t("{source}만", { source: sourceLabel[filters.source] }) : "",
            filters.stepPhotos ? t("단계 사진 있는 요리") : "",
            filters.sort === "KCAL_ASC" ? t("열량 낮은 순") : "",
            filters.servings ? t("{n}인분 기준", { n: filters.servings }) : "",
            filters.region === NO_REGION ? regionLabel(NO_REGION) : filters.region ? t("{region} 향토", { region: regionList.map(regionLabel).join(", ") }) : "",
            filters.sponsored === false ? t("협찬 레시피 빼고") : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      ) : null}
      {mode === "have" && pantry.length === 0 ? (
        <EmptyState icon="basket-outline" title={t("가진 재료가 아직 없어요")} body={t("'내 주방'에서 가진 재료를 눌러 두면 그걸로 찾아 줘요.")} />
      ) : null}
      {mode === "have" ? (
        <SecondaryButton label={t("지금 만들 수 있는 요리 자세히 보기")} icon="basket-outline" onPress={() => router.navigate("/fridge")} />
      ) : null}
      {mode === "have" && pantry.length > 0 ? (
        <Text variant="body" color={p.muted}>
          {pantry.length > 6 ? t("{items} 외 {n}개로 찾아요", { items: pantry.slice(0, 6).join(", "), n: pantry.length - 6 }) : t("{items}로 찾아요", { items: pantry.slice(0, 6).join(", ") })}
        </Text>
      ) : null}
      {mode === "country" ? (
        <View style={styles.wrap}>
          <Chip
            label={countries.data ? `${t("전체")} ${countries.data.reduce((n, x) => n + x.count, 0).toLocaleString(intlLocale())}` : t("전체")}
            selected={!country}
            onPress={() => { setCountry(undefined); setFilters((f) => ({ ...f, region: undefined })); }}
          />
          {/* 나라 · 지역 거르기: 바텀시트에서 대륙 → 나라 여러 개(나라가 하나면 지역도) */}
          <Chip icon="options-outline" label={t("나라·지역")} onPress={() => setRegionSheet(true)} />
          {placeChip}
        </View>
      ) : null}
      <CountryRegionSheet
        visible={regionSheet}
        onClose={() => setRegionSheet(false)}
        countries={countryList}
        total={countries.data ? countries.data.reduce((n, x) => n + x.count, 0) : null}
        picked={picked}
        regions={regionList}
        onApply={(cs, rs) => { setCountry(cs.length ? cs.join(",") : undefined); setFilters((f) => ({ ...f, region: rs.length ? rs.join(",") : undefined })); }}
      />
      {mode === "theme" && themes.data?.length ? (
        <View style={styles.wrap}>
          {themes.data.map((x) => (
            <Chip key={x.theme} emoji={themeEmoji[x.theme]} label={`${themeLabel[x.theme]} ${x.count}`} selected={theme === x.theme} onPress={() => setTheme(theme === x.theme ? undefined : x.theme)} />
          ))}
        </View>
      ) : null}
      {mode === "time" ? (
        <View style={styles.wrap}>
          {TIMES.map((m) => (
            <Chip key={m} label={m === 60 ? t("1시간 안") : t("{n}분 안", { n: m })} selected={maxMinutes === m} onPress={() => setMaxMinutes(maxMinutes === m ? undefined : m)} />
          ))}
        </View>
      ) : null}
      {query && res.loading ? <CardGridSkeleton count={4} /> : null}
      {query && res.error ? <ErrorState error={res.error} onRetry={res.reload} /> : null}
      {query && !res.loading && !res.error && realCount === 0 ? (
        <View style={{ gap: 12 }}>
          <EmptyState icon="search-outline" title={t("딱 맞는 레시피가 없어요")} body={t("대신 비슷한 레시피 3개를 골라 봤어요.")} />
          {similar.data ? <CardGrid items={visibleCards(similar.data, adult, true).slice(0, 3)} /> : similar.loading ? <CardGridSkeleton count={2} /> : null}
        </View>
      ) : null}
      {hasResults && res.data ? (
        <View style={styles.resultHead}>
          <Text variant="body" color={p.muted} style={{ flex: 1 }}>
            {t("{n}개를 찾았어요", { n: res.data.total })}
          </Text>
          {(["list", "grid"] as const).map((l) => (
            <Pressable
              key={l}
              onPress={() => chooseLayout(l)}
              accessibilityRole="button"
              accessibilityState={{ selected: layout === l }}
              accessibilityLabel={l === "list" ? t("목록으로 보기") : t("카드로 보기")}
              hitSlop={4}
              style={({ pressed }) => [styles.layoutBtn, press(pressed, "icon")]}
            >
              <Ionicons name={l === "list" ? "list" : "grid-outline"} size={20} color={layout === l ? p.text : p.faint} />
            </Pressable>
          ))}
          {/* 나라 · 지역 거르기(어느 찾기 방식에서든) */}
          <Pressable
            onPress={() => setRegionSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={country ? `${t("나라·지역 고르기")}, ${placeName}${regionList.length ? ` · ${regionList.map(regionLabel).join(", ")}` : ""}` : t("나라·지역 고르기")}
            hitSlop={4}
            style={({ pressed }) => [styles.layoutBtn, press(pressed, "icon")]}
          >
            <Ionicons name="options-outline" size={20} color={country ? p.gold : p.faint} />
            {country ? <View style={[styles.filterDot, { backgroundColor: p.gold }]} /> : null}
          </Pressable>
        </View>
      ) : null}
      {country && mode !== "country" ? <View style={styles.wrap}>{placeChip}</View> : null}
      {!query ? (
        <Text variant="body" color={p.muted}>
          {t("이름을 쓰거나, 위 세 가지 중 하나로 찾아보세요.")}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View style={[{ flex: 1, paddingTop: insets.top }, skyBg(p)]}>
      <OfflineBanner />
      <FlashList
        ref={top.ref}
        {...top.scrollProps}
        key={layout}
        data={hasResults ? items : []}
        renderItem={renderItem}
        numColumns={layout === "list" ? 1 : 2}
        ItemSeparatorComponent={layout === "list" ? () => <View style={[styles.sep, { backgroundColor: p.line }]} /> : undefined}
        keyExtractor={(it) => (isAd(it) ? `ad-${it.impressionId}` : String(it.id))}
        getItemType={(it) => (isAd(it) ? "ad" : "recipe")}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: space.screenX - 6, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        ListFooterComponent={
          query && res.data && realCount > 0 ? (
            <View style={{ alignItems: "center", paddingVertical: 20, gap: 6 }}>
              {moreBusy ? <ActivityIndicator color={p.primaryText} /> : null}
              <Text variant="caption" color={p.muted}>
                {t("{total}개 중 {n}개", { total: res.data.total, n: loaded })}{canMore ? ` · ${t("내리면 더 보여요")}` : ""}
              </Text>
            </View>
          ) : null
        }
      />
      {top.button(TAB_BAR_SPACE - 16 + insets.bottom)}
      {suggestOpen ? (
        <SearchSuggest
          text={text}
          setText={setText}
          onSearch={(term) => setQ(term)}
          onBrowse={(b) => {
            // 둘러보기: 테마는 '테마로', 음식 종류 · 조리법은 자세한 조건으로
            if (b.kind === "theme") { setMode("theme"); setTheme(b.value as RecipeTheme); }
            else if (b.kind === "course") setFilters((f) => ({ ...f, course: b.value }));
            else setFilters((f) => ({ ...f, cookingMethod: b.value }));
          }}
          onClose={() => setSuggestOpen(false)}
        />
      ) : null}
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

const KCALS = [300, 500, 700];

function FilterSheet({ visible, value, avoid, onClose, onApply }: { visible: boolean; value: Filters; avoid: string[]; onClose: () => void; onApply: (f: Filters) => void }) {
  const p = usePalette();
  const [f, setF] = useState<Filters>(value);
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
      <Text variant="h2">{t("자세한 조건")}</Text>
      <ScrollView style={{ maxHeight: 480 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
        <Text variant="bodyBold">{t("빼고 싶은 재료")}</Text>
        <Field placeholder={t("예: 오이")} value={ex} onChangeText={setEx} onSubmitEditing={() => addEx(ex)} returnKeyType="done" accessibilityLabel={t("빼고 싶은 재료")} />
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
        <Text variant="bodyBold">{t("식단")}</Text>
        <View style={styles.wrap}>
          {DIETS.map((d) => (
            <Chip key={d} label={dietLabel[d as Diet]} check selected={!!f.diets?.includes(d)} onPress={() => setF({ ...f, diets: toggle(f.diets, d) })} />
          ))}
        </View>
        <Text variant="bodyBold">{t("알레르기 재료 없이")}</Text>
        <View style={styles.wrap}>
          {ALLERGENS.map((a) => (
            <Chip key={a} label={allergenLabel[a as Allergen]} check selected={!!f.allergenFree?.includes(a)} onPress={() => setF({ ...f, allergenFree: toggle(f.allergenFree, a) })} />
          ))}
        </View>
        <Text variant="caption" color={p.muted}>
          {t("알레르기 표시는 레시피 재료로 추정한 거예요. 실제 제품의 원재료 표시를 꼭 확인해 주세요.")}
        </Text>
        <Text variant="bodyBold">{t("1인분 재료비 (추정)")}</Text>
        <View style={styles.wrap}>
          {COSTS.map((c) => (
            <Chip key={c} label={t("{amount} 이하", { amount: won(c) })} selected={f.maxCostKrw === c} onPress={() => setF({ ...f, maxCostKrw: f.maxCostKrw === c ? undefined : c })} />
          ))}
        </View>
        <Text variant="bodyBold">{t("음식 종류")}</Text>
        <View style={styles.wrap}>
          {COURSES.map((c) => (
            <Chip key={c} label={courseLabel[c as Course]} selected={f.course === c} onPress={() => setF({ ...f, course: f.course === c ? undefined : c })} />
          ))}
        </View>
        <Text variant="bodyBold">{t("조리법")}</Text>
        <View style={styles.wrap}>
          {COOKING_METHODS.map((m) => (
            <Chip key={m} label={cookingMethodLabel[m]} selected={f.cookingMethod === m} onPress={() => setF({ ...f, cookingMethod: f.cookingMethod === m ? undefined : m })} />
          ))}
        </View>
        <Text variant="caption" color={p.muted}>
          {t("조리법은 공개 레시피에만 적혀 있어요. 고르면 크리에이터 레시피는 대부분 빠져요.")}
        </Text>
        <Text variant="bodyBold">{t("1인분 열량")}</Text>
        <View style={styles.wrap}>
          {KCALS.map((k) => (
            <Chip key={k} label={t("{n}kcal 이하", { n: k })} selected={f.maxKcal === k} onPress={() => setF({ ...f, maxKcal: f.maxKcal === k ? undefined : k })} />
          ))}
        </View>
        <Text variant="caption" color={p.muted}>
          {t("공식 열량이 있으면 그걸로, 없으면 재료로 추정한 열량으로 걸러요. 열량을 모르는 레시피는 빠져요.")}
        </Text>
        <Text variant="bodyBold">{t("출처")}</Text>
        <View style={styles.wrap}>
          <Chip label={t("전체")} selected={!f.source} onPress={() => setF({ ...f, source: undefined })} />
          {(["PUBLIC", "CREATOR"] as const).map((s) => (
            <Chip key={s} label={sourceLabel[s]} selected={f.source === s} onPress={() => setF({ ...f, source: s })} />
          ))}
        </View>
        <Text variant="bodyBold">{t("순서")}</Text>
        <View style={styles.wrap}>
          <Chip label={t("기본 순서")} selected={f.sort !== "KCAL_ASC"} onPress={() => setF({ ...f, sort: undefined })} />
          <Chip label={t("열량 낮은 순")} selected={f.sort === "KCAL_ASC"} onPress={() => setF({ ...f, sort: "KCAL_ASC" })} />
        </View>
        <Text variant="bodyBold">{t("몇 명이 먹나요")}</Text>
        <View style={styles.wrap}>
          {SERVINGS.map((n) => (
            <Chip key={n} label={t("{n}명", { n })} selected={f.servings === n} onPress={() => setF({ ...f, servings: f.servings === n ? undefined : n })} />
          ))}
        </View>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyBold">{t("협찬 레시피 빼기")}</Text>
            <Text variant="caption" color={p.muted}>{t("'광고 · 브랜드 협찬' 표시가 붙은 레시피를 결과에서 빼요.")}</Text>
          </View>
          <Switch
            value={f.sponsored === false}
            onValueChange={(v) => setF({ ...f, sponsored: v ? false : undefined })}
            accessibilityLabel={t("협찬 레시피 빼기")}
          />
        </View>
      </ScrollView>
      <PrimaryButton label={t("이 조건으로 찾기")} onPress={() => onApply(f)} />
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
      style={({ pressed }) => [styles.tile, on ? { backgroundColor: p.primaryBg, borderColor: p.primaryBg, borderWidth: 1 } : glass(p), { opacity: pressed ? 0.85 : 1 }]}
    >
      <Ionicons name={icon} size={28} color={on ? p.primaryText : p.text} />
      <Text variant="bodyBold" color={on ? p.primaryText : p.text} center>
        {label}
      </Text>
    </Pressable>
  );
}

const LAYOUT_KEY = "sotdam.searchLayout.v1";

const styles = StyleSheet.create({
  aiCard: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, padding: 12, minHeight: 64 },
  aiIcon: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  search: { height: 52, borderRadius: r5.pill, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 18, paddingRight: 4 },
  searchBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  searchField: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52 },
  input: { flex: 1, fontSize: 16, fontFamily: fonts.regular, minHeight: size.touchMin },
  tiles: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, minHeight: 96, borderRadius: r5.small, alignItems: "center", justifyContent: "center", gap: 6, padding: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filterDot: { position: "absolute", right: 9, top: 9, width: 7, height: 7, borderRadius: 4 },
  cell: { flex: 1, paddingHorizontal: 6, paddingBottom: 12 },
  listCell: { paddingHorizontal: 6 },
  sep: { height: StyleSheet.hairlineWidth, marginHorizontal: 6 },
  resultHead: { flexDirection: "row", alignItems: "center", gap: 2 },
  layoutBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 24 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touchMin },
  filterRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  filterBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: r5.pill, paddingHorizontal: 16, minHeight: size.touchMin },
});
