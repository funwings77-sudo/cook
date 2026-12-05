import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { countryName, levelLabel, won, type Ingredient, type Product, type RecipeDetail, type ReportTarget } from "@sotdam/shared";
import { api, errorKind } from "@/lib/api";
import { track } from "@/lib/events";
import { haptic } from "@/lib/haptics";
import { loadRecipe, saveOffline, unsaveOffline, useIsSaved, usePantry } from "@/lib/offline";
import { addRecipeToShopping } from "@/lib/shopping";
import { allergenLabel, courseLabel } from "@/lib/labels";
import { amountText } from "@/features/recipe/amount";
import { CookReviews, IngredientSheet, NoteCard, NutritionCard } from "@/features/recipe/RecipeExtras";
import { RecipePairingsCard, RecipeToolsCard } from "@/features/recipe/RecipeV4";
import { CouponChips, SponsorBadge } from "@/ui/V4";
import { CollectionSheet } from "@/features/CollectionSheet";
import { ReportSheet } from "@/features/ReportSheet";
import { RecipeBadges } from "@/ui/Badges";
import { Chip } from "@/ui/Chip";
import { usePrefs } from "@/lib/prefs";
import { minutesLabel } from "@/lib/recipes";
import { FadeIn } from "@/ui/FadeIn";
import { requireLogin, useIsAdult, useIsPaid, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { addToCart, useCartCount } from "@/lib/cart";
import { visibleCards } from "@/lib/recipes";
import { CardGrid } from "@/ui/CardGrid";
import { UnlockSheet } from "@/features/UnlockSheet";
import { TipSheet } from "@/features/TipSheet";
import { SecondaryButton, TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { floatingShadow, fonts, glass, r5, size, skyBg, softShadow, space, usePalette } from "@/ui/theme";
import { Headline, IconCircle, TimePill, TopBar } from "@/ui/V5";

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
              <Skeleton height={300} radius={r5.card} />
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
      <TopBar back title="레시피" />
    </View>
  );
}

function AdultGate() {
  return (
    <EmptyState
      icon="wine-outline"
      title="성인만 볼 수 있는 레시피예요"
      body="술 빚기·담금주 레시피는 성인 확인을 마친 계정에서만 보여요."
      action={<SecondaryButton label="성인 확인하기" onPress={() => requireLogin("성인 확인은 로그인한 뒤에 할 수 있어요.") && router.push("/adult-verify")} />}
    />
  );
}

