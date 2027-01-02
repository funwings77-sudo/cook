import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { bodyLanguage, languageName, countryName, coverLabel, ingredientEmoji, regionLabel, getLocale, nutritionSourceLabel, serverWord, withRecipeText, RECIPE_AUTO_TRANSLATE, coverNote, levelLabel, safetyLabel, t, won, themeLabel, themeEmoji, type Ingredient, type Product, type RecipeDetail, type ReportTarget, stepScene, licenseLink, showsAsWritten, aiMade } from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { api, errorKind } from "@/lib/api";
import { track } from "@/lib/events";
import { haptic } from "@/lib/haptics";
import { loadRecipe, usePantry } from "@/lib/offline";
import { addRecipeToShopping } from "@/lib/shopping";
import { allergenLabel, cookingMethodLabel, courseLabel } from "@/lib/labels";
import { amountText } from "@/features/recipe/amount";
import { Practice } from "@/features/play/Practice";
import { OldMeasures } from "@/features/recipe/OldMeasures";
import { LocalSwaps } from "@/features/recipe/LocalSwaps";
import { CookReviews, IngredientSheet, NoteCard, NutritionCard } from "@/features/recipe/RecipeExtras";
import { MealAddSheet } from "@/features/recipe/RecipeV6";
import { IngredientGuidesCard, RecipePairingsCard, RecipeToolsCard } from "@/features/recipe/RecipeV4";
import { CouponChips, SponsorBadge } from "@/ui/V4";
import { CollectionSheet } from "@/features/CollectionSheet";
import { ShareSheet, recipeWebUrl } from "@/features/ShareSheet";
import { ReportSheet } from "@/features/ReportSheet";
import { RecipeBadges } from "@/ui/Badges";
import { Chip } from "@/ui/Chip";
import { usePrefs } from "@/lib/prefs";
import { minutesLabel } from "@/lib/recipes";
import { FadeIn } from "@/ui/FadeIn";
import { useToggleSave } from "@/lib/saveRecipe";
import { requireLogin, useIsAdult, useIsPaid, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { addToCart, useCartCount } from "@/lib/cart";
import { visibleCards } from "@/lib/recipes";
import { CardGrid } from "@/ui/CardGrid";
import { UnlockSheet } from "@/features/UnlockSheet";
import { TipSheet } from "@/features/TipSheet";
import { SecondaryButton, TextButton } from "@/ui/Button";
import { StepScenePanels } from "@/ui/StepScene";
import { Cover } from "@/ui/Cover";
import { useScrollTop } from "@/ui/ScrollTop";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, glass, onPhoto, press, r5, size, skyBg, space, usePalette } from "@/ui/theme";
import { goBack, IconCircle, TopBar } from "@/ui/V5";
import { ActionPill, CheckBox, SectionHead, SoftBadge } from "@/ui/V6";
import { dominant } from "@/ui/RecipeCardView";

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const paid = useIsPaid();
  const res = useAsync(() => loadRecipe(id, (x) => api.recipes.get(x)), [id, user?.id, user?.plan, user?.adultVerified]);
  const r = res.data?.detail;

  if (!r) {
    const kind = res.error ? errorKind(res.error) : null;
    return (
      <View style={[{ flex: 1 }, skyBg(p)]}>
        <SimpleTop />
        <View style={{ padding: space.screenX, gap: 12 }}>
          {res.loading ? (
            <>
              <Skeleton height={340} radius={r5.card} />
              <Skeleton height={28} width="70%" radius={8} />
              <Skeleton height={120} />
            </>
          ) : kind === "adult" ? (
            <AdultGate />
          ) : (
            <ErrorState error={res.error} onRetry={res.reload} />
          )}
        </View>
      </View>
    );
  }
  if (r.adultOnly && !adult) return <View style={[{ flex: 1, padding: space.screenX, paddingTop: 0 }, skyBg(p)]}><SimpleTop /><AdultGate /></View>;
  return <RecipeBody r={r} fromCache={!!res.data?.fromCache} paid={paid} reload={res.reload} />;
}

function SimpleTop() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 4, paddingHorizontal: space.screenX }}>
      <TopBar back title={t("레시피")} />
    </View>
  );
}

function AdultGate() {
  return (
    <EmptyState
      icon="wine-outline"
      title={t("성인만 볼 수 있는 레시피예요")}
      body={t("술 빚기·담금주 레시피는 성인 확인을 마친 계정에서만 보여요.")}
      action={<SecondaryButton label={t("성인 확인하기")} onPress={() => requireLogin(t("성인 확인은 로그인한 뒤에 할 수 있어요.")) && router.push("/adult-verify")} />}
    />
  );
}

