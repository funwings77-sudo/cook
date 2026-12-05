import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { BlurView } from "expo-blur";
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
import { IconButton, PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, size, space, usePalette } from "@/ui/theme";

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
      <View style={{ flex: 1, backgroundColor: p.bg }}>
        <TopBar />
        <View style={{ padding: space.screenX, gap: 12 }}>
          {res.loading ? (
            <>
              <Skeleton height={260} />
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
  if (r.adultOnly && !adult) return <View style={{ flex: 1, backgroundColor: p.bg, padding: space.screenX }}><TopBar /><AdultGate /></View>;
  return <RecipeBody r={r} fromCache={!!res.data?.fromCache} paid={paid} reload={res.reload} />;
}

function TopBar() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: space.screenX }}>
      <IconButton icon="chevron-back" label="이전" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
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

  const heroH = Math.round(height * 0.4);
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + insets.bottom }} contentInsetAdjustmentBehavior="never">
        <Cover uri={r.coverUrl} category={r.category} style={{ height: heroH, width: "100%" }} />
        <View style={[styles.sheet, { backgroundColor: p.bg }]}>
          {fromCache ? <OfflineBanner /> : null}
          <View style={styles.chips}>
            <View style={[styles.country, { borderColor: p.line, borderWidth: 1 }]}>
              <Text variant="caption">{countryName[r.country] ?? r.country}</Text>
            </View>
            {r.verified ? (
              <View style={[styles.country, { borderColor: p.line, borderWidth: 1 }]}>
                <Ionicons name="shield-checkmark" size={14} color={p.olive} />
                <Text variant="caption">전문가 검수</Text>
              </View>
            ) : null}
            {r.region ? (
              <Pressable
                onPress={() => router.push({ pathname: "/search", params: { mode: "country", country: r.country, region: r.region } })}
                accessibilityRole="button"
                accessibilityLabel={`${r.region} 향토 레시피 더 보기`}
                style={[styles.country, styles.chipTap, { borderColor: p.line, borderWidth: 1 }]}
              >
                <Ionicons name="location-outline" size={14} color={p.text} />
                <Text variant="caption">{r.region}</Text>
              </Pressable>
            ) : null}
            <SponsorBadge sponsor={r.sponsor} />
          </View>
          <Text variant="serif" accessibilityRole="header">
            {r.title}
          </Text>
          <Text variant="body" color={p.muted}>
            {r.summary}
          </Text>
          {ownerOnly ? (
            <View style={[styles.notice, { borderColor: p.line, borderWidth: 1 }]}>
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
          ) : (
            <Pressable
              onPress={() => router.push({ pathname: "/creators/[handle]", params: { handle: r.creator.handle } })}
              accessibilityRole="link"
              accessibilityLabel={`${r.creator.displayName} 크리에이터 페이지`}
              style={styles.creator}
            >
              <Text variant="caption" color={p.muted} style={{ textDecorationLine: "underline" }}>
                {r.creator.displayName}
                {r.creator.verified ? " · 인증 크리에이터" : ""}
              </Text>
            </Pressable>
          )}
          <RecipeBadges r={r} compact />
          {r.allergens?.length ? (
            <Text variant="caption" color={p.muted}>
              알레르기 유발 재료: {r.allergens.map((a) => allergenLabel[a]).join(", ")}
              {r.course ? ` · ${courseLabel[r.course]}` : ""}
            </Text>
          ) : null}

          {r.adultOnly ? (
            <View style={[styles.notice, { borderColor: p.line, borderWidth: 1 }]}>
              <Text variant="bodyBold">술을 빚기 전에 꼭 읽어요</Text>
              <Text variant="body" color={p.muted}>
                식약처 안전 수칙을 지켜요: 독성 원료(백선피·만병초·초오·자리공)는 쓰지 않고, 깨끗이 소독한 병을 써요. 집에서 증류하는 방법은 다루지 않아요.
              </Text>
              <Text variant="body" color={p.muted}>
                판매하려면 주류 제조면허가 필요해요.
              </Text>
            </View>
          ) : null}

          {/* 사실 3칸 */}
          <View style={[styles.facts, { borderColor: p.line, borderWidth: 1 }]}>
            <Fact label="시간" value={minutesLabel(r.minutes)} />
            <View style={[styles.vline, { backgroundColor: p.line }]} />
            <Fact label="난이도" value={levelLabel[r.level]} />
            <View style={[styles.vline, { backgroundColor: p.line }]} />
            <View style={styles.fact}>
              <Text variant="caption" color={p.muted}>
                인분
              </Text>
              <View style={styles.stepper}>
                <Pressable accessibilityRole="button" accessibilityLabel="인분 줄이기" onPress={() => setServings((s) => Math.max(1, s - 1))} style={styles.stepBtn} hitSlop={4}>
                  <Ionicons name="remove" size={20} color={p.text} />
                </Pressable>
                <Text variant="bodyBold" accessibilityLabel={`${servings}인분`}>
                  {servings}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="인분 늘리기" onPress={() => setServings((s) => Math.min(20, s + 1))} style={styles.stepBtn} hitSlop={4}>
                  <Ionicons name="add" size={20} color={p.text} />
                </Pressable>
              </View>
            </View>
          </View>

          {avoidHits.length ? (
            <View style={[styles.notice, { borderColor: p.text, borderWidth: 1 }]}>
              <Text variant="bodyBold">
                <Ionicons name="alert-circle-outline" size={16} /> 못 먹는 재료가 들어 있어요
              </Text>
              <Text variant="body" color={p.muted}>
                {avoidHits.join(", ")}
              </Text>
            </View>
          ) : null}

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
          <View style={{ gap: 2 }}>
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
                    <Ionicons name={ok ? "checkmark-circle" : "ellipse-outline"} size={22} color={ok ? (p.dark ? "#7fd09b" : p.olive) : p.line} />
                    <Text variant="body" style={{ flex: 1 }}>
                      {i.name}
                      {i.note ? <Text variant="caption" color={p.muted}>{`  ${i.note}`}</Text> : null}
                    </Text>
                    <Text variant="bodyBold">{amount(i)}</Text>
                    <Ionicons name="chevron-forward" size={16} color={p.muted} />
                  </Pressable>
                  {product && !paid && !(product.adultOnly && !adult) ? (
                    <View style={[styles.sponsor, { borderColor: p.line, borderWidth: 1 }]}>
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
            <View key={s.order} style={styles.stepRow}>
              <View style={[styles.stepNum, { borderColor: p.line, borderWidth: 1 }]}>
                <Text variant="bodyBold">{s.order}</Text>
              </View>
              <Text variant="body" style={{ flex: 1 }}>
                {s.text}
              </Text>
            </View>
          ))}
          {r.locked ? (
            <Pressable onPress={() => setUnlock(true)} accessibilityRole="button" style={[styles.notice, { borderColor: p.line, borderWidth: 1 }]}>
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
            <View style={[styles.notice, { borderColor: p.line, borderWidth: 1 }]}>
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
                  <View key={x.id} style={[styles.product, { borderColor: p.line }]}>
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

          {!ownerOnly ? <View style={[styles.tipRow, { borderTopColor: p.line }]}>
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

      {/* 사진 위 유리 원형 버튼 */}
      <View style={[styles.glassRow, { top: insets.top + 8 }]} pointerEvents="box-none">
        <GlassButton icon="chevron-back" label="이전" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {!ownerOnly ? (
            <GlassButton icon="folder-open-outline" label="레시피 박스에 넣기" onPress={() => requireLogin("레시피 박스는 로그인하면 쓸 수 있어요.") && setBoxOpen(true)} />
          ) : null}
          <GlassButton icon={saved ? "bookmark" : "bookmark-outline"} label={saved ? "저장 취소" : "저장"} onPress={toggleSave} />
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: p.bg }]}>
        <PrimaryButton label={r.locked ? "잠금 풀고 요리 시작" : "요리 시작"} large onPress={start} />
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

