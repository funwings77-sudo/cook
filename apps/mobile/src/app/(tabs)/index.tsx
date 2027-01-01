import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { categoryLabel, continentLabel, countryName, ingredientName, levelLabel, nextActionText, solarTermText, type Category, type Level, type RecipeCard, regionLabel, t, tk, wholeContinent } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useOnline } from "@/lib/network";
import { savedCards, useLatestProgress, useSavedMap } from "@/lib/offline";
import { isAd, visibleCards, withAd } from "@/lib/recipes";
import { useUnread } from "@/lib/inbox";
import { useIsAdult, useIsPaid, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { CardGrid } from "@/ui/CardGrid";
import { Chip } from "@/ui/Chip";
import { Cover, hasPhoto } from "@/ui/Cover";
import { WideRecipeCard } from "@/ui/RecipeCardView";
import { Screen } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, glass, r5, size, space, usePalette } from "@/ui/theme";
import { GlassCard, IconCircle, SearchPill } from "@/ui/V5";
import { SectionHead } from "@/ui/V6";
import { FadeIn } from "@/ui/FadeIn";
import { CountryRegionSheet, flagEmoji } from "@/features/CountryRegionSheet";
import { RankRow } from "@/features/discover/RankRow";
import { TextButton } from "@/ui/Button";

type Preset = { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; q: { category?: Category; country?: string; maxMinutes?: number; sort?: "VERIFIED" | "POPULAR" | "NEW" | "KCAL_ASC" } };
/** 분류 원(DESIGN §17.4 아이콘 원 + 아래 글자): 전체 · 나라 · 시간 · 가벼운 · 빵 · 발효 */
const PRESETS: Preset[] = [
  { key: "all", label: tk("전체"), icon: "grid-outline", q: {} },
  { key: "kr", label: tk("한식"), icon: "restaurant-outline", q: { country: "KR" } },
  { key: "it", label: tk("양식"), icon: "pizza-outline", q: { country: "IT" } },
  { key: "jp", label: tk("일식"), icon: "fish-outline", q: { country: "JP" } },
  { key: "quick", label: tk("간단 요리"), icon: "time-outline", q: { maxMinutes: 15 } },
  { key: "light", label: tk("가벼운 한 끼"), icon: "leaf-outline", q: { sort: "KCAL_ASC" } },
  { key: "BAKING", label: categoryLabel.BAKING, icon: "cafe-outline", q: { category: "BAKING" } },
  { key: "FERMENTATION", label: categoryLabel.FERMENTATION, icon: "flask-outline", q: { category: "FERMENTATION" } },
];

