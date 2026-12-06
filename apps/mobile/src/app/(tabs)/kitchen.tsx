import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { countryName, levelLabel, won, type AiPantryRecipeResult, t, tk, intlLocale } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { setPendingImport } from "@/lib/draft";
import { haptic } from "@/lib/haptics";
import { PANTRY_ITEMS } from "@/lib/ingredients";
import { batchEmoji, dayLabel } from "@/lib/labels";
import { useOnline } from "@/lib/network";
import { syncBatchNotifications } from "@/lib/notifications";
import { cacheSavedDetails, cookedStore, pantryStore, savedCards, usePantry, useSavedMap } from "@/lib/offline";
import { addEntry, guessZone, reconcileWithLegacy, toggleEntry, useEntries, usePantryEntriesReady, ZONES } from "@/lib/pantryEntries";
import { minutesLabel, visibleCards } from "@/lib/recipes";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { addShoppingItem, useShoppingState } from "@/lib/shopping";
import { useStore } from "@/lib/store";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { CardGrid } from "@/ui/CardGrid";
import { Cover } from "@/ui/Cover";
import { FadeIn } from "@/ui/FadeIn";
import { Field } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen, Section } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

const TILES = [
  { key: "shopping", label: tk("장보기"), icon: "cart-outline", href: "/shopping" },
  { key: "meal", label: tk("식단"), icon: "calendar-outline", href: "/meal-plan" },
  { key: "batch", label: tk("발효"), icon: "flask-outline", href: "/batch/new" },
  { key: "tools", label: tk("도구"), icon: "calculator-outline", href: "/tools" },
] as const;

const KITCHEN_ROWS = [
  { key: "inventory", label: tk("재고"), sub: tk("누룩·몰트·밀가루 남은 양과 기한"), icon: "cube-outline", href: "/inventory", login: true },
  { key: "brew", label: tk("양조 레시피"), sub: tk("공유된 기록을 내 병으로 복사"), icon: "library-outline", href: "/brew-recipes", login: false },
  { key: "barcode", label: tk("바코드"), sub: tk("포장 숫자로 상품 찾기 · 냉장고에 넣기"), icon: "barcode-outline", href: "/barcode", login: false },
] as const;