function Fact({ label, value }: { label: string; value: string }) {
  const p = usePalette();
  return (
    <View style={styles.fact}>
      <Text variant="caption" color={p.muted}>
        {label}
      </Text>
      <Text variant="bodyBold">{value}</Text>
    </View>
  );
}

function GlassButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.glass}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <Ionicons name={icon} size={22} color="#fff" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { marginTop: -radius.sheet, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingHorizontal: space.screenX, paddingTop: 22, gap: 12 },
  chips: { flexDirection: "row", gap: 8 },
  country: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.chip, paddingHorizontal: 12, paddingVertical: 4 },
  chipTap: { minHeight: size.touchMin },
  notice: { borderRadius: radius.card, padding: 16, gap: 6 },
  facts: { flexDirection: "row", borderRadius: radius.card, paddingVertical: 12, alignItems: "center" },
  fact: { flex: 1, alignItems: "center", gap: 2 },
  vline: { width: StyleSheet.hairlineWidth, alignSelf: "stretch" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 2 },
  stepBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  ing: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin },
  sponsor: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.small, padding: 10, marginLeft: 32, marginBottom: 6 },
  adTag: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6 },
  stepRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  stepNum: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  kv: { flexDirection: "row", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  creator: { minHeight: size.touchMin, justifyContent: "center", alignSelf: "flex-start" },
  product: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: radius.small, padding: 10 },
  productImg: { width: 56, height: 56 },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, marginTop: 8 },
  glassRow: { position: "absolute", left: space.screenX, right: space.screenX, flexDirection: "row", justifyContent: "space-between" },
  glass: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.2)" },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.screenX, paddingTop: 10 },
});