function RecipeBody({ r: base, fromCache, paid, reload }: { r: RecipeDetail; fromCache: boolean; paid: boolean; reload: () => void }) {
  // 화면 언어가 한국어가 아니면 레시피 내용도 그 언어로(AI 번역 — 서버가 한 번 만들어 두고 다시 쓴다)
  const loc = getLocale();
  const wantText = RECIPE_AUTO_TRANSLATE && loc !== "ko" && !base.locked;
  const tr = useAsync(() => (wantText ? api.recipes.text(base.id, loc) : Promise.resolve(null)), [base.id, loc, wantText]);
  const [showOriginal, setShowOriginal] = useState(false);
  const r = wantText && !showOriginal ? withRecipeText(base, tr.data) : base;
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const pantry = usePantry();
  const unit = usePrefs((s) => s.unit);
  const avoid = usePrefs((s) => s.avoidIngredients);
  const { saved, toggle: toggleSave } = useToggleSave(r);
  const top = useScrollTop();
  const [servings, setServings] = useState(r.servings);
  const [more, setMore] = useState(false);
  const [unlock, setUnlock] = useState(false);
  const [tip, setTip] = useState(false);
  const [added, setAdded] = useState(false);
  const adult = useIsAdult();
  const cartCount = useCartCount();
  const [justAdded, setJustAdded] = useState<number[]>([]);
  const [mode, setMode] = useState<"HOUSEHOLD" | "METRIC">(unit);
  const [boxOpen, setBoxOpen] = useState(false);
  const [ing, setIng] = useState<{ name: string; slug?: string } | null>(null);
  const [report, setReport] = useState<{ type: ReportTarget; id: number } | null>(null);
  const [meal, setMeal] = useState(false);
  const [descOpen, setDescOpen] = useState(false);
  const [origOpen, setOrigOpen] = useState(false);
  const { review: reviewParam } = useLocalSearchParams<{ review?: string }>();
  const [review, setReview] = useState(0); // 커질 때마다 후기 쓰기 창이 열린다
  useEffect(() => {
    if (!reviewParam) return;
    setReview((n) => n + 1);
    router.setParams({ review: undefined }); // 다음에 또 '후기 쓰기'로 와도 다시 열리게
  }, [reviewParam]);
  const user = useUser();
  const ownerOnly = !!r.ownerOnly || r.status === "PRIVATE";

  // 30초 넘게 보면 '제대로 본 것'으로 기록
  useEffect(() => {
    const started = Date.now();
    const timer = setTimeout(() => track(r.id, "QUALIFIED_VIEW", { dwellMs: Date.now() - started }), 30_000);
    return () => clearTimeout(timer);
  }, [r.id]);

  // 이 레시피의 상품: 재료 슬롯 추천(브랜드 솔루션, FREE에서만·'광고' 표기)과 일반 상품(장바구니)
  const products = useAsync(() => api.commerce.products({ recipeId: r.id }), [r.id]);
  const sponsoredIds = useMemo(() => new Set(r.ingredients.map((i) => i.sponsoredProductId).filter(Boolean) as number[]), [r.ingredients]);
  const productById = useMemo(() => new Map((products.data ?? []).map((x) => [x.id, x])), [products.data]);
  const shopItems = useMemo(
    () => (products.data ?? []).filter((x) => !sponsoredIds.has(x.id) && x.stock > 0 && (!x.adultOnly || adult)).slice(0, 6),
    [products.data, sponsoredIds, adult],
  );
  const similar = useAsync(() => api.recipes.similar(r.id, 3), [r.id]);

  const avoidHits = r.ingredients.filter((i) => avoid.some((a) => i.name.includes(a))).map((i) => i.name);
  const has = (i: Ingredient) => pantry.some((x) => i.name.includes(x));
  const amount = (i: Ingredient) => amountText(i, mode, r.servings, servings);

  const addShopping = () => {
    if (added) return router.push("/shopping");
    addRecipeToShopping(r, servings, amount);
    haptic.success();
    setAdded(true);
  };

  const start = () => {
    if (r.locked) return setUnlock(true);
    router.push({ pathname: "/cook/[id]", params: { id: String(r.id), servings: String(servings) } });
  };

  // 공유 시트(X · Facebook · 카카오톡 · LINE · Instagram · URL 복사) — 웹 주소로 공유한다(받는 사람은 앱이 없어도 열린다)
  const [shareOpen, setShareOpen] = useState(false);
  const share = () => {
    haptic.tap();
    setShareOpen(true);
  };
  const heroH = Math.round(height * 0.5);
  const src = r.source;
  // 공개 레시피(시스템 계정)는 팔로우·응원 대상이 아니다
  const system = r.creator.kind === "SYSTEM";
  const creatorName = system ? t("솥담 공개 레시피") : serverWord(r.creator.displayName);
  const timeLabel = r.minutesEstimated ? t("약 {time}", { time: minutesLabel(r.minutes) }) : minutesLabel(r.minutes);
  const kcal = r.officialKcal ?? r.perServing?.kcal ?? r.nutrition?.kcal;
  // 번역 레시피: 원문 이름 + 원문 재료·단계(줄 수가 같을 때만 같은 줄로 맞춘다)
  const bodyLang = bodyLanguage(base); // 번역하지 않은 원문 레시피면 그 원문의 말
  const raw = bodyLang !== "ko";
  const orig = r.original;
  const origIng = orig && orig.ingredients.length === r.ingredients.length ? orig.ingredients : null;
  const real = showsAsWritten(r); // 실물 레시피 · 사람이 단계 사진을 올린 레시피: 번호 · 글 · 실제 단계 사진을 한눈에(DESIGN §22.1)
  const origSteps = orig && orig.steps.length === r.steps.length ? orig.steps : null;
  // 웹과 같게: 국기 · 나라 · 원래 이름 · 인분. 나라를 정하지 않은 요리(ZZ)는 원래 이름이 있으면 '기타'를 뺀다
  const place = orig?.title && r.country === "ZZ" ? null : `${flagEmoji(r.country)} ${r.country === "ZZ" ? t("기타") : countryName[r.country] ?? r.country}`;
  const subtitle = [place, place && r.region ? regionLabel(r.region) : null, orig?.title, raw && r.servings <= 1 ? t("원문 그대로({lang})", { lang: languageName(bodyLang) }) : t("{n}인분", { n: servings })].filter(Boolean).join(" · ");
  const [checked, setChecked] = useState<Set<number>>(() => new Set());
  const toggleCheck = (idx: number) => {
    haptic.tap();
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(idx)) n.delete(idx);
      else n.add(idx);
      return n;
    });
  };
  const askAi = (topic?: "substitute") => router.push({ pathname: "/ai", params: topic ? { recipeId: String(r.id), topic } : { recipeId: String(r.id) } });
  // 출처 문구는 sources[]에도 한 줄 들어 있으니 겹치지 않게 뺀다
  const otherSources = r.sources.filter((x) => !src || (x !== src.attribution && !x.includes(src.name)));
  const openSource = () => {
    if (src?.url) Linking.openURL(src.url).catch(() => undefined);
  };
  const openCreator = () => router.push({ pathname: "/creators/[handle]", params: { handle: r.creator.handle } });
  return (
    <View style={[{ flex: 1 }, skyBg(p)]}>
      <ScrollView ref={top.ref} {...top.scrollProps} contentContainerStyle={{ paddingBottom: 110 + insets.bottom }} contentInsetAdjustmentBehavior="never">
        {/* 사진 위쪽 가득(약 42%) + 뒤로·홈 원 + 오른쪽 아래 시간 배지 */}
        <View style={{ height: heroH, backgroundColor: p.photo }}>
          <Cover uri={r.coverUrl} category={r.category} dish={r} emojiSize={64} style={StyleSheet.absoluteFill} placeholderColor={dominant(r)} />
          <View style={[styles.topScrim, { height: insets.top + 90 }]} pointerEvents="none" />
          <View style={[styles.heroBar, { top: insets.top + 6 }]}>
            <IconCircle icon="chevron-back" label={t("이전")} tone="scrim" onPress={goBack} />
            <IconCircle icon="home-outline" label={t("홈")} tone="scrim" onPress={() => router.dismissTo("/")} />
          </View>
          <View style={styles.heroBadges} pointerEvents="none">
            <SponsorBadge sponsor={r.sponsor} overlay />
            {src?.coverCredit ? <SoftBadge label={coverLabel(src.coverCredit, t)} onPhoto /> : null}
            <View style={{ flex: 1 }} />
            <SoftBadge label={timeLabel} icon="time-outline" onPhoto />
          </View>
        </View>

        {/* 사진 위로 올라오는 시트(DESIGN §17.5): 둥근 위 모서리 */}
        <View style={[styles.sheet, { backgroundColor: p.bg }]}>
          {fromCache ? <OfflineBanner /> : null}
          {wantText ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }} accessibilityLiveRegion="polite">
              {tr.loading ? (
                <Text variant="caption" color={p.muted}>{t("레시피를 이 언어로 옮기는 중이에요…")}</Text>
              ) : tr.data?.source === "AI" ? (
                <>
                  <SoftBadge label={showOriginal ? t("원문(한국어)") : t("AI 번역")} />
                  <Pressable accessibilityRole="button" onPress={() => setShowOriginal((v) => !v)} hitSlop={10}>
                    <Text variant="caption" color={p.text} style={{ textDecorationLine: "underline", fontWeight: "600" }}>
                      {showOriginal ? t("번역으로 보기") : t("원문 보기")}
                    </Text>
                  </Pressable>
                </>
              ) : (
                <Text variant="caption" color={p.muted}>{t("지금은 이 언어로 옮기지 못해 한국어로 보여요")}</Text>
              )}
            </View>
          ) : null}

          {/* 굵은 제목 + muted 부제(국기 · 나라 · 원어 이름 · 인원) */}
          <View style={{ gap: 4 }}>
            <Text variant="title" accessibilityRole="header">
              {r.title}
            </Text>
            <Text variant="body" color={p.muted}>
              {subtitle}
            </Text>
          </View>

          {/* 설명 2줄 + 더 보기 */}
          {r.summary ? (
            <Pressable onPress={() => setDescOpen(!descOpen)} accessibilityRole="button" accessibilityLabel={descOpen ? t("설명 접기") : t("설명 더 보기")} accessibilityHint={r.summary}>
              <Text variant="body" color={p.muted} numberOfLines={descOpen ? undefined : 2}>
                {r.summary}
              </Text>
              <Text variant="caption" color={p.text} style={{ marginTop: 2, fontFamily: fonts.bold }}>
                {descOpen ? t("접기") : t("더 보기")}
              </Text>
            </Pressable>
          ) : null}

          {/* 요약 카드 3칸(2026-12-22 시안): 조리 시간 · 칼로리 · 만족도 — 값이 없는 칸은 난이도 · 인분으로 채운다 */}
          {(() => {
            const cards: { key: string; label: string; value: string; star?: boolean }[] = [{ key: "time", label: t("조리 시간"), value: timeLabel }];
            if (kcal) cards.push({ key: "kcal", label: r.officialKcal ? t("칼로리 · 공식") : t("칼로리"), value: `${kcal}kcal` });
            if (r.rating) cards.push({ key: "rating", label: t("만족도"), value: r.rating.toFixed(1), star: true });
            for (const f of [{ key: "level", label: t("난이도"), value: levelLabel[r.level] }, ...(raw && r.servings <= 1 ? [] : [{ key: "servings", label: t("인분"), value: t("{n}인분", { n: r.servings }) }])])
              if (cards.length < 3) cards.push(f);
            const levelShown = cards.some((c) => c.key === "level");
            return (
              <View style={{ gap: 6 }}>
                <View style={styles.statRow} accessible accessibilityLabel={cards.map((c) => `${c.label} ${c.value}`).join(", ") + (levelShown ? "" : `, ${t("난이도 {level}", { level: levelLabel[r.level] })}`)}>
                  {cards.map((c) => (
                    <View key={c.key} style={[styles.statCard, { backgroundColor: p.surface, borderColor: p.line }]}>
                      <Text variant="caption" color={p.muted} numberOfLines={1}>{c.label}</Text>
                      <Text variant="h2" style={{ fontFamily: fonts.bold, fontVariant: ["tabular-nums"] }} numberOfLines={1}>
                        {c.star ? <Text variant="h2" color={p.star}>★ </Text> : null}
                        {c.value}
                      </Text>
                    </View>
                  ))}
                </View>
                {!levelShown ? <Text variant="caption" color={p.faint}>{t("난이도 {level}", { level: levelLabel[r.level] })}</Text> : null}
              </View>
            );
          })()}

          {ownerOnly ? (
            <View style={[styles.notice, glass(p)]}>
              <Text variant="bodyBold">
                <Ionicons name="lock-closed-outline" size={15} /> {t("나만 보는 레시피")}
              </Text>
              <Text variant="caption" color={p.muted}>
                {t("내가 가져온 레시피라 다른 사람에게는 보이지 않아요.")}
              </Text>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <SecondaryButton label={t("고치기")} icon="create-outline" onPress={() => router.push({ pathname: "/my-recipes/edit", params: { id: String(r.id) } })} />
                {r.sourceUrl ? <SecondaryButton label={t("원문 보기")} icon="open-outline" onPress={() => Linking.openURL(r.sourceUrl!).catch(() => undefined)} /> : null}
              </View>
            </View>
          ) : null}
          {r.adultOnly ? (
            <View style={[styles.notice, glass(p)]}>
              <Text variant="bodyBold">{t("술을 빚기 전에 꼭 읽어요")}</Text>
              <Text variant="body" color={p.muted}>
                {t("식약처 안전 수칙을 지켜요: 독성 원료(백선피·만병초·초오·자리공)는 쓰지 않고, 깨끗이 소독한 병을 써요. 집에서 증류하는 방법은 다루지 않아요.")}
              </Text>
              <Text variant="body" color={p.muted}>
                {t("판매하려면 주류 제조면허가 필요해요.")}
              </Text>
            </View>
          ) : null}

          {raw ? (
            <View style={[styles.notice, glass(p)]}>
              <Text variant="bodyBold">{t("아직 번역하지 않은 원문이에요({lang})", { lang: languageName(bodyLang) })}</Text>
              <Text variant="body" color={p.muted}>
                {t("알레르기 재료를 확인하지 못했어요. 재료를 꼭 직접 확인해 주세요.")}
              </Text>
            </View>
          ) : null}

          {avoidHits.length ? (
            <View style={[styles.notice, glass(p, true), { borderColor: p.text }]}>
              <Text variant="bodyBold">
                <Ionicons name="alert-circle-outline" size={16} /> {t("못 먹는 재료가 들어 있어요")}
              </Text>
              <Text variant="body" color={p.muted}>
                {avoidHits.join(", ")}
              </Text>
            </View>
          ) : null}


          {/* 재료 카드: 머리(재료 + N인분 기준 조절) → 체크(orange, 체크 = 취소선·흐리게) + 이름(/ 원어) + 양 */}
          <View style={[styles.ingCard, { backgroundColor: p.accentSoft, borderColor: "#e0b04a", borderWidth: 1 }]}>
            <View style={styles.ingHead}>
              <Text variant="serif" accessibilityRole="header" style={{ flex: 1 }}>
                {t("재료")} <Text variant="caption" color={p.muted}>{orig ? "Ingredients" : t("{n}가지", { n: r.ingredients.length })}</Text>
              </Text>
              {/* 원문 그대로인 레시피는 재료 줄에 적힌 분량을 셈해 바꿀 수 없어 인분을 조절하지 않는다 */}
              {raw ? null : <Pressable accessibilityRole="button" accessibilityLabel={t("인분 줄이기")} onPress={() => setServings((s) => Math.max(1, s - 1))} hitSlop={4} style={[styles.stepBtn, { backgroundColor: p.bg }]}>
                <Ionicons name="remove" size={22} color={p.text} />
              </Pressable>}
              {raw && r.servings <= 1 ? null : <Text variant="caption" color={p.gold} accessibilityLabel={t("{n}인분 기준", { n: servings })} style={{ fontFamily: fonts.bold, minWidth: 64, textAlign: "center" }}>
                {t("{n}인분 기준", { n: servings })}
              </Text>}
              {raw ? null : <Pressable accessibilityRole="button" accessibilityLabel={t("인분 늘리기")} onPress={() => setServings((s) => Math.min(20, s + 1))} hitSlop={4} style={[styles.stepBtn, { backgroundColor: p.bg }]}>
                <Ionicons name="add" size={22} color={p.text} />
              </Pressable>}
            </View>
            <View style={styles.unitRow}>
              <Chip label={t("계량")} selected={mode === "HOUSEHOLD"} onPress={() => setMode("HOUSEHOLD")} />
              <Chip label={t("그램")} selected={mode === "METRIC"} onPress={() => setMode("METRIC")} />
              <Text variant="caption" color={p.faint} style={{ flex: 1 }} numberOfLines={2}>
                {t("이름을 누르면 대체 재료·손질법")}{mode === "METRIC" ? ` · ${t("'약' 그램은 추정")}` : ""}
              </Text>
            </View>
            {r.ingredients.map((i, idx) => {
              const ok = has(i);
              const on = checked.has(idx);
              const product: Product | undefined = i.sponsoredProductId ? productById.get(i.sponsoredProductId) : undefined;
              return (
                <View key={`${i.name}-${idx}`} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.divider }}>
                  <View style={styles.ing}>
                    <Pressable
                      onPress={() => toggleCheck(idx)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={t("{name} 준비했어요", { name: i.name })}
                      style={styles.ingCheck}
                    >
                      <CheckBox checked={on} size={26} />
                    </Pressable>
                    <View style={[styles.ingPic, { backgroundColor: p.bg, opacity: on ? 0.5 : 1 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                      <Text style={{ fontSize: 24, lineHeight: 32 }} maxFontSizeMultiplier={1.2}>{ingredientEmoji((base.ingredients[idx] ?? i).name)}</Text>
                    </View>
                    <Pressable
                      onPress={() => setIng({ name: i.name, slug: i.ingredientSlug })}
                      accessibilityRole="button"
                      accessibilityLabel={`${i.name}${origIng ? `, ${t("원문 {text}", { text: origIng[idx] })}` : ""} ${amount(i)}${ok ? `, ${t("집에 있어요")}` : ""}. ${t("눌러서 대체 재료 보기")}`}
                      style={({ pressed }) => [styles.ingMain, { opacity: pressed ? 0.7 : on ? 0.5 : 1 }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text variant="bodyBold" numberOfLines={2} style={[{ fontSize: 17 }, on && { textDecorationLine: "line-through" }]}>
                          {i.name}
                          {origIng ? (
                            <Text variant="caption" color={p.faint}>
                              {` / ${origIng[idx]}`}
                            </Text>
                          ) : null}
                        </Text>
                        {i.note || ok ? (
                          <Text variant="caption" color={ok ? p.success : p.muted} numberOfLines={1}>
                            {[ok ? t("집에 있어요") : null, i.note].filter(Boolean).join(" · ")}
                          </Text>
                        ) : null}
                      </View>
                      <Text variant="bodyBold" style={[{ fontSize: 17 }, on && { textDecorationLine: "line-through" }]}>
                        {amount(i)}
                      </Text>
                    </Pressable>
                  </View>
                  {product && !paid && !(product.adultOnly && !adult) ? (
                    <View style={[styles.sponsor, { backgroundColor: p.surface2 }]}>
                      <View style={[styles.adTag, { borderColor: p.muted }]}>
                        <Text variant="caption" color={p.muted}>
                          {t("광고")}
                        </Text>
                      </View>
                      <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                        {product.title}
                      </Text>
                      <Text variant="caption" color={p.muted}>
                        {won(product.priceKrw)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
          <SecondaryButton label={added ? t("넣었어요 · 장보기 목록 보기") : t("빠진 재료 장보기에 넣기")} icon={added ? "checkmark" : "cart-outline"} onPress={addShopping} />

          {r.source ? <OldMeasures recipeId={r.id} /> : null}
          <Practice recipeId={r.id} />
          <LocalSwaps recipeId={r.id} />

          {/* 보조 행동(작은 알약 줄): 식단에 넣기 · AI에게 묻기 · 장보기 · 대체 재료 · 공유 · 박스 */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.actions}>
            {!ownerOnly ? <ActionPill label={t("식단에 넣기")} icon="calendar-outline" onPress={() => requireLogin(t("식단은 로그인하면 쓸 수 있어요.")) && setMeal(true)} /> : null}
            {!ownerOnly && !fromCache ? <ActionPill label={t("후기 쓰기")} icon="create-outline" onPress={() => setReview((n) => n + 1)} /> : null}
            <ActionPill label={t("AI에게 묻기")} glyph="✦" onPress={() => askAi()} />
            <ActionPill label={added ? t("장보기에 넣었어요") : t("장보기")} icon="cart-outline" done={added} onPress={addShopping} />
            <ActionPill label={t("대체 재료")} icon="swap-horizontal" onPress={() => askAi("substitute")} />
            <ActionPill label={t("공유")} icon="share-outline" onPress={share} />
            {!ownerOnly ? <ActionPill label={t("레시피 박스")} icon="folder-open-outline" onPress={() => requireLogin(t("레시피 박스는 로그인하면 쓸 수 있어요.")) && setBoxOpen(true)} /> : null}
            {user && !ownerOnly ? <ActionPill label={t("재고에서 빼기")} icon="cube-outline" onPress={() => router.push({ pathname: "/inventory", params: { recipeId: String(r.id) } })} /> : null}
          </ScrollView>

          <RecipeBadges r={r} compact />
          {r.allergens?.length ? (
            <Text variant="caption" color={p.muted}>
              {t("알레르기 유발 재료: {list}", { list: r.allergens.map((a) => allergenLabel[a]).join(", ") })}
              {r.course ? ` · ${courseLabel[r.course]}` : ""}
            </Text>
          ) : null}

          {/* 조리 순서: 카드 폭 가득한 단계 사진(4:3) → 번호 원 + 큰 본문(원문 한 줄) + 타이머 배지 + › */}
          <SectionHead title={t("조리 순서")} />
          {r.steps.map((s, idx) => (
            <Pressable
              key={s.order}
              onPress={start}
              accessibilityRole="button"
              accessibilityLabel={`${t("{n}단계", { n: s.order })}. ${s.text}${s.timerSeconds ? `. ${t("타이머 {time}", { time: (s.timerSeconds < 60 ? t("{n}초", { n: s.timerSeconds }) : minutesLabel(Math.round(s.timerSeconds / 60))) })}` : ""}. ${t("눌러서 요리 모드로")}`}
              style={({ pressed }) => [real ? [styles.stepRow, idx > 0 && { borderTopWidth: 1, borderTopColor: p.line }] : [styles.stepCard, { backgroundColor: p.surface }], { opacity: pressed ? 0.8 : 1 }]}
            >
              {real ? null : s.imageUrl ? <Cover uri={s.imageUrl} category={r.category} style={styles.stepImg} /> : <StepScenePanels scene={stepScene(s.text, r.ingredients, r.steps.slice(0, idx).map((x) => x.text))} />}
              <View style={real ? styles.stepRowBody : styles.stepBody}>
              <View style={[styles.stepDot, real && styles.stepDotSmall, { backgroundColor: p.accent }]}>
                <Text style={[styles.stepNum, real && { fontSize: 15, lineHeight: 20 }, { color: p.onAccent }]}>{s.order}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="body" style={real ? { fontSize: 17, lineHeight: 27 } : { fontSize: 18, lineHeight: 28 }}>{s.text}</Text>
                {origSteps ? (
                  <Text variant="caption" color={p.faint} numberOfLines={2}>
                    {origSteps[idx]}
                  </Text>
                ) : null}
                {s.safety.length ? (
                  <Text variant="caption" color={p.tomato}>
                    {s.safety.map((sf) => safetyLabel[sf]).join(" ")}
                  </Text>
                ) : null}
                {s.timerSeconds ? (
                  <SoftBadge label={`${s.timerLabel ? `${s.timerLabel} ` : ""}${(s.timerSeconds < 60 ? t("{n}초", { n: s.timerSeconds }) : minutesLabel(Math.round(s.timerSeconds / 60)))}`} icon="timer-outline" />
                ) : null}
              </View>
              {real && s.imageUrl && !aiMade(s.imageUrl) ? <Cover uri={s.imageUrl} category={r.category} rounded={12} emojiSize={28} style={styles.stepThumb} /> : null}
              </View>
            </Pressable>
          ))}
          {r.locked ? (
            <Pressable onPress={() => setUnlock(true)} accessibilityRole="button" style={[styles.notice, glass(p)]}>
              <Text variant="bodyBold">
                <Ionicons name="lock-closed" size={16} /> {t("다음 단계는 잠겨 있어요")}
              </Text>
              <Text variant="body" color={p.muted}>
                {r.access === "PAID" && r.priceKrw ? t("구독하거나 {price}에 이 레시피만 살 수 있어요.", { price: won(r.priceKrw) }) : t("구독하면 모든 단계를 볼 수 있어요.")}
              </Text>
            </Pressable>
          ) : null}

          {/* 크리에이터 · 별점 · 검수 */}
          <View style={styles.metaRow}>
            {!ownerOnly ? (
              <Pressable onPress={openCreator} accessibilityRole="link" accessibilityLabel={system ? t("솥담 공개 레시피 모아 보기") : t("{name} 크리에이터 페이지", { name: r.creator.displayName })} style={styles.creator}>
                <View style={[styles.avatar, { backgroundColor: p.surface2 }]}>
                  {r.creator.avatarUrl ? (
                    <Image source={{ uri: r.creator.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
                  ) : (
                    <Ionicons name="person" size={14} color={p.muted} />
                  )}
                </View>
                <Text variant="bodyBold" style={{ flexShrink: 1 }} numberOfLines={1}>
                  {creatorName}
                </Text>
                {r.creator.verified && !system ? <Ionicons name="checkmark-circle" size={14} color={p.gold} /> : null}
              </Pressable>
            ) : null}
            {!ownerOnly && !system && user?.id !== r.creator.id ? <FollowPill creatorId={r.creator.id} /> : null}
            {r.verified ? (
              <Text variant="caption" color={p.muted}>
                · {t("전문가 검수")}
              </Text>
            ) : null}
            {r.cookingMethod && r.cookingMethod !== "OTHER" ? (
              <Text variant="caption" color={p.muted}>
                · {cookingMethodLabel[r.cookingMethod]}
              </Text>
            ) : null}
          </View>

          {r.region ? (
            <Pressable
              onPress={() => router.push({ pathname: "/search", params: { mode: "country", country: r.country, region: r.region } })}
              accessibilityRole="button"
              accessibilityLabel={t("{region} 향토 레시피 더 보기", { region: regionLabel(r.region) })}
              style={[styles.region, glass(p)]}
            >
              <Ionicons name="location-outline" size={16} color={p.text} />
              <Text variant="caption" style={{ fontFamily: fonts.bold }}>
                {t("{region} 향토 레시피 더 보기", { region: regionLabel(r.region) })}
              </Text>
            </Pressable>
          ) : null}
          {r.themes?.filter((x) => x !== "LOCAL").length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {r.themes.filter((x) => x !== "LOCAL").map((x) => (
                <Chip key={x} emoji={themeEmoji[x]} label={themeLabel[x]} onPress={() => router.push({ pathname: "/search", params: { mode: "theme", theme: x } })} />
              ))}
            </View>
          ) : null}
          {/* 팁 카드: 💡 + 본문 + 오른쪽 작은 사진 */}
          {r.tips?.length ? (
            <View style={[styles.tipCard, glass(p)]}>
              <View style={{ flex: 1, gap: 8 }}>
                <Text variant="h2" accessibilityRole="header">
                  {t("💡 요리 팁")}
                </Text>
                {r.tips.map((tip, i) => (
                  <Text key={i} variant="body" color={p.muted}>
                    {tip}
                  </Text>
                ))}
              </View>
              {r.coverUrl ? <Cover uri={r.coverUrl} category={r.category} rounded={12} style={styles.tipImg} /> : null}
            </View>
          ) : null}

          {r.original ? (
            <View style={{ gap: 10 }}>
              <SecondaryButton
                label={origOpen ? t("영어 원문 닫기") : t("영어 원문 보기")}
                icon={origOpen ? "chevron-up" : "language-outline"}
                onPress={() => setOrigOpen(!origOpen)}
              />
              {origOpen ? (
                <View style={[styles.notice, glass(p)]}>
                  <Text variant="caption" color={p.muted}>
                    {t("번역하기 전 원문이에요. 양과 단위는 원문 그대로예요.")}
                  </Text>
                  <Text variant="title" accessibilityRole="header">
                    {r.original.title}
                  </Text>
                  {r.original.ingredients.length ? (
                    <>
                      <Text variant="bodyBold" style={{ marginTop: 6 }}>
                        Ingredients
                      </Text>
                      {r.original.ingredients.map((l, i) => (
                        <Text key={i} variant="body" color={p.muted}>
                          {`· ${l}`}
                        </Text>
                      ))}
                    </>
                  ) : null}
                  {r.original.steps.length ? (
                    <>
                      <Text variant="bodyBold" style={{ marginTop: 6 }}>
                        Directions
                      </Text>
                      {r.original.steps.map((l, i) => (
                        <Text key={i} variant="body" color={p.muted}>
                          {`${i + 1}. ${l}`}
                        </Text>
                      ))}
                    </>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {!fromCache && !ownerOnly ? <CouponChips recipeId={r.id} title={t("이 레시피 재료 쿠폰")} /> : null}
          {!fromCache ? <IngredientGuidesCard recipeId={r.id} /> : null}
          {!fromCache ? <RecipeToolsCard recipeId={r.id} /> : null}
          <NutritionCard r={r} />
          {!fromCache && !raw ? <RecipePairingsCard r={r} /> : null}

          {user ? <NoteCard recipeId={r.id} /> : null}
          {!ownerOnly && !fromCache ? <CookReviews r={r} onReport={setReport} openWrite={review} /> : null}

          <TextButton label={more ? t("자세히 보기 닫기") : t("자세히 보기")} onPress={() => setMore(!more)} />
          {more ? (
            <View style={[styles.notice, glass(p)]}>
              {r.advanced
                ? Object.entries(r.advanced).map(([k, v]) => (
                    <View key={k} style={styles.kv}>
                      <Text variant="caption" color={p.muted} style={{ flex: 1 }}>
                        {k}
                      </Text>
                      <Text variant="caption">{v}</Text>
                    </View>
                  ))
                : null}
              {r.nutrition ? (
                <Text variant="caption" color={p.muted}>
                  {t("1인분 {kcal}kcal · 탄수화물 {carbs}g · 단백질 {protein}g · 지방 {fat}g · 나트륨 {sodium}mg ({source})", { kcal: r.nutrition.kcal, carbs: r.nutrition.carbs, protein: r.nutrition.protein, fat: r.nutrition.fat, sodium: r.nutrition.sodiumMg, source: nutritionSourceLabel(r.nutrition.source) })}
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* 출처 띠(공개 레시피·데이터 출처 — 늘 보이게) */}
          {src || otherSources.length ? (
            <View style={[styles.source, { borderColor: p.line }]}>
              <Ionicons name="document-text-outline" size={16} color={p.muted} />
              <View style={{ flex: 1, gap: 2 }}>
                {src ? (
                  <>
                    <Text variant="caption" style={{ fontFamily: fonts.bold }}>
                      {t("출처: {name}", { name: src.name })}
                    </Text>
                    <Text variant="caption" color={p.muted}>
                      {src.license}
                    </Text>
                    {src.attribution ? (
                      <Text variant="caption" color={p.muted}>
                        {src.attribution}
                      </Text>
                    ) : null}
                    {src.translated ? (
                      <Text variant="caption" color={p.muted}>
                        {src.kind === "PUBLIC_DOMAIN" ? t("퍼블릭 도메인 레시피를 솥담이 번역했어요.") : t("원문을 솥담이 우리말로 옮기고 정리했어요.")}
                      </Text>
                    ) : null}
                    {licenseLink(src.license) ? (
                      <Text variant="caption" color={p.muted} accessibilityRole="link" onPress={() => Linking.openURL(licenseLink(src.license)!).catch(() => undefined)}>
                        {t("라이선스: {license}", { license: src.license })} ↗
                      </Text>
                    ) : null}
                    {src.coverCredit?.match === "AI" ? (
                      <Text variant="caption" color={p.muted}>
                        {coverLabel(src.coverCredit, t)} · {coverNote(src.coverCredit, t)} · {src.coverCredit.author}
                      </Text>
                    ) : src.coverCredit?.sourceUrl ? (
                      <Text
                        variant="caption"
                        color={p.muted}
                        accessibilityRole="link"
                        onPress={() => Linking.openURL(src.coverCredit!.sourceUrl!).catch(() => undefined)}
                      >
                        {coverLabel(src.coverCredit, t)} · {coverNote(src.coverCredit, t)} · {src.coverCredit.author} · {src.coverCredit.license} · {t("크기를 줄였어요")} · {src.coverCredit.site} ↗
                      </Text>
                    ) : null}
                    {src.coverCredit?.match !== "AI" && src.coverCredit?.licenseUrl ? (
                      <Text variant="caption" color={p.muted} accessibilityRole="link" onPress={() => Linking.openURL(src.coverCredit!.licenseUrl!).catch(() => undefined)}>
                        {t("사진")} · {t("라이선스: {license}", { license: src.coverCredit.license })} ↗
                      </Text>
                    ) : null}
                  </>
                ) : null}
                {otherSources.length ? (
                  <Text variant="caption" color={p.muted}>
                    {src ? t("데이터 출처") : t("출처")}: {otherSources.join(" · ")}
                  </Text>
                ) : null}
              </View>
              {src?.url ? (
                <Pressable onPress={openSource} accessibilityRole="link" accessibilityLabel={t("{name} 원본 열기", { name: src.name })} style={styles.sourceLink}>
                  <Ionicons name="open-outline" size={18} color={p.text} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {shopItems.length ? (
            <FadeIn style={{ gap: 10, marginTop: 8 }}>
              <View style={styles.rowBetween}>
                <Text variant="h2">{t("이 레시피에 쓰는 물건")}</Text>
                {cartCount ? <TextButton label={t("장바구니 {n}", { n: cartCount })} onPress={() => router.push("/cart")} /> : null}
              </View>
              {shopItems.map((x) => {
                const did = justAdded.includes(x.id);
                return (
                  <View key={x.id} style={[styles.product, glass(p)]}>
                    <Cover uri={x.imageUrl} style={styles.productImg} rounded={12} />
                    <View style={{ flex: 1 }}>
                      <Text variant="body" numberOfLines={2}>
                        {x.title}
                      </Text>
                      <Text variant="caption" color={p.muted}>
                        {x.seller.displayName} · {won(x.priceKrw)}
                      </Text>
                    </View>
                    <SecondaryButton
                      label={did ? t("담았어요") : t("담기")}
                      icon={did ? "checkmark" : "bag-add-outline"}
                      onPress={() => {
                        addToCart(x, r.id);
                        haptic.tap();
                        setJustAdded((l) => [...l, x.id]);
                      }}
                    />
                  </View>
                );
              })}
            </FadeIn>
          ) : null}

          {similar.data && similar.data.length ? (
            <View style={{ gap: 12, marginTop: 8 }}>
              <Text variant="h2">{t("비슷한 레시피")}</Text>
              <CardGrid items={visibleCards(similar.data, adult, true).slice(0, 3)} />
            </View>
          ) : null}

          {system ? (
            <View style={[styles.tipRow, { borderTopColor: p.divider }]}>
              <Ionicons name="library-outline" size={18} color={p.muted} />
              <Text variant="body" color={p.muted} style={{ flex: 1 }}>
                {t("솥담 공개 레시피예요. 공공데이터와 퍼블릭 도메인 레시피를 누구나 볼 수 있게 옮겼어요.")}
              </Text>
            </View>
          ) : null}
          {!ownerOnly && !system ? (
            <View style={[styles.tipRow, { borderTopColor: p.divider }]}>
              <Text variant="body" color={p.muted} style={{ flex: 1 }}>
                {t("레시피가 마음에 들었나요?")}
              </Text>
              <SecondaryButton label={t("응원하기")} icon="heart-outline" onPress={() => setTip(true)} />
            </View>
          ) : null}
          {!ownerOnly ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
              <TextButton label={t("이 레시피 질문하기")} onPress={() => requireLogin(t("질문은 로그인한 뒤에 할 수 있어요.")) && router.push({ pathname: "/community/ask", params: { recipeId: String(r.id) } })} />
              <TextButton label={t("이 레시피 신고하기")} onPress={() => setReport({ type: "RECIPE", id: r.id })} />
            </View>
          ) : null}
        </View>
      </ScrollView>

      {top.button(insets.bottom + 92)}

      {/* 화면 아래 고정 막대(DESIGN.md 14.3): 저장 ♡ | 세로 선 | 시간·인분·난이도 | 오른쪽 '요리 시작' */}
      <View style={[styles.ctaWrap, { paddingBottom: insets.bottom, backgroundColor: p.bg, borderTopColor: p.line }]}>
        <Pressable
          onPress={toggleSave}
          accessibilityRole="button"
          accessibilityState={{ selected: saved }}
          accessibilityLabel={saved ? t("저장 취소") : t("저장")}
          style={({ pressed }) => [styles.barHeart, press(pressed, "icon")]}
        >
          <Ionicons name={saved ? "heart" : "heart-outline"} size={26} color={saved ? p.gold : p.muted} />
        </Pressable>
        <View style={[styles.barDivider, { backgroundColor: p.line }]} />
        <View style={styles.barInfo}>
          <Text variant="h2" numberOfLines={1}>{timeLabel}</Text>
          <Text variant="caption" color={p.faint} numberOfLines={1}>
            {raw && r.servings <= 1 ? "" : `${t("{n}인분", { n: servings })} · `}{levelLabel[r.level]}
          </Text>
        </View>
        <Pressable
          onPress={start}
          accessibilityRole="button"
          accessibilityLabel={r.locked ? t("잠금 풀고 요리 시작") : t("요리 시작")}
          style={({ pressed }) => [styles.cta, { backgroundColor: p.accent }, press(pressed, "md")]}
        >
          <Ionicons name={r.locked ? "lock-closed" : "flame"} size={18} color={p.onAccent} />
          <Text variant="bodyBold" color={p.onAccent} numberOfLines={1}>
            {r.locked ? t("잠금 풀고 요리 시작") : t("요리 시작")}
          </Text>
        </Pressable>
      </View>

      <ShareSheet visible={shareOpen} onClose={() => setShareOpen(false)} url={recipeWebUrl(r.slug)} title={r.title} text={r.summary || undefined} />
      <UnlockSheet
        target={{ kind: "RECIPE", id: r.id, title: r.title, priceKrw: r.priceKrw, canBuyOne: r.access === "PAID" }}
        visible={unlock}
        onClose={() => setUnlock(false)}
        onUnlocked={reload}
      />
      <TipSheet recipe={r} visible={tip} onClose={() => setTip(false)} />
      <CollectionSheet recipeId={r.id} visible={boxOpen} onClose={() => setBoxOpen(false)} />
      <IngredientSheet recipeId={r.id} ingredient={ing} onClose={() => setIng(null)} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
      <MealAddSheet r={r} servings={servings} visible={meal} onClose={() => setMeal(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: space.screenX, gap: 14, marginTop: -28, paddingTop: 20, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  bleed: { marginHorizontal: -space.screenX },
  topScrim: { position: "absolute", top: 0, left: 0, right: 0, backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 100%)" },
  heroBar: { position: "absolute", left: space.screenX, right: space.screenX, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroBadges: { position: "absolute", left: space.screenX, right: space.screenX, bottom: 40, flexDirection: "row", alignItems: "flex-end", gap: 8 },
  statRow: { flexDirection: "row", gap: 8 },
  statCard: { flex: 1, minWidth: 0, borderRadius: 16, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  follow: { height: 40, borderRadius: 20, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 4 },
  metaRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  creator: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: size.touchMin, flexShrink: 1 },
  avatar: { width: 28, height: 28, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  actions: { paddingHorizontal: space.screenX, gap: 8 },
  region: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: size.touchMin, borderRadius: r5.pill, paddingHorizontal: 14 },
  notice: { borderRadius: r5.small, padding: 16, gap: 6 },
  ingCard: { borderRadius: r5.small, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, marginTop: 6 },
  ingHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  unitRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 },
  stepBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  ing: { flexDirection: "row", alignItems: "center", minHeight: 56 },
  ingCheck: { width: size.touchMin, height: size.touchMin, alignItems: "flex-start", justifyContent: "center", marginLeft: -2 },
  ingPic: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 10 },
  ingMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin, paddingVertical: 6 },
  sponsor: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: r5.pill, paddingHorizontal: 12, paddingVertical: 8, marginLeft: 46, marginBottom: 8 },
  adTag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 6 },
  stepCard: { borderRadius: 24, overflow: "hidden" },
  stepBody: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16, minHeight: 72 },
  stepDot: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  stepNum: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  stepRow: { paddingVertical: 16 },
  stepRowBody: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  stepDotSmall: { width: 28, height: 28, borderRadius: 14 },
  stepThumb: { width: 128, aspectRatio: 4 / 3 },
  stepImg: { width: "100%", aspectRatio: 4 / 3 },
  tipCard: { flexDirection: "row", gap: 12, borderRadius: r5.small, padding: 16, alignItems: "flex-start" },
  tipImg: { width: 64, height: 64 },
  kv: { flexDirection: "row", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  source: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  sourceLink: { width: size.touchMin, height: size.touchMin, alignItems: "center", justifyContent: "center" },
  product: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: r5.small, padding: 10 },
  productImg: { width: 56, height: 56 },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, marginTop: 8 },
  ctaWrap: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, paddingHorizontal: space.screenX, borderTopWidth: StyleSheet.hairlineWidth },
  cta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 48, borderRadius: 8, paddingHorizontal: 18 },
  barHeart: { width: 48, height: 48, marginLeft: -12, alignItems: "center", justifyContent: "center", borderRadius: 24 },
  barDivider: { width: StyleSheet.hairlineWidth, height: 32 },
  barInfo: { flex: 1, minWidth: 0 },
});

/** 정보 줄 한 칸: orange 아이콘 + 글자. */
/** 만든 사람 옆 흰 알약 '+ 팔로우'(DESIGN §17.5) */
function FollowPill({ creatorId }: { creatorId: number }) {
  const p = usePalette();
  const user = useUser();
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api.creators.following().then((list) => { if (alive) setFollowing(list.some((c) => c.id === creatorId)); }).catch(() => {});
    return () => { alive = false; };
  }, [user, creatorId]);
  const toggle = async () => {
    if (!requireLogin(t("팔로우하려면 로그인이 필요해요."))) return;
    const next = !following;
    setBusy(true);
    setFollowing(next);
    try {
      if (next) await api.creators.follow(creatorId);
      else await api.creators.unfollow(creatorId);
      haptic.tap();
    } catch {
      setFollowing(!next);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable onPress={toggle} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: following }} hitSlop={4}
      style={({ pressed }) => [{ marginLeft: "auto" }, press(pressed, "sm")]}>
      <View style={[styles.follow, { backgroundColor: following ? p.surface2 : p.accent }]}>
        {!following ? <Ionicons name="add" size={16} color={p.onAccent} /> : null}
        <Text variant="bodyBold" color={following ? p.text : p.onAccent} style={{ fontSize: 14 }}>{following ? t("팔로잉") : t("팔로우")}</Text>
      </View>
    </Pressable>
  );
}

