import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { categoryLabel, countryName, levelLabel, type Category, type Level } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useOnline } from "@/lib/network";
import { savedCards, useLatestProgress, useSavedMap } from "@/lib/offline";
import { visibleCards, withAd } from "@/lib/recipes";
import { useIsAdult, useIsPaid, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { CardGrid } from "@/ui/CardGrid";
import { Chip } from "@/ui/Chip";
import { Cover } from "@/ui/Cover";
import { Screen, Section } from "@/ui/Screen";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { color, fonts, radius, size, usePalette } from "@/ui/theme";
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

  return (
    <Screen tabs refreshing={false} onRefresh={() => (filtered ? list.reload() : feed.reload())}>
      <Text variant="serif" accessibilityRole="header" style={{ paddingTop: 12 }}>
        {feed.data?.greeting ?? (user ? `${user.displayName}님, 반가워요` : "반가워요")}
      </Text>

      {/* 입력창이 먼저: 검색 · 가진 재료 · AI 추천 겸용 */}
      <Composer />

      {cont ? (
        <Pressable
          onPress={() => router.push({ pathname: "/cook/[id]", params: { id: String(cont.id), resume: "1" } })}
          accessibilityRole="button"
          accessibilityLabel={`이어서 하기, ${cont.title}, ${cont.total}단계 중 ${cont.done + 1}단계`}
          style={[styles.continue, { backgroundColor: p.olive }]}
        >
          <Cover uri={cont.cover} style={styles.continueImg} rounded={16} />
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
            <Ionicons name="arrow-forward" size={22} color={color.ink} />
          </View>
        </Pressable>
      ) : null}

      {batch ? (
        <Pressable onPress={() => router.push({ pathname: "/batch/[id]", params: { id: String(batch.id) } })} accessibilityRole="button" style={[styles.batch, { borderColor: p.line, borderWidth: 1 }]}>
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
        </Pressable>
      ) : null}

      {/* 벤토: 큰 칸 1 + 작은 칸 2 */}
      <View style={styles.bento}>
        {tiles.slice(0, 1).map((t) => (
          <Tile key={t.key} t={t} big selected={category === t.key} onPress={() => setCategory(category === t.key ? undefined : t.key)} />
        ))}
        <View style={styles.bentoCol}>
          {tiles.slice(1, 3).map((t) => (
            <Tile key={t.key} t={t} selected={category === t.key} onPress={() => setCategory(category === t.key ? undefined : t.key)} />
          ))}
        </View>
      </View>

      <Section title="나라">
        <View style={styles.wrap}>
          {(moreCountries ? Object.keys(countryName) : TOP_COUNTRIES).map((c) => (
            <Chip key={c} label={countryName[c]} selected={country === c} onPress={() => setCountry(country === c ? undefined : c)} />
          ))}
          {!moreCountries ? <Chip label="더 보기" onPress={() => setMoreCountries(true)} /> : null}
        </View>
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
          <View style={{ gap: 12 }}>
            {rank.map((e) => (
              <RankRow key={e.recipe.id} e={e} />
            ))}
          </View>
        </Section>
      ) : null}

      {!filtered && follow.length ? (
        <Section title="팔로우한 크리에이터" action={<TextButton label="더 보기" onPress={() => router.push("/following")} />}>
          <CardGrid items={follow} />
        </Section>
      ) : null}

      <Section title="둘러보기">
        <View style={styles.row2}>
          <LinkTile icon="film-outline" label="숏폼" onPress={() => router.push("/shorts")} />
          <LinkTile icon="book-outline" label="가이드" onPress={() => router.push("/guides")} />
        </View>
        <View style={styles.row2}>
          <LinkTile icon="calculator-outline" label="도구" onPress={() => router.push("/tools")} />
          <LinkTile icon="chatbubbles-outline" label="커뮤니티" onPress={() => router.push("/community")} />
        </View>
      </Section>

      <Section title="배우고 체험하기">
        <View style={styles.row2}>
          <LinkTile icon="play-circle-outline" label="클래스" onPress={() => router.push("/classes")} />
          <LinkTile icon="ticket-outline" label="체험 예약" onPress={() => router.push("/experiences")} />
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