/** 내 주방: 바로가기(장보기·식단·발효·도구) · 가진 재료 → AI 레시피 · 저장한 레시피 · 발효 중인 병 · 만든 기록. */
export default function Kitchen() {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const online = useOnline();
  const pantry = usePantry();
  const savedMap = useSavedMap();
  const shopping = useShoppingState();
  const cooked = useStore(cookedStore, (s) => s);
  const toBuy = shopping.list.items.filter((i) => !i.checked);

  // ── 가진 재료: v5 냉장고(두는 곳·양·기한)와 이름 목록을 함께 맞추고, 로그인이면 잠시 뒤 서버에 저장
  const entriesReady = usePantryEntriesReady();
  const entries = useEntries();
  useEffect(() => {
    if (entriesReady) reconcileWithLegacy();
  }, [pantry, entriesReady]);
  const zoneCounts = useMemo(() => {
    const c: Record<string, number> = {};
    entries.forEach((e) => (c[e.zone] = (c[e.zone] ?? 0) + 1));
    return c;
  }, [entries]);
  const togglePantry = (name: string) => {
    haptic.tap();
    toggleEntry(name, guessZone(name));
  };
  const [extra, setExtra] = useState("");
  const addExtra = () => {
    const n = extra.trim();
    if (!n) return;
    if (addEntry({ name: n, zone: guessZone(n) })) haptic.tap();
    setExtra("");
  };
  const custom = pantry.filter((n) => !PANTRY_ITEMS.some((i) => i.name === n));

  // ── AI 레시피: 가진 재료로 맞는 레시피 + 새 아이디어
  const [ai, setAi] = useState<AiPantryRecipeResult | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [maxMin, setMaxMin] = useState<number | undefined>();
  const suggest = async () => {
    if (!requireLogin(t("가진 재료로 추천을 받으려면 로그인이 필요해요."))) return;
    setAiBusy(true);
    setAiErr(null);
    try {
      api.pantry.set(pantryStore.get()).catch(() => undefined);
      setAi(await api.ai.pantryRecipe({ ingredients: pantryStore.get(), maxMinutes: maxMin }));
      haptic.success();
    } catch (e) {
      const k = errorKind(e);
      if (k === "limit" || k === "plan") router.push({ pathname: "/paywall", params: { reason: "ai" } });
      else if (k === "aiUnavailable") setAiErr(t("AI 도우미가 잠시 쉬고 있어요. 조금 뒤에 다시 해 주세요."));
      else setAiErr(errorMessage(e));
    } finally {
      setAiBusy(false);
    }
  };
  // 홈 입력창의 'AI 추천'으로 들어오면 한 번 바로 실행
  const { ai: aiParam } = useLocalSearchParams<{ ai?: string }>();
  const aiAuto = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (aiParam === "1" && aiAuto.current !== aiParam && pantry.length > 0) {
      aiAuto.current = aiParam;
      router.setParams({ ai: undefined });
      suggest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiParam]);

  // ── 저장한 레시피: 기기 저장분 + (온라인) 서버 목록. 서버 저장분은 기기에도 받아 둔다(오프라인용).
  const serverSaved = useAsync(() => api.recipes.saved(), [user?.id, online], !!user && online);
  useEffect(() => {
    if (serverSaved.data?.length) cacheSavedDetails(serverSaved.data, (id) => api.recipes.get(id)).catch(() => undefined);
  }, [serverSaved.data]);
  const saved = useMemo(() => {
    const local = savedCards(savedMap);
    const ids = new Set(local.map((r) => r.id));
    return visibleCards([...local, ...(serverSaved.data ?? []).filter((r) => !ids.has(r.id))], adult, true);
  }, [savedMap, serverSaved.data, adult]);

  // ── 발효 중인 병
  const batches = useAsync(() => api.batches.list(), [user?.id], !!user && online);
  useFocusEffect(
    useCallback(() => {
      if (user && online) batches.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, online]),
  );
  useEffect(() => {
    if (batches.data) syncBatchNotifications(batches.data).catch(() => undefined);
  }, [batches.data]);
  const active = (batches.data ?? []).filter((b) => b.status === "ACTIVE");

  const cooks = useAsync(() => api.cooks.list(), [user?.id, online], !!user && online);

  return (
    <Screen tabs back topTitle={t("내 주방")} headline={{ soft: t("오늘 냉장고에"), strong: t("뭐가 있나요?") }}>
      <View style={styles.tiles}>
        {TILES.map((tile) => (
          <Pressable
            key={tile.key}
            onPress={() => (tile.key === "meal" || tile.key === "batch") && !requireLogin(t("로그인하면 쓸 수 있어요.")) ? undefined : router.push(tile.href)}
            accessibilityRole="button"
            accessibilityLabel={tile.key === "shopping" && toBuy.length ? t("{label}, 살 것 {n}개", { label: t(tile.label), n: toBuy.length }) : t(tile.label)}
            style={({ pressed }) => [styles.tile, glass(p), { opacity: pressed ? 0.8 : 1 }]}
          >
            <Ionicons name={tile.icon} size={26} color={p.text} />
            <Text variant="bodyBold">{t(tile.label)}</Text>
            {tile.key === "shopping" && toBuy.length ? (
              <View style={[styles.badge, { backgroundColor: p.olive }]}>
                <Text variant="caption" color={p.onOlive}>
                  {toBuy.length}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
      <View style={[styles.list, glass(p)]}>
        {KITCHEN_ROWS.map((row, i) => (
          <View key={row.key}>
            {i > 0 ? <View style={[styles.divider, { backgroundColor: p.divider }]} /> : null}
            <Pressable
              onPress={() => (row.login && !requireLogin(t("로그인하면 쓸 수 있어요.")) ? undefined : router.push(row.href))}
              accessibilityRole="button"
              accessibilityLabel={`${t(row.label)}, ${t(row.sub)}`}
              style={({ pressed }) => [styles.navRow, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Ionicons name={row.icon} size={22} color={p.text} />
              <View style={{ flex: 1 }}>
                <Text variant="body">{t(row.label)}</Text>
                <Text variant="caption" color={p.muted}>
                  {t(row.sub)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={p.muted} />
            </Pressable>
          </View>
        ))}
      </View>
      {toBuy.length ? (
        <Pressable onPress={() => router.push("/shopping")} accessibilityRole="button" style={[styles.shopSum, { backgroundColor: p.surface }]}>
          <Ionicons name="cart-outline" size={20} color={p.text} />
          <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
            {t("살 것 {n}개", { n: toBuy.length })} · {toBuy.slice(0, 3).map((i) => i.name).join(", ")}
            {toBuy.length > 3 ? " …" : ""}
          </Text>
          {shopping.list.estTotalKrw ? (
            <Text variant="caption" color={p.muted}>
              {t("{amount} 추정", { amount: won(shopping.list.estTotalKrw) })}
            </Text>
          ) : null}
        </Pressable>
      ) : null}

      <Section title={t("가진 재료")} action={<Text variant="caption" color={p.muted}>{t("{n}개 골랐어요", { n: pantry.length })}</Text>}>
        <Pressable
          onPress={() => router.navigate("/fridge")}
          accessibilityRole="button"
          accessibilityLabel={`${t("지금 만들 수 있는 요리 보기.")} ${ZONES.map((z) => t("{label} {n}개", { label: t(z.label), n: zoneCounts[z.key] ?? 0 })).join(", ")}`}
          style={({ pressed }) => [styles.cookNow, glass(p), { opacity: pressed ? 0.85 : 1 }]}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="bodyBold">{t("지금 만들 수 있는 요리")}</Text>
            <Text variant="caption" color={p.muted} numberOfLines={1}>
              {ZONES.map((z) => `${t(z.label)} ${zoneCounts[z.key] ?? 0}`).join(" · ")}
            </Text>
          </View>
          <View style={[styles.cookNowArrow, { backgroundColor: p.sage }]}>
            <Ionicons name="arrow-forward" size={20} color={p.onSage} />
          </View>
        </Pressable>
        <View style={styles.grid}>
          {PANTRY_ITEMS.map((it) => {
            const on = pantry.includes(it.name);
            return (
              <Pressable
                key={it.name}
                onPress={() => togglePantry(it.name)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={t(it.name)}
                style={[styles.pantry, on ? { backgroundColor: p.olive, borderColor: p.olive, borderWidth: 1 } : glass(p)]}
              >
                <Text style={{ fontSize: 26 }}>{it.emoji}</Text>
                <Text variant="caption" color={on ? p.onOlive : p.text} numberOfLines={1}>
                  {t(it.name)}
                </Text>
                {on ? <Ionicons name="checkmark-circle" size={16} color={p.onOlive} style={styles.check} /> : null}
              </Pressable>
            );
          })}
        </View>
        {custom.length ? (
          <View style={styles.wrapRow}>
            {custom.map((n) => (
              <Pressable key={n} onPress={() => togglePantry(n)} accessibilityRole="button" accessibilityLabel={t("{name} 빼기", { name: n })} style={[styles.customChip, { backgroundColor: p.olive }]}>
                <Text variant="caption" color={p.onOlive}>
                  {n}
                </Text>
                <Ionicons name="close" size={14} color={p.onOlive} />
              </Pressable>
            ))}
          </View>
        ) : null}
        <Field placeholder={t("다른 재료 더하기 (예: 애호박)")} value={extra} onChangeText={setExtra} onSubmitEditing={addExtra} returnKeyType="done" accessibilityLabel={t("다른 재료 더하기")} />
        <View style={styles.wrapRow}>
          {[undefined, 15, 30].map((m) => (
            <Pressable
              key={String(m)}
              onPress={() => setMaxMin(m)}
              accessibilityRole="radio"
              accessibilityState={{ selected: maxMin === m }}
              style={[styles.timeChip, { borderColor: maxMin === m ? p.text : p.line }]}
            >
              <Text variant="caption">{m ? t("{n}분 안에", { n: m }) : t("시간 상관없이")}</Text>
            </Pressable>
          ))}
        </View>
        <PrimaryButton label={t("이걸로 만들 수 있는 것 보여 줘")} onPress={suggest} loading={aiBusy} disabled={pantry.length === 0 || !online} />
        {!online ? (
          <Text variant="caption" color={p.muted}>
            {t("인터넷에 연결되면 추천을 받을 수 있어요.")}
          </Text>
        ) : null}
        {aiErr ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {aiErr}
          </Text>
        ) : null}
        {aiBusy && !ai ? (
          <View style={{ gap: 10 }}>
            <Skeleton height={92} />
            <Skeleton height={92} />
          </View>
        ) : null}
        {ai ? <AiResult ai={ai} adult={adult} /> : null}
      </Section>

      <Section title={t("저장한 레시피")} action={user ? <TextButton label={t("레시피 박스")} onPress={() => router.push("/collections")} /> : undefined}>
        {saved.length ? (
          <CardGrid items={saved} />
        ) : serverSaved.loading ? (
          <Skeleton height={120} />
        ) : (
          <EmptyState icon="bookmark-outline" title={t("저장한 레시피가 없어요")} body={t("레시피에서 책갈피를 누르면 인터넷이 없어도 볼 수 있어요.")} />
        )}
      </Section>

      <Section title={t("발효 중인 병")} action={user ? <TextButton label={t("새 병 시작")} onPress={() => router.push("/batch/new")} /> : undefined}>
        {!user ? (
          <EmptyState
            icon="flask-outline"
            title={t("발효 기록은 로그인하면 써요")}
            body={t("며칠째인지, 다음에 뭘 할지 알림으로 알려 드려요.")}
            action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("발효 기록을 쓰려면 로그인이 필요해요."))} />}
          />
        ) : batches.loading && !batches.data ? (
          <Skeleton height={80} />
        ) : batches.error ? (
          <ErrorState error={batches.error} onRetry={batches.reload} compact />
        ) : active.length ? (
          active.map((b) => (
            <Pressable
              key={b.id}
              onPress={() => router.push({ pathname: "/batch/[id]", params: { id: String(b.id) } })}
              accessibilityRole="button"
              accessibilityLabel={`${b.name}, ${t("{n}일째", { n: b.day })}${b.nextAction ? t(", 다음 할 일 {text}", { text: b.nextAction.text }) : ""}`}
              style={({ pressed }) => [styles.jar, glass(p), { opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={{ fontSize: 30 }}>{batchEmoji(b.kind)}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyBold">{b.name}</Text>
                <Text variant="body">{t("{n}일째", { n: b.day })}</Text>
                {b.nextAction ? (
                  <Text variant="caption" color={p.muted}>
                    {t("다음: {date} · {text}", { date: dayLabel(b.nextAction.at), text: b.nextAction.text })}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={22} color={p.muted} />
            </Pressable>
          ))
        ) : (
          <EmptyState icon="flask-outline" title={t("발효 중인 병이 없어요")} body={t("김치·장·스타터를 담그면 여기서 날짜를 세 줘요.")} />
        )}
      </Section>

      {cooks.data && cooks.data.length ? (
        <Section title={t("만든 요리 기록")}>
          {cooks.data.slice(0, 6).map((c) => (
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(c.recipe.id) } })}
              accessibilityRole="button"
              style={styles.cookedRow}
            >
              <Cover uri={c.photoUrl ?? c.recipe.coverUrl} category={c.recipe.category} style={styles.cookedImg} rounded={10} />
              <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {c.recipe.title}
              </Text>
              <Text variant="caption" color={p.muted}>
                {new Date(c.cookedAt).toLocaleDateString(intlLocale(), { month: "numeric", day: "numeric" })}
                {c.rating ? ` · ★${c.rating}` : ""}
              </Text>
            </Pressable>
          ))}
        </Section>
      ) : cooked.length ? (
        <Section title={t("만든 요리 기록")}>
          {cooked.slice(0, 5).map((c, i) => (
            <View key={`${c.recipeId}-${c.at}-${i}`} style={styles.cookedRow}>
              <Ionicons name="checkmark-done" size={20} color={p.success} />
              <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {c.title}
              </Text>
              <Text variant="caption" color={p.muted}>
                {new Date(c.at).toLocaleDateString(intlLocale(), { month: "numeric", day: "numeric" })}
                {c.rating ? ` · ★${c.rating}` : ""}
              </Text>
            </View>
          ))}
        </Section>
      ) : null}
    </Screen>
  );
}

function AiResult({ ai, adult }: { ai: AiPantryRecipeResult; adult: boolean }) {
  const p = usePalette();
  const [listed, setListed] = useState(false);
  const matches = visibleCards(ai.matches, adult, true);
  const idea = ai.idea;
  return (
    <FadeIn style={{ gap: 10 }}>
      <Text variant="caption" color={p.muted}>
        {ai.engine === "AI" ? t("AI가 골랐어요") : t("재료가 맞는 순서로 골랐어요")} · {t("이번 달 남은 추천 {n}번", { n: ai.remaining })}
      </Text>
      {matches.map((r) => (
        <ResultCard
          key={r.id}
          title={r.title}
          summary={`${countryName[r.country] ?? r.country} · ${minutesLabel(r.minutes)} · ${levelLabel[r.level]}${r.haveCount !== undefined ? ` · ${t("재료 {total}개 중 {have}개 있어요", { total: r.totalIngredients, have: r.haveCount })}` : ""}`}
          actions={
            <>
              <SecondaryButton label={t("레시피 보기")} icon="book-outline" onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } })} />
              {r.access === "FREE" ? <SecondaryButton label={t("바로 요리")} icon="flame-outline" onPress={() => router.push({ pathname: "/cook/[id]", params: { id: String(r.id) } })} /> : null}
            </>
          }
        >
          <Cover uri={r.coverUrl} category={r.category} dish={r} style={{ width: "100%", aspectRatio: 2.2 }} rounded={radius.small} />
        </ResultCard>
      ))}
      {idea ? (
        <ResultCard
          icon="sparkles-outline"
          title={t("새 아이디어 · {title}", { title: idea.title })}
          summary={[idea.summary, idea.minutes ? minutesLabel(idea.minutes) : "", t("{n}단계", { n: idea.steps.length })].filter(Boolean).join(" · ")}
          actions={
            <>
              <SecondaryButton
                label={t("내 레시피로 저장")}
                icon="create-outline"
                onPress={() => {
                  const { missing: _m, ...draft } = idea;
                  setPendingImport({ draft, source: "TEXT", engine: ai.engine === "AI" ? "AI" : "RULES", warnings: [t("AI가 만든 아이디어예요. 양과 시간을 확인해 주세요.")] });
                  router.push("/my-recipes/edit");
                }}
              />
              {idea.missing.length ? (
                <SecondaryButton
                  label={listed ? t("장보기에 넣었어요") : t("없는 재료 장보기에")}
                  icon={listed ? "checkmark" : "cart-outline"}
                  onPress={() => {
                    if (listed) return router.push("/shopping");
                    idea.missing.forEach((m) => addShoppingItem(m));
                    haptic.tap();
                    setListed(true);
                  }}
                />
              ) : null}
            </>
          }
        >
          {idea.missing.length ? (
            <Text variant="caption" color={p.muted}>
              {t("더 있으면 좋은 재료: {items}", { items: idea.missing.join(", ") })}
            </Text>
          ) : null}
        </ResultCard>
      ) : null}
      {!matches.length && !idea ? <ResultCard icon="search-outline" title={t("딱 맞는 요리를 못 찾았어요")} summary={t("재료를 몇 개 더 골라 볼까요?")} /> : null}
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", gap: 8 },
  list: { borderWidth: 1, borderRadius: 28, paddingHorizontal: 16 },
  navRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 6 },
  divider: { height: StyleSheet.hairlineWidth },
  tile: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1, borderRadius: radius.card, paddingVertical: 14, minHeight: 84 },
  badge: { position: "absolute", top: 6, right: 6, minWidth: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  shopSum: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radius.small, paddingHorizontal: 14, minHeight: size.buttonH },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cookNow: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.card, paddingVertical: 10, paddingLeft: 16, paddingRight: 8, minHeight: 64 },
  cookNowArrow: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  pantry: { width: "23.5%", aspectRatio: 0.95, minHeight: size.touchMin, borderRadius: radius.small, alignItems: "center", justifyContent: "center", gap: 2 },
  check: { position: "absolute", top: 6, right: 6 },
  customChip: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.chip, paddingHorizontal: 12, minHeight: size.touchMin },
  timeChip: { borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: 14, minHeight: size.touchMin, justifyContent: "center" },
  jar: { flexDirection: "row", gap: 12, alignItems: "center", borderRadius: radius.card, padding: 14, borderWidth: 1, minHeight: size.buttonH },
  cookedImg: { width: 40, height: 40 },
  cookedRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 },
});