function RecipeBody({ r, fromCache, paid, reload }: { r: RecipeDetail; fromCache: boolean; paid: boolean; reload: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const pantry = usePantry();
  const unit = usePrefs((s) => s.unit);
  const avoid = usePrefs((s) => s.avoidIngredients);
  const saved = useIsSaved(r.id);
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
  const user = useUser();
  const ownerOnly = !!r.ownerOnly || r.status === "PRIVATE";

  // 30초 넘게 보면 '제대로 본 것'으로 기록
  useEffect(() => {
    const started = Date.now();
    const t = setTimeout(() => track(r.id, "QUALIFIED_VIEW", { dwellMs: Date.now() - started }), 30_000);
    return () => clearTimeout(t);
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

  const toggleSave = async () => {
    if (!requireLogin("레시피를 저장하려면 로그인이 필요해요.")) return;
    haptic.tap();
    if (saved) {
      unsaveOffline(r.id);
      api.recipes.unsave(r.id).catch(() => undefined);
    } else {
      saveOffline(r);
      api.recipes.save(r.id).catch(() => undefined);
    }
  };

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

  const share = () => {
    haptic.tap();
    Share.share({ message: `${r.title}\n${r.summary}\nsotdam://recipe/${r.id}` }).catch(() => undefined);
  };
  // 두 톤 제목: 여러 낱말이면 마지막 낱말을 굵게, 한 낱말이면 나라 이름을 옅은 첫 줄로
  const words = r.title.trim().split(/\s+/);
  const soft = words.length > 1 ? words.slice(0, -1).join(" ") : (countryName[r.country] ?? r.country);
  const strong = words.length > 1 ? words[words.length - 1] : r.title;
  const photoH = Math.round(height * 0.36);
  return (
    <View style={[{ flex: 1 }, skyBg(p)]}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: 120 + insets.bottom }} contentInsetAdjustmentBehavior="never">
        <View style={styles.sheet}>
          <TopBar
            back
            title="레시피"
            right={
              <>
                <IconCircle icon={saved ? "heart" : "heart-outline"} label={saved ? "저장 취소" : "저장"} onPress={toggleSave} />
                <IconCircle icon="share-social-outline" label="공유" onPress={share} />
              </>
            }
          />
          {fromCache ? <OfflineBanner /> : null}

          {/* 사진 카드: 시간 배지 · 별점, 아래 크리에이터 띠 */}
          <View style={[styles.photoCard, glass(p), softShadow]}>
            <Cover uri={r.coverUrl} category={r.category} style={{ height: photoH, width: "100%" }} rounded={r5.small} />
            <View style={styles.photoTop} pointerEvents="none">
              <TimePill label={minutesLabel(r.minutes)} />
              {r.rating ? <TimePill label={r.rating.toFixed(1)} icon="star-outline" tone="white" /> : null}
            </View>
            {!ownerOnly ? (
              <View style={styles.creatorStrip}>
                <Pressable
                  onPress={() => router.push({ pathname: "/creators/[handle]", params: { handle: r.creator.handle } })}
                  accessibilityRole="link"
                  accessibilityLabel={`${r.creator.displayName} 크리에이터 페이지`}
                  style={[styles.creator, { backgroundColor: p.dark ? p.glassStrong : "#ffffff" }]}
                >
                  <View style={[styles.avatar, { backgroundColor: p.dark ? "#2a3237" : "#e8edf1" }]}>
                    {r.creator.avatarUrl ? (
                      <Image source={{ uri: r.creator.avatarUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityIgnoresInvertColors />
                    ) : (
                      <Ionicons name="person" size={18} color={p.muted} />
                    )}
                  </View>
                  <View style={{ flexShrink: 1 }}>
                    <Text variant="caption" style={{ fontFamily: fonts.bold }} numberOfLines={1}>
                      {r.creator.displayName}
                    </Text>
                    <Text variant="caption" color={p.muted} numberOfLines={1}>
                      {r.creator.verified ? "인증 크리에이터" : `@${r.creator.handle}`}
                    </Text>
                  </View>
                </Pressable>
                <IconCircle
                  icon="chatbubble-ellipses-outline"
                  label="이 레시피 질문하기"
                  tone="white"
                  onPress={() => requireLogin("질문은 로그인한 뒤에 할 수 있어요.") && router.push({ pathname: "/community/ask", params: { recipeId: String(r.id) } })}
                />
              </View>
            ) : null}
          </View>

          <View style={styles.chips}>
            <View style={[styles.country, glass(p)]}>
              <Text variant="caption">{countryName[r.country] ?? r.country}</Text>
            </View>
            {r.verified ? (
              <View style={[styles.country, glass(p)]}>
                <Ionicons name="shield-checkmark" size={14} color={p.dark ? "#8fcca5" : p.olive} />
                <Text variant="caption">전문가 검수</Text>
              </View>
            ) : null}
            {r.region ? (
              <Pressable
                onPress={() => router.push({ pathname: "/search", params: { mode: "country", country: r.country, region: r.region } })}
                accessibilityRole="button"
                accessibilityLabel={`${r.region} 향토 레시피 더 보기`}
                style={[styles.country, styles.chipTap, glass(p)]}
              >
                <Ionicons name="location-outline" size={14} color={p.text} />
                <Text variant="caption">{r.region}</Text>
              </Pressable>
            ) : null}
            <SponsorBadge sponsor={r.sponsor} />
          </View>

          <Headline soft={soft} strong={strong} />
          <View style={styles.chips}>
            <TimePill label={levelLabel[r.level]} icon={null} tone="glass" />
            <TimePill label={`${servings}인분`} icon={null} tone="glass" />
            {r.rating ? <TimePill label={r.rating.toFixed(1)} icon="star-outline" tone="glass" /> : null}
          </View>
          <Text variant="body" color={p.muted}>
            {r.summary}
          </Text>
          {ownerOnly ? (
            <View style={[styles.notice, glass(p)]}>
              <Text variant="bodyBold">
                <Ionicons name="lock-closed-outline" size={15} /> 나만 보는 레시피
              </Text>
              <Text variant="caption" color={p.muted}>
                내가 가져온 레시피라 다른 사람에게는 보이지 않아요.
              </Text>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <SecondaryButton label="고치기" icon="create-outline" onPress={() => router.push({ pathname: "/my-recipes/edit", params: { id: String(r.id) } })} />
                {r.sourceUrl ? <SecondaryButton label="원문 보기" icon="open-outline" onPress={() => Linking.openURL(r.sourceUrl!).catch(() => undefined)} /> : null}
              </View>
            </View>
          ) : null}
          <RecipeBadges r={r} compact />
          {r.allergens?.length ? (
            <Text variant="caption" color={p.muted}>
              알레르기 유발 재료: {r.allergens.map((a) => allergenLabel[a]).join(", ")}
              {r.course ? ` · ${courseLabel[r.course]}` : ""}
            </Text>
          ) : null}

          {r.adultOnly ? (
            <View style={[styles.notice, glass(p)]}>
              <Text variant="bodyBold">술을 빚기 전에 꼭 읽어요</Text>
              <Text variant="body" color={p.muted}>
                식약처 안전 수칙을 지켜요: 독성 원료(백선피·만병초·초오·자리공)는 쓰지 않고, 깨끗이 소독한 병을 써요. 집에서 증류하는 방법은 다루지 않아요.
              </Text>
              <Text variant="body" color={p.muted}>
                판매하려면 주류 제조면허가 필요해요.
              </Text>
            </View>
          ) : null}

          {/* 인분 조절 */}
          <View style={[styles.facts, glass(p)]}>
            <Ionicons name="people-outline" size={20} color={p.text} />
            <Text variant="bodyBold" style={{ flex: 1 }}>
              몇 인분 만들까요?
            </Text>
            <View style={styles.stepper}>
              <Pressable accessibilityRole="button" accessibilityLabel="인분 줄이기" onPress={() => setServings((s) => Math.max(1, s - 1))} style={[styles.stepBtn, { backgroundColor: p.dark ? p.glassStrong : "#ffffff" }]}>
                <Ionicons name="remove" size={20} color={p.text} />
              </Pressable>
              <Text variant="bodyBold" accessibilityLabel={`${servings}인분`} style={{ minWidth: 28, textAlign: "center" }}>
                {servings}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="인분 늘리기" onPress={() => setServings((s) => Math.min(20, s + 1))} style={[styles.stepBtn, { backgroundColor: p.dark ? p.glassStrong : "#ffffff" }]}>
                <Ionicons name="add" size={20} color={p.text} />
              </Pressable>
            </View>
          </View>

          {avoidHits.length ? (
            <View style={[styles.notice, glass(p, true), { borderColor: p.text }]}>
              <Text variant="bodyBold">
                <Ionicons name="alert-circle-outline" size={16} /> 못 먹는 재료가 들어 있어요
              </Text>
              <Text variant="body" color={p.muted}>
                {avoidHits.join(", ")}
              </Text>
            </View>
          ) : null}

          {/* 재료 원형 줄 */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.ingRow}>
            {r.ingredients.map((i, idx) => {
              const ok = has(i);
              return (
                <Pressable
                  key={`c-${i.name}-${idx}`}
                  onPress={() => setIng({ name: i.name, slug: i.ingredientSlug })}
                  accessibilityRole="button"
                  accessibilityLabel={`${i.name}${ok ? ", 가진 재료" : ""}. 눌러서 대체 재료 보기`}
                  style={styles.ingCircleWrap}
                >
                  <View style={[styles.ingCircle, glass(p, true), ok && { borderColor: p.dark ? "#7fd09b" : p.olive, borderWidth: 2 }]}>
                    <Text variant="h2">{Array.from(i.name)[0]}</Text>
                  </View>
                  <Text variant="caption" numberOfLines={1} center style={{ width: 68 }}>
                    {i.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* 재료 */}
          <View style={[styles.rowBetween, { marginTop: 8 }]}>
            <Text variant="h2">재료</Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Chip label="계량" selected={mode === "HOUSEHOLD"} onPress={() => setMode("HOUSEHOLD")} />
              <Chip label="그램" selected={mode === "METRIC"} onPress={() => setMode("METRIC")} />
            </View>
          </View>
          <Text variant="caption" color={p.muted}>
            재료를 누르면 대체 재료와 손질법을 볼 수 있어요.{mode === "METRIC" ? " '약'이 붙은 그램은 추정이에요." : ""}
          </Text>
          <View style={[styles.ingCard, glass(p)]}>
            {r.ingredients.map((i, idx) => {
              const ok = has(i);
              const product: Product | undefined = i.sponsoredProductId ? productById.get(i.sponsoredProductId) : undefined;
              return (
                <View key={`${i.name}-${idx}`}>
                  <Pressable
                    onPress={() => setIng({ name: i.name, slug: i.ingredientSlug })}
                    accessibilityRole="button"
                    accessibilityLabel={`${i.name} ${amount(i)}${ok ? ", 가진 재료" : ""}. 눌러서 대체 재료 보기`}
                    style={({ pressed }) => [styles.ing, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Ionicons name={ok ? "checkmark-circle" : "ellipse-outline"} size={22} color={ok ? (p.dark ? "#7fd09b" : p.olive) : p.muted} />
                    <Text variant="body" style={{ flex: 1 }}>
                      {i.name}
                      {i.note ? <Text variant="caption" color={p.muted}>{`  ${i.note}`}</Text> : null}
                    </Text>
                    <Text variant="bodyBold">{amount(i)}</Text>
                    <Ionicons name="chevron-forward" size={16} color={p.muted} />
                  </Pressable>
                  {product && !paid && !(product.adultOnly && !adult) ? (
                    <View style={[styles.sponsor, glass(p, true)]}>
                      <View style={[styles.adTag, { borderColor: p.muted }]}>
                        <Text variant="caption" color={p.muted}>
                          광고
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
          <SecondaryButton label={added ? "넣었어요 · 장보기 목록 보기" : "장보기 목록에 넣기"} icon={added ? "checkmark" : "cart-outline"} onPress={addShopping} />
          {!ownerOnly ? (
            <SecondaryButton label="레시피 박스에 넣기" icon="folder-open-outline" onPress={() => requireLogin("레시피 박스는 로그인하면 쓸 수 있어요.") && setBoxOpen(true)} />
          ) : null}
          {user && !ownerOnly ? (
            <SecondaryButton label="재고에서 이만큼 빼기" icon="cube-outline" onPress={() => router.push({ pathname: "/inventory", params: { recipeId: String(r.id) } })} />
          ) : null}
          {!fromCache && !ownerOnly ? <CouponChips recipeId={r.id} title="이 레시피 재료 쿠폰" /> : null}
          {!fromCache ? <RecipeToolsCard recipeId={r.id} /> : null}
          <NutritionCard r={r} />
          {!fromCache ? <RecipePairingsCard r={r} /> : null}

          {/* 단계 미리 보기 */}
          <Text variant="h2" style={{ marginTop: 8 }}>
            만드는 순서
          </Text>
          {r.steps.map((s) => (
            <View key={s.order} style={[styles.stepRow, glass(p)]}>
              <View style={[styles.stepNum, { backgroundColor: p.dark ? p.glassStrong : "#ffffff" }]}>
                <Text variant="bodyBold">{String(s.order).padStart(2, "0")}</Text>
              </View>
              <Text variant="body" style={{ flex: 1 }}>
                {s.text}
              </Text>
            </View>
          ))}
          {r.locked ? (
            <Pressable onPress={() => setUnlock(true)} accessibilityRole="button" style={[styles.notice, glass(p)]}>
              <Text variant="bodyBold">
                <Ionicons name="lock-closed" size={16} /> 다음 단계는 잠겨 있어요
              </Text>
              <Text variant="body" color={p.muted}>
                {r.access === "PAID" && r.priceKrw ? `구독하거나 ${won(r.priceKrw)}에 이 레시피만 살 수 있어요.` : "구독하면 모든 단계를 볼 수 있어요."}
              </Text>
            </Pressable>
          ) : null}

          {user ? <NoteCard recipeId={r.id} /> : null}
          {!ownerOnly && !fromCache ? <CookReviews r={r} onReport={setReport} /> : null}

          <TextButton label={more ? "자세히 보기 닫기" : "자세히 보기"} onPress={() => setMore(!more)} />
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
                  {`1인분 ${r.nutrition.kcal}kcal · 탄수화물 ${r.nutrition.carbs}g · 단백질 ${r.nutrition.protein}g · 지방 ${r.nutrition.fat}g · 나트륨 ${r.nutrition.sodiumMg}mg (${r.nutrition.source})`}
                </Text>
              ) : null}
              {r.sources.length ? (
                <Text variant="caption" color={p.muted}>
                  출처: {r.sources.join(" · ")}
                </Text>
              ) : null}
            </View>
          ) : null}

          {shopItems.length ? (
            <FadeIn style={{ gap: 10, marginTop: 8 }}>
              <View style={styles.rowBetween}>
                <Text variant="h2">이 레시피에 쓰는 물건</Text>
                {cartCount ? <TextButton label={`장바구니 ${cartCount}`} onPress={() => router.push("/cart")} /> : null}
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
                      label={did ? "담았어요" : "담기"}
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
              <Text variant="h2">비슷한 레시피</Text>
              <CardGrid items={visibleCards(similar.data, adult, true).slice(0, 3)} />
            </View>
          ) : null}

          {!ownerOnly ? <View style={[styles.tipRow, { borderTopColor: p.divider }]}>
            <Text variant="body" color={p.muted} style={{ flex: 1 }}>
              레시피가 마음에 들었나요?
            </Text>
            <SecondaryButton label="응원하기" icon="heart-outline" onPress={() => setTip(true)} />
          </View> : null}
          {!ownerOnly ? (
            <View style={{ alignItems: "flex-start" }}>
              <TextButton label="이 레시피 신고하기" onPress={() => setReport({ type: "RECIPE", id: r.id })} />
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* 떠 있는 '요리 시작' 알약: 검은 원 ▶ + 세이지 알약 */}
      <View style={[styles.ctaWrap, { bottom: insets.bottom + 16 }]} pointerEvents="box-none">
        <Pressable
          onPress={start}
          accessibilityRole="button"
          accessibilityLabel={r.locked ? "잠금 풀고 요리 시작" : "요리 시작"}
          style={({ pressed }) => [styles.cta, floatingShadow, { backgroundColor: p.sage, opacity: pressed ? 0.88 : 1 }]}
        >
          <View style={styles.ctaPlay}>
            <Ionicons name={r.locked ? "lock-closed" : "play"} size={20} color="#ffffff" />
          </View>
          <Text variant="button" color={p.onSage} numberOfLines={1}>
            {r.locked ? "잠금 풀고 요리 시작" : "요리 시작"}
          </Text>
        </Pressable>
      </View>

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
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: space.screenX, gap: 12 },
  bleed: { marginHorizontal: -space.screenX },
  photoCard: { borderRadius: r5.card, padding: 8 },
  photoTop: { position: "absolute", top: 18, left: 18, right: 18, flexDirection: "row", justifyContent: "space-between" },
  creatorStrip: { position: "absolute", left: 16, right: 16, bottom: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  creator: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin + 4, borderRadius: r5.pill, paddingLeft: 4, paddingRight: 14 },
  avatar: { width: 40, height: 40, borderRadius: 20, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  country: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: r5.pill, paddingHorizontal: 12, paddingVertical: 5 },
  chipTap: { minHeight: size.touchMin },
  notice: { borderRadius: r5.small, padding: 16, gap: 6 },
  facts: { flexDirection: "row", borderRadius: r5.pill, paddingVertical: 6, paddingLeft: 18, paddingRight: 6, alignItems: "center", gap: 10 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepBtn: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2, alignItems: "center", justifyContent: "center" },
  ingRow: { paddingHorizontal: space.screenX, gap: 10 },
  ingCircleWrap: { alignItems: "center", gap: 4, minHeight: size.touchMin },
  ingCircle: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  ingCard: { borderRadius: r5.small, paddingHorizontal: 14, paddingVertical: 6, gap: 2 },
  ing: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin },
  sponsor: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: r5.pill, paddingHorizontal: 12, paddingVertical: 8, marginLeft: 32, marginBottom: 6 },
  adTag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 6 },
  stepRow: { flexDirection: "row", gap: 12, alignItems: "center", borderRadius: r5.small, padding: 10, paddingRight: 16, minHeight: 64 },
  stepNum: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  kv: { flexDirection: "row", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  product: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: r5.small, padding: 10 },
  productImg: { width: 56, height: 56 },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, marginTop: 8 },
  ctaWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  cta: { flexDirection: "row", alignItems: "center", gap: 14, height: 64, borderRadius: r5.pill, padding: 6, paddingRight: 28, minWidth: 220 },
  ctaPlay: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#111413", alignItems: "center", justifyContent: "center" },
});