function Composer() {
  const p = usePalette();
  const [text, setText] = useState("");
  const submit = () => {
    const q = text.trim();
    router.navigate({ pathname: "/search", params: q ? { q } : { focus: "1" } });
    setText("");
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={[styles.composer, { borderColor: p.line, backgroundColor: p.surface2 }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="무엇을 만들까요?"
          placeholderTextColor={p.muted}
          returnKeyType="search"
          onSubmitEditing={submit}
          style={[styles.composerInput, { color: p.text }]}
          accessibilityLabel="무엇을 만들까요? 요리 이름이나 재료를 써요"
          multiline={false}
        />
        <View style={styles.composerRow}>
          <Pressable onPress={() => router.navigate({ pathname: "/search", params: { mode: "have" } })} accessibilityRole="button" style={[styles.composerAction, { borderColor: p.line }]}>
            <Ionicons name="basket-outline" size={18} color={p.text} />
            <Text variant="caption">가진 재료로</Text>
          </Pressable>
          <Pressable onPress={() => router.navigate({ pathname: "/kitchen", params: { ai: "1" } })} accessibilityRole="button" style={[styles.composerAction, { borderColor: p.line }]}>
            <Ionicons name="sparkles-outline" size={18} color={p.text} />
            <Text variant="caption">AI 추천</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel="찾기" style={[styles.send, { backgroundColor: p.primaryBg }]}>
            <Ionicons name="arrow-up" size={22} color={p.primaryText} />
          </Pressable>
        </View>
      </View>
      <View style={styles.wrap}>
        {SUGGESTIONS.map((sg) => (
          <Chip key={sg.label} label={sg.label} onPress={() => router.navigate({ pathname: "/search", params: sg.params })} />
        ))}
      </View>
    </View>
  );
}

function Tile({ t, big, selected, onPress }: { t: { key: Category; title: string; subtitle: string }; big?: boolean; selected: boolean; onPress: () => void }) {
  const p = usePalette();
  const bg = t.key === "COOKING" ? p.tileCream : t.key === "BAKING" ? p.tileButter : p.tileSage;
  const emoji = t.key === "COOKING" ? "🍲" : t.key === "BAKING" ? "🥐" : "🫙";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${t.title}, ${t.subtitle}`}
      style={({ pressed }) => [
        styles.tile,
        big ? styles.tileBig : styles.tileSmall,
        big ? { backgroundColor: bg, borderColor: selected ? p.text : bg } : { borderColor: selected ? p.text : p.line },
        { opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <Text style={{ fontSize: big ? 44 : 28 }}>{emoji}</Text>
      <View>
        <Text variant={big ? "h2" : "bodyBold"} color={p.tileText}>
          {t.title}
        </Text>
        <Text variant="caption" color={p.muted} numberOfLines={2}>
          {t.subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

function LinkTile({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.link, { borderColor: p.line, borderWidth: 1, opacity: pressed ? 0.8 : 1 }]}>
      <Ionicons name={icon} size={22} color={p.text} />
      <Text variant="bodyBold">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  continue: { borderRadius: radius.card, padding: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  continueImg: { width: 64, height: 64 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden", marginTop: 6 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: "#f4f1e8" },
  arrow: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.saffron, alignItems: "center", justifyContent: "center" },
  batch: { borderRadius: radius.card, padding: 14, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  bento: { flexDirection: "row", gap: 12, minHeight: 240 },
  bentoCol: { flex: 1, gap: 12 },
  tile: { borderRadius: radius.card, padding: 16, justifyContent: "space-between", borderWidth: 1.5 },
  composer: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 10 },
  composerInput: { fontFamily: fonts.medium, fontSize: 19, minHeight: size.buttonH, paddingHorizontal: 4 },
  composerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  composerAction: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: 12, minHeight: size.touchMin },
  send: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2, alignItems: "center", justifyContent: "center" },
  tileBig: { flex: 1.15 },
  tileSmall: { flex: 1 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  levels: { flexDirection: "row", gap: 8 },
  row2: { flexDirection: "row", gap: 12 },
  link: { flex: 1, minHeight: 64, borderRadius: radius.card, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
});