export default function Home() {
  const p = usePalette();
  const user = useUser();
  const paid = useIsPaid();
  const adult = useIsAdult();
  const online = useOnline();
  const progress = useLatestProgress();
  const saved = useSavedMap();
  const unread = useUnread();

  const [preset, setPreset] = useState("all");
  const [country, setCountry] = useState<string>(); // 나라 여러 개는 쉼표로
  const [region, setRegion] = useState<string>();
  const [level, setLevel] = useState<Level>();
  const [filterOpen, setFilterOpen] = useState(false);
  const [countrySheet, setCountrySheet] = useState(false);
  const pq = PRESETS.find((x) => x.key === preset)?.q ?? {};
  const filtered = preset !== "all" || !!country || !!level;

  const feed = useAsync(() => api.home(), [user?.id, user?.plan, online]);
  const list = useAsync(
    async () => {
      const [page, ad] = await Promise.all([
        api.recipes.search({ ...pq, country: country ?? pq.country, region, level, size: 6, sort: pq.sort ?? "VERIFIED" }),
        paid ? Promise.resolve(null) : api.ads.serve("FEED").catch(() => null),
      ]);
      return withAd(page.items, ad, paid);
    },
    [preset, country, region, level, paid, user?.id],
    filtered,
  );

  // 나라 거르기: 찾기 화면과 같은 여섯 대륙 시트
  const picked = country ? country.split(",") : [];
  const regions = region ? region.split(",") : [];
  const countries = useAsync(() => api.recipes.countries(), [], countrySheet || picked.length > 1);
  const countryList = countries.data
    ? countries.data.filter((x) => x.count > 0 && (countryName[x.country] || x.country === "ZZ")).sort((a, b) => Number(a.country === "ZZ") - Number(b.country === "ZZ"))
    : Object.keys(countryName).map((c) => ({ country: c, count: -1 }));
  const whole = countries.data ? wholeContinent(picked, countryList.map((x) => x.country)) : null;
  const firstCountry = picked.length ? countryName[picked[0]] ?? t("기타") : "";
  const placeName = whole ? continentLabel[whole] : picked.length > 1 ? t("{first} 외 {n}곳", { first: firstCountry, n: picked.length - 1 }) : firstCountry;
  const regionText = !regions.length ? "" : regions.length > 1 ? t("{first} 외 {n}곳", { first: regionLabel(regions[0]), n: regions.length - 1 }) : regionLabel(regions[0]);

  const recommended = useMemo(() => (feed.data?.recommended ? visibleCards(feed.data.recommended, adult, paid) : undefined), [feed.data, adult, paid]);
  // 오늘의 추천: 사진 있는 첫 레시피(DESIGN.md 11.2 — 사진 없는 레시피는 앞쪽에 쓰지 않는다)
  const today = useMemo(() => (recommended ?? []).find((x): x is RecipeCard => !isAd(x) && hasPhoto(x)), [recommended]);
  const cards = useMemo(() => {
    if (filtered) return list.data ? visibleCards(list.data, adult, paid).slice(0, 7) : undefined;
    return recommended?.filter((x) => isAd(x) || x.id !== today?.id).slice(0, 6);
  }, [filtered, list.data, recommended, today, adult, paid]);

  const cont = progress
    ? { id: progress.recipeId, title: progress.title, cover: progress.coverUrl, done: progress.step, total: progress.total }
    : feed.data?.continueCooking
      ? {
          id: feed.data.continueCooking.recipe.id,
          title: feed.data.continueCooking.recipe.title,
          cover: feed.data.continueCooking.recipe.coverUrl,
          done: feed.data.continueCooking.stepDone,
          total: feed.data.continueCooking.stepTotal,
        }
      : undefined;
  const batch = feed.data?.continueBatch;
  const current = filtered ? list : feed;
  const offlineSaved = savedCards(saved).slice(0, 6);

  // 발견: 제철 · 랭킹 · 팔로우 새 레시피(필터를 고르지 않았을 때만)
  const month = new Date().getMonth() + 1;
  const seasonal = useAsync(() => api.seasonal.get(month), [month, online], online && !filtered);
  const ranking = useAsync(() => api.recipes.ranking({ period: "WEEK", size: 8 }), [online], online && !filtered);
  const following = useAsync(() => api.creators.feed(0), [user?.id, online], !!user && online && !filtered);
  const seasonCards = seasonal.data ? visibleCards(seasonal.data.recipes, adult, true).slice(0, 4) : [];
  const term = seasonal.data?.solarTerms[0];
  const rank = (ranking.data ?? []).filter((e) => adult || !e.recipe.adultOnly);
  const follow = following.data ? visibleCards(following.data.items, adult, true).slice(0, 4) : [];

  // 인기 레시피(2열): 이번 주 랭킹 사진 있는 것 4개, 없으면 추천 앞쪽
  const popular = useMemo(() => {
    const fromRank = rank.map((e) => e.recipe).filter(hasPhoto);
    const src = fromRank.length ? fromRank : (recommended ?? []).filter((x): x is RecipeCard => !isAd(x) && hasPhoto(x) && x.id !== today?.id);
    return src.slice(0, 4);
  }, [rank, recommended, today]);

  const hello = user ? t("안녕하세요, {name}님", { name: user.displayName }) : t("안녕하세요");

  return (
    <Screen
      tabs
      refreshing={false}
      onRefresh={() => (filtered ? list.reload() : feed.reload())}
      topBar={
        <View style={styles.head}>
          <Pressable onPress={() => router.navigate("/me")} accessibilityRole="button" accessibilityLabel={user ? t("{name}님, 내 정보", { name: user.displayName }) : t("내 정보")} style={styles.avatarHit}>
            <View style={[styles.avatar, glass(p, true)]}>
              {user ? (
                <Text variant="bodyBold" color={p.gold}>
                  {Array.from(user.displayName.trim())[0] ?? t("나")}
                </Text>
              ) : (
                <Ionicons name="person" size={20} color={p.muted} />
              )}
            </View>
          </Pressable>
          <Text variant="bodyBold" numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>
            {hello} 👋
          </Text>
          <IconCircle icon="sparkles-outline" label={t("솥담 AI에게 물어보기")} onPress={() => router.push("/ai")} color={p.gold} />
          <IconCircle icon="search-outline" label={t("찾기")} onPress={() => router.navigate({ pathname: "/search", params: { focus: "1" } })} />
          <IconCircle icon="notifications-outline" label={t("알림")} dot={!!unread} onPress={() => router.push("/inbox")} />
        </View>
      }
    >
      <Text variant="title" accessibilityRole="header" style={{ fontSize: 27, lineHeight: 35, letterSpacing: -0.9, marginTop: 4 }}>
        {t("오늘 뭐 만들어 볼까요?")}
      </Text>

      <SearchPill
        placeholder={t("레시피·재료 검색")}
        inputLabel={t("찾기. 요리 이름이나 재료로 찾아요")}
        onPress={() => router.navigate({ pathname: "/search", params: { focus: "1" } })}
        onFilter={() => setFilterOpen((v) => !v)}
        filterOn={filterOpen || !!country || !!level}
      />

      {/* 거르기(깔때기): 나라 · 난이도 */}
      {filterOpen ? (
        <View style={[styles.filter, glass(p)]}>
          <Text variant="caption" color={p.muted} style={{ fontFamily: fonts.bold }}>
            {t("나라")}
          </Text>
          <View style={styles.wrap}>
            <Chip
              emoji={picked.length === 1 ? flagEmoji(picked[0]) : "🌏"}
              label={picked.length ? [placeName, regionText].filter(Boolean).join(" · ") : t("나라·지역 고르기")}
              selected={!!picked.length}
              onPress={() => setCountrySheet(true)}
            />
          </View>
          <Text variant="caption" color={p.muted} style={{ fontFamily: fonts.bold, marginTop: 4 }}>
            {t("난이도")}
          </Text>
          <View style={styles.wrap}>
            {(Object.keys(levelLabel) as Level[]).map((l) => (
              <Chip key={l} label={levelLabel[l]} selected={level === l} onPress={() => setLevel(level === l ? undefined : l)} />
            ))}
          </View>
          {country || level ? (
            <TextButton
              label={t("거르기 지우기")}
              onPress={() => {
                setCountry(undefined);
                setRegion(undefined);
                setLevel(undefined);
              }}
            />
          ) : null}
        </View>
      ) : null}

      <CountryRegionSheet
        visible={countrySheet}
        onClose={() => setCountrySheet(false)}
        countries={countryList}
        total={countries.data ? countries.data.reduce((n, x) => n + x.count, 0) : null}
        picked={picked}
        regions={regions}
        onApply={(cs, rs) => {
          setCountry(cs.length ? cs.join(",") : undefined);
          setRegion(rs.length ? rs.join(",") : undefined);
        }}
      />

      {/* 분류 원: 고르면 호박 노랑 원 + 짙은 갈색 아이콘 */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.catRow}>
        {PRESETS.map((x) => {
          const on = preset === x.key;
          return (
            <Pressable key={x.key} onPress={() => setPreset(on && x.key !== "all" ? "all" : x.key)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t(x.label)}
              style={({ pressed }) => [styles.cat, { opacity: pressed ? 0.8 : 1 }]}>
              <View style={[styles.catCircle, { backgroundColor: on ? p.accent : p.surface2 }]}>
                <Ionicons name={x.icon} size={24} color={on ? p.onAccent : p.gold} />
              </View>
              <Text variant="caption" color={on ? p.text : p.muted} numberOfLines={1} style={on ? { fontFamily: fonts.bold } : undefined}>{t(x.label)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* 하던 요리가 있으면 가장 먼저 이어서 한다(DESIGN §20.5) */}
      {cont ? (
        <Pressable
          onPress={() => router.push({ pathname: "/cook/[id]", params: { id: String(cont.id), resume: "1" } })}
          accessibilityRole="button"
          accessibilityLabel={t("이어서 하기, {title}, {total}단계 중 {n}단계", { title: cont.title, total: cont.total, n: cont.done + 1 })}
          style={[styles.continue, glass(p)]}
        >
          <Cover uri={cont.cover} style={styles.continueImg} rounded={14} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" color={p.muted}>
              {t("이어서 하기 · {total}단계 중 {n}단계", { total: cont.total, n: cont.done + 1 })}
            </Text>
            <Text variant="bodyBold" numberOfLines={1}>
              {cont.title}
            </Text>
            <View style={[styles.bar, { backgroundColor: p.surface2 }]}>
              <View style={[styles.barFill, { backgroundColor: p.accent, width: `${Math.round(((cont.done + 1) / Math.max(1, cont.total)) * 100)}%` }]} />
            </View>
          </View>
          <View style={[styles.arrow, { backgroundColor: p.accent }]}>
            <Ionicons name="play" size={20} color={p.onAccent} />
          </View>
        </Pressable>
      ) : null}

      {/* 인기 레시피: 넓은 카드(오늘의 추천이 맨 위) */}
      {!filtered ? (
        feed.loading && !today && !popular.length ? (
          <Skeleton height={280} radius={24} />
        ) : today || popular.length ? (
          <View style={{ gap: 20 }}>
            <SectionHead title={t("인기 레시피")} action={t("더보기")} onAction={() => router.push("/ranking")} />
            {today ? <WideRecipeCard r={today} label={t("오늘의 추천")} /> : null}
            {popular.filter((x) => x.id !== today?.id).map((x) => <WideRecipeCard key={x.id} r={x} />)}
          </View>
        ) : null
      ) : null}

      {batch ? (
        <Pressable onPress={() => router.push({ pathname: "/batch/[id]", params: { id: String(batch.id) } })} accessibilityRole="button" style={[styles.batch, glass(p)]}>
          <Text style={{ fontSize: 22 }}>🫙</Text>
          <View style={{ flex: 1 }}>
            <Text variant="bodyBold" numberOfLines={1}>
              {batch.name} · {t("{n}일째", { n: batch.day })}
            </Text>
            {batch.nextAction ? (
              <Text variant="caption" color={p.muted} numberOfLines={1}>
                {t("다음: {text}", { text: nextActionText(batch.nextAction) })}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={p.muted} />
        </Pressable>
      ) : null}

      <View style={{ gap: 12 }}>
        <SectionHead title={filtered ? t("고른 조건의 레시피") : t("더 많은 추천")} />
        {current.loading && !cards ? (
          <CardGridSkeleton />
        ) : current.error && !cards ? (
          offlineSaved.length ? (
            <View style={{ gap: 12 }}>
              <Text variant="body" color={p.muted}>
                {t("저장한 레시피는 지금도 볼 수 있어요.")}
              </Text>
              <CardGrid items={offlineSaved} />
            </View>
          ) : (
            <ErrorState error={current.error} onRetry={current.reload} />
          )
        ) : cards && cards.length ? (
          <FadeIn key={`${preset}-${country}-${region}-${level}`}>
            <CardGrid items={cards} />
          </FadeIn>
        ) : (
          <EmptyState title={t("아직 레시피가 없어요")} body={t("다른 분류나 나라를 골라 볼까요?")} />
        )}
      </View>

      {!filtered && (seasonCards.length || term) ? (
        <View style={{ gap: 12 }}>
          <SectionHead title={t("{month}월 제철", { month })} action={t("더보기")} onAction={() => router.push("/seasonal")} />
          {term ? (
            <Text variant="body" color={p.muted}>
              {solarTermText(term).name} · {solarTermText(term).description}
            </Text>
          ) : null}
          {seasonal.data?.ingredients.length ? (
            <View style={styles.wrap}>
              {seasonal.data.ingredients.slice(0, 6).map((i) => (
                <Chip key={i.slug} label={ingredientName(i)} onPress={() => router.push({ pathname: "/ingredients/[slug]", params: { slug: i.slug } })} />
              ))}
            </View>
          ) : null}
          {seasonCards.length ? <CardGrid items={seasonCards} /> : null}
        </View>
      ) : null}

      {!filtered && rank.length ? (
        <View style={{ gap: 12 }}>
          <SectionHead title={t("이번 주 인기 순위")} action={t("더보기")} onAction={() => router.push("/ranking")} />
          <GlassCard small>
            {rank.slice(0, 5).map((e) => (
              <RankRow key={e.recipe.id} e={e} />
            ))}
          </GlassCard>
        </View>
      ) : null}

      {!filtered && follow.length ? (
        <View style={{ gap: 12 }}>
          <SectionHead title={t("팔로우한 크리에이터")} action={t("더보기")} onAction={() => router.push("/following")} />
          <CardGrid items={follow} />
        </View>
      ) : null}

      <View style={{ gap: 12 }}>
        <SectionHead title={t("바로 가기")} />
        <View style={styles.wrap}>
          <LinkChip icon="sparkles-outline" label={t("솥담 AI")} onPress={() => router.push("/ai")} />
          <LinkChip icon="snow-outline" label={t("냉장고털기")} onPress={() => router.navigate("/fridge")} />
          <LinkChip icon="restaurant-outline" label={t("내 주방")} onPress={() => router.navigate("/kitchen")} />
          <LinkChip icon="cart-outline" label={t("장보기")} onPress={() => router.push("/shopping")} />
          <LinkChip icon="calendar-outline" label={t("식단")} onPress={() => router.navigate("/plan")} />
          <LinkChip icon="film-outline" label={t("숏폼")} onPress={() => router.push("/shorts")} />
          <LinkChip icon="book-outline" label={t("가이드")} onPress={() => router.push("/guides")} />
          <LinkChip icon="calculator-outline" label={t("도구")} onPress={() => router.push("/tools")} />
          <LinkChip icon="chatbubbles-outline" label={t("커뮤니티")} onPress={() => router.push("/community")} />
          <LinkChip icon="radio-outline" label={t("라이브")} onPress={() => router.push("/lives")} />
          <LinkChip icon="newspaper-outline" label={t("매거진")} onPress={() => router.push("/magazine")} />
          <LinkChip icon="play-circle-outline" label={t("클래스")} onPress={() => router.push("/classes")} />
          <LinkChip icon="ticket-outline" label={t("체험 예약")} onPress={() => router.push("/experiences")} />
        </View>
      </View>
    </Screen>
  );
}

function LinkChip({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.link, glass(p), { opacity: pressed ? 0.8 : 1 }]}>
      <Ionicons name={icon} size={20} color={p.text} />
      <Text variant="bodyBold">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64 },
  avatarHit: { width: size.touchMin, height: size.touchMin, alignItems: "center", justifyContent: "center" },
  avatar: { width: 44, height: 44, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  filter: { borderRadius: r5.small, padding: 14, gap: 8 },
  bleed: { marginHorizontal: -space.screenX },
  catRow: { paddingHorizontal: space.screenX - 4, gap: 4 },
  cat: { width: 74, alignItems: "center", gap: 8, paddingVertical: 4 },
  catCircle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  continue: { borderRadius: r5.small, padding: 10, paddingRight: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  continueImg: { width: 60, height: 60 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden", marginTop: 6 },
  barFill: { height: 6, borderRadius: 3 },
  arrow: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  batch: { borderRadius: r5.small, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  link: { minHeight: size.touchMin, borderRadius: r5.pill, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
});
