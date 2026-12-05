import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { categoryLabel, countryName, levelLabel, type Category, type Level, type RecipeCard } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useOnline } from "@/lib/network";
import { savedCards, useLatestProgress, useSavedMap } from "@/lib/offline";
import { isAd, visibleCards, withAd } from "@/lib/recipes";
import { useUnread } from "@/lib/inbox";
import { useIsAdult, useIsPaid, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { CardGrid } from "@/ui/CardGrid";
import { Chip } from "@/ui/Chip";
import { Cover } from "@/ui/Cover";
import { Screen, Section } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { color, glass, r5, size, space, usePalette } from "@/ui/theme";
import { RecipeHeroCard } from "@/ui/RecipeCardView";
import { GlassCard, IconCircle, SearchPill, TopBar } from "@/ui/V5";
import { FadeIn } from "@/ui/FadeIn";
import { RankRow } from "@/features/discover/RankRow";
import { TextButton } from "@/ui/Button";

const TOP_COUNTRIES = ["KR", "JP", "IT", "FR", "TH", "MX"];
const DEFAULT_TILES: { key: Category; title: string; subtitle: string }[] = [
  { key: "COOKING", title: categoryLabel.COOKING, subtitle: "나라별 집밥부터 파인다이닝까지" },
  { key: "BAKING", title: categoryLabel.BAKING, subtitle: "빵 · 과자 · 디저트" },
  { key: "FERMENTATION", title: categoryLabel.FERMENTATION, subtitle: "김치 · 장 · 전통주" },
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

  const [category, setCategory] = useState<Category>();
  const [country, setCountry] = useState<string>();
  const [level, setLevel] = useState<Level>();
  const [moreCountries, setMoreCountries] = useState(false);
  const filtered = !!(category || country || level);

  const feed = useAsync(() => api.home(), [user?.id, user?.plan, online]);
  const list = useAsync(
    async () => {
      const [page, ad] = await Promise.all([
        api.recipes.list({ category, country, level, size: 6, sort: "VERIFIED" }),
        paid ? Promise.resolve(null) : api.ads.serve("FEED").catch(() => null),
      ]);
      return withAd(page.items, ad, paid);
    },
    [category, country, level, paid, user?.id],
    filtered,
  );

  const cards = useMemo(() => {
    const src = filtered ? list.data : feed.data?.recommended;
    return src ? visibleCards(src, adult, paid).slice(0, 7) : undefined;
  }, [filtered, list.data, feed.data, adult, paid]);

  const tiles = feed.data?.tiles?.length ? feed.data.tiles : DEFAULT_TILES;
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

  // 발견: 제철 · 랭킹 TOP 5 · 팔로우 새 레시피(필터를 고르지 않았을 때만)
  const month = new Date().getMonth() + 1;
  const seasonal = useAsync(() => api.seasonal.get(month), [month, online], online && !filtered);
  const ranking = useAsync(() => api.recipes.ranking({ period: "WEEK", size: 5 }), [online], online && !filtered);
  const following = useAsync(() => api.creators.feed(0), [user?.id, online], !!user && online && !filtered);
  const seasonCards = seasonal.data ? visibleCards(seasonal.data.recipes, adult, true).slice(0, 4) : [];
  const term = seasonal.data?.solarTerms[0];
  const rank = (ranking.data ?? []).filter((e) => adult || !e.recipe.adultOnly).slice(0, 5);
  const follow = following.data ? visibleCards(following.data.items, adult, true).slice(0, 4) : [];

  // 인기 레시피 캐러셀: 이번 주 랭킹이 있으면 그 순서, 없으면 추천 앞쪽
  const heroes = useMemo(() => {
    const fromRank = rank.map((e) => e.recipe);
    const src = fromRank.length ? fromRank : (feed.data?.recommended ? visibleCards(feed.data.recommended, adult, paid) : []).filter((x): x is RecipeCard => !isAd(x));
    return src.slice(0, 5);
  }, [rank, feed.data, adult, paid]);
  const { width } = useWindowDimensions();
  const heroW = Math.min(360, Math.round(width * 0.74));

  return (
    <Screen
      tabs
      refreshing={false}
      onRefresh={() => (filtered ? list.reload() : feed.reload())}
      topBar={
        <TopBar
          profile={{ name: user ? `${user.displayName}님` : "손님", onPress: () => router.navigate("/me") }}
          right={
            <>
              <IconCircle icon="sparkles-outline" label="AI 추천" onPress={() => router.navigate({ pathname: "/kitchen", params: { ai: "1" } })} />
              <IconCircle icon="notifications-outline" label="알림" dot={!!unread} onPress={() => router.push("/inbox")} />
            </>
          }
        />
      }
      headline={{ soft: "오늘은 뭘", strong: "만들어 볼까요?" }}
      subtitle={feed.data?.greeting}
    >
      <SearchPill placeholder="요리 이름이나 재료를 써요" inputLabel="찾기. 요리 이름이나 재료로 찾아요" onPress={() => router.navigate({ pathname: "/search", params: { focus: "1" } })} />

      {/* 분류 칩 줄(가로 넘기기) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chipRow}>
        <Chip label="전체" selected={!category} onPress={() => setCategory(undefined)} />
        {tiles.slice(0, 3).map((t) => (
          <Chip key={t.key} label={t.title} selected={category === t.key} onPress={() => setCategory(category === t.key ? undefined : t.key)} />
        ))}
        <Chip label="가진 재료로" onPress={() => router.navigate({ pathname: "/search", params: { mode: "have" } })} />
        {SUGGESTIONS.map((sg) => (
          <Chip key={sg.label} label={sg.label} onPress={() => router.navigate({ pathname: "/search", params: sg.params })} />
        ))}
      </ScrollView>

      {!filtered && heroes.length ? (
        <Section title="인기 레시피" action={<TextButton label="랭킹 전체" onPress={() => router.push("/ranking")} />}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={heroW + 12}
            decelerationRate="fast"
            disableIntervalMomentum
            style={styles.bleed}
            contentContainerStyle={styles.heroRow}
          >
            {heroes.map((h) => (
              <RecipeHeroCard key={h.id} r={h} width={heroW} />
            ))}
          </ScrollView>
        </Section>
      ) : null}

      {cont ? (
        <Pressable
          onPress={() => router.push({ pathname: "/cook/[id]", params: { id: String(cont.id), resume: "1" } })}
          accessibilityRole="button"
          accessibilityLabel={`이어서 하기, ${cont.title}, ${cont.total}단계 중 ${cont.done + 1}단계`}
          style={[styles.continue, { backgroundColor: p.olive }]}
        >
          <Cover uri={cont.cover} style={styles.continueImg} rounded={20} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" color={p.onOlive}>
              이어서 하기
            </Text>
            <Text variant="bodyBold" color={p.onOlive} numberOfLines={1}>
              {cont.title}
            </Text>
            <View style={[styles.bar, { backgroundColor: "#ffffff30" }]}>
              <View style={[styles.barFill, { width: `${Math.round(((cont.done + 1) / Math.max(1, cont.total)) * 100)}%` }]} />
            </View>
          </View>
          <View style={styles.arrow}>
            <Ionicons name="play" size={20} color={color.ink} />
          </View>
        </Pressable>
      ) : null}

      {batch ? (
        <Pressable onPress={() => router.push({ pathname: "/batch/[id]", params: { id: String(batch.id) } })} accessibilityRole="button" style={[styles.batch, glass(p)]}>
          <Text style={{ fontSize: 22 }}>🫙</Text>
          <View style={{ flex: 1 }}>
            <Text variant="bodyBold" numberOfLines={1}>
              {batch.name} · {batch.day}일째
            </Text>
            {batch.nextAction ? (
              <Text variant="caption" color={p.muted} numberOfLines={1}>
                다음: {batch.nextAction.text}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={p.muted} />
        </Pressable>
      ) : null}

      <Section title="나라">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chipRow}>
          {(moreCountries ? Object.keys(countryName) : TOP_COUNTRIES).map((c) => (
            <Chip key={c} label={countryName[c]} selected={country === c} onPress={() => setCountry(country === c ? undefined : c)} />
          ))}
          {!moreCountries ? <Chip label="더 보기" onPress={() => setMoreCountries(true)} /> : null}
        </ScrollView>
      </Section>

      <View style={styles.levels}>
        {(Object.keys(levelLabel) as Level[]).map((l) => (
          <View key={l} style={{ flex: 1 }}>
            <Chip label={levelLabel[l]} selected={level === l} onPress={() => setLevel(level === l ? undefined : l)} />
          </View>
        ))}
      </View>

      <Section title={filtered ? "고른 조건의 레시피" : "오늘의 추천"}>
        {current.loading && !cards ? (
          <CardGridSkeleton />
        ) : current.error && !cards ? (
          offlineSaved.length ? (
            <View style={{ gap: 12 }}>
              <Text variant="body" color={p.muted}>
                저장한 레시피는 지금도 볼 수 있어요.
              </Text>
              <CardGrid items={offlineSaved} />
            </View>
          ) : (
            <ErrorState error={current.error} onRetry={current.reload} />
          )
        ) : cards && cards.length ? (
          <FadeIn key={`${category}-${country}-${level}`}>
            <CardGrid items={cards} />
          </FadeIn>
        ) : (
          <EmptyState title="아직 레시피가 없어요" body="다른 나라나 난이도를 골라 볼까요?" />
        )}
      </Section>

      {!filtered && (seasonCards.length || term) ? (
        <Section title={`${month}월 제철`} action={<TextButton label="더 보기" onPress={() => router.push("/seasonal")} />}>
          {term ? (
            <Text variant="body" color={p.muted}>
              {term.name} · {term.description}
            </Text>
          ) : null}
          {seasonal.data?.ingredients.length ? (
            <View style={styles.wrap}>
              {seasonal.data.ingredients.slice(0, 6).map((i) => (
                <Chip key={i.slug} label={i.name} onPress={() => router.push({ pathname: "/ingredients/[slug]", params: { slug: i.slug } })} />
              ))}
            </View>
          ) : null}
          {seasonCards.length ? <CardGrid items={seasonCards} /> : null}
        </Section>
      ) : null}

      {!filtered && rank.length ? (
        <Section title="이번 주 인기" action={<TextButton label="랭킹 전체" onPress={() => router.push("/ranking")} />}>
          <GlassCard>
            {rank.map((e) => (
              <RankRow key={e.recipe.id} e={e} />
            ))}
          </GlassCard>
        </Section>
      ) : null}

      {!filtered && follow.length ? (
        <Section title="팔로우한 크리에이터" action={<TextButton label="더 보기" onPress={() => router.push("/following")} />}>
          <CardGrid items={follow} />
        </Section>
      ) : null}

      <Section title="바로 가기">
        <View style={styles.wrap}>
          <LinkChip icon="basket-outline" label="가진 재료로 찾기" onPress={() => router.push("/cook-now")} />
          <LinkChip icon="cart-outline" label="장보기" onPress={() => router.push("/shopping")} />
          <LinkChip icon="calendar-outline" label="식단" onPress={() => router.push("/meal-plan")} />
          <LinkChip icon="film-outline" label="숏폼" onPress={() => router.push("/shorts")} />
          <LinkChip icon="book-outline" label="가이드" onPress={() => router.push("/guides")} />
          <LinkChip icon="calculator-outline" label="도구" onPress={() => router.push("/tools")} />
          <LinkChip icon="chatbubbles-outline" label="커뮤니티" onPress={() => router.push("/community")} />
          <LinkChip icon="radio-outline" label="라이브" onPress={() => router.push("/lives")} />
          <LinkChip icon="newspaper-outline" label="매거진" onPress={() => router.push("/magazine")} />
          <LinkChip icon="play-circle-outline" label="클래스" onPress={() => router.push("/classes")} />
          <LinkChip icon="ticket-outline" label="체험 예약" onPress={() => router.push("/experiences")} />
        </View>
      </Section>
    </Screen>
  );
}

const SUGGESTIONS: { label: string; params: { q?: string; mode?: string } }[] = [
  { label: "15분 안에 저녁", params: { mode: "time" } },
  { label: "김치로 뭐 하지?", params: { q: "김치" } },
  { label: "처음 굽는 빵", params: { q: "빵" } },
];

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
  bleed: { marginHorizontal: -space.screenX },
  chipRow: { paddingHorizontal: space.screenX, gap: 8 },
  heroRow: { paddingHorizontal: space.screenX, gap: 12, paddingVertical: 4 },
  continue: { borderRadius: r5.card, padding: 10, paddingRight: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  continueImg: { width: 64, height: 64 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden", marginTop: 6 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: "#f4f1e8" },
  arrow: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
  batch: { borderRadius: r5.small, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  levels: { flexDirection: "row", gap: 8 },
  link: { minHeight: size.touchMin, borderRadius: r5.pill, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
});
