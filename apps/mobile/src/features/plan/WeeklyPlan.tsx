import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { t, tk, won, type MealEntry, type MealPlan, type MealSlot, type RecipeCard } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { MEAL_SLOTS, mealSlotLabel } from "@/lib/labels";
import { savedCards, useSavedMap } from "@/lib/offline";
import { isAd, minutesLabel, visibleCards } from "@/lib/recipes";
import { requireLogin, useIsAdult, useIsPaid, useUser } from "@/lib/session";
import { shoppingV3, toggleShoppingItem, useShoppingState } from "@/lib/shopping";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, glass, r5, size, space, usePalette } from "@/ui/theme";
import { IconCircle, TopBar } from "@/ui/V5";
import { CheckBox, ProgressRing, SectionHead } from "@/ui/V6";
import { SuggestSheet } from "./SuggestSheet";

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
function mondayOf(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // 월=0
  return x;
}
const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const WEEKDAYS = [tk("월"), tk("화"), tk("수"), tk("목"), tk("금"), tk("토"), tk("일")];
const NTH = [tk("첫째"), tk("둘째"), tk("셋째"), tk("넷째"), tk("다섯째")];
/** "12월 첫째 주": 그 주 목요일이 속한 달 기준. */
function weekLabel(monday: string) {
  const thu = parse(addDays(monday, 3));
  const nth = NTH[Math.floor((thu.getDate() - 1) / 7)];
  return t("{m}월 {nth} 주", { m: thu.getMonth() + 1, nth: nth ? t(nth) : "" });
}
/** 지금 시각의 끼니(오늘 줄 강조용). */
function slotNow(d = new Date()): MealSlot {
  const h = d.getHours();
  if (h >= 5 && h < 10) return "BREAKFAST";
  if (h >= 10 && h < 15) return "LUNCH";
  if (h >= 15 && h < 17) return "SNACK";
  if (h >= 17 && h < 22) return "DINNER";
  return "SNACK";
}

type Cell = { date: string; slot: MealSlot; meals: MealEntry[] };

/**
 * 주간 식단(v6.1, DESIGN.md 12.2): "주간 식단" + 주 바꾸기 → 요일 머리(오늘 orange 점) →
 * 끼니 줄(아침·점심·저녁·간식)마다 7칸 원형 사진(빈 칸 = 점선 '+') → 장보기 리스트(진행 원 + 체크).
 */
export function WeeklyPlan({ back }: { back?: boolean }) {
  const p = usePalette();
  const user = useUser();
  const paid = useIsPaid();
  const { width } = useWindowDimensions();
  const today = ymd(new Date());
  const thisWeek = ymd(mondayOf(new Date()));
  const [week, setWeek] = useState(thisWeek);
  const res = useAsync(() => api.mealPlan.get(week), [week, user?.id], !!user);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [cell, setCell] = useState<Cell | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [undo, setUndo] = useState<MealEntry | null>(null);
  useEffect(() => setPlan(res.data ?? null), [res.data]);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  const mealsOf = (date: string, slot: MealSlot) => plan?.days.find((d) => d.date === date)?.meals.filter((m) => m.slot === slot) ?? [];
  const nowSlot = slotNow();
  const isThisWeek = week === thisWeek;

  // 7칸이 좁으면(칸 48 미만) 가로로 넘긴다 — 터치 48 지키기
  const avail = Math.min(width, 440) - space.screenX * 2 - 20;
  const col = Math.max(size.touchMin, Math.floor(avail / 7));
  const gridW = col * 7;
  const thumb = Math.min(44, col - 6);

  const topBar = (
    <TopBar
      back={back}
      right={<IconCircle icon="calendar-outline" label={isThisWeek ? t("이번 주") : t("이번 주로 돌아가기")} onPress={() => setWeek(thisWeek)} />}
    />
  );

  if (!user) {
    return (
      <Screen tabs={!back} topBar={topBar} headline={{ strong: t("주간 식단") }} subtitle={t("한 주 끼니를 한눈에 짜요")}>
        <EmptyState icon="calendar-outline" title={t("로그인하면 식단을 짤 수 있어요")} action={<SecondaryButton label={t("로그인")} onPress={() => requireLogin(t("식단은 로그인하면 쓸 수 있어요."))} />} />
        <ShoppingCard />
      </Screen>
    );
  }

  const remove = async (e: MealEntry) => {
    setMsg(null);
    try {
      setPlan(await api.mealPlan.remove(e.id));
      haptic.tap();
      setUndo(e);
      setTimeout(() => setUndo((u) => (u?.id === e.id ? null : u)), 5000);
    } catch (err) {
      setMsg(errorMessage(err));
    }
  };
  const restore = async () => {
    if (!undo) return;
    const e = undo;
    setUndo(null);
    try {
      setPlan(await api.mealPlan.add({ date: e.date, slot: e.slot, recipeId: e.recipe.id, servings: e.servings }));
    } catch (err) {
      setMsg(errorMessage(err));
    }
  };
  const toShopping = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const list = await api.mealPlan.toShopping(week);
      if (shoppingV3.get().pending.length === 0) shoppingV3.set((s) => ({ ...s, list, syncedAt: new Date().toISOString(), ownerId: user.id }));
      haptic.success();
      setMsg(t("이 주 재료를 장보기 리스트에 넣었어요."));
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const hasMeals = !!plan?.days.some((d) => d.meals.length);

  return (
    <Screen tabs={!back} topBar={topBar} refreshing={false} onRefresh={res.reload}>
      {/* 큰 제목 + 주 이름(‹ ›) */}
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text variant="display" accessibilityRole="header">
            {t("주간 식단")}
          </Text>
          <Text variant="body" color={p.muted}>
            {weekLabel(week)}
            {isThisWeek ? t(" · 이번 주") : ""}
          </Text>
        </View>
        <IconCircle icon="chevron-back" label={t("지난주")} onPress={() => setWeek(addDays(week, -7))} />
        <IconCircle icon="chevron-forward" label={t("다음 주")} onPress={() => setWeek(addDays(week, 7))} />
      </View>

      {res.loading && !plan ? (
        <Skeleton height={360} radius={r5.small} />
      ) : res.error && !plan ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : (
        <ScrollView horizontal scrollEnabled={gridW > avail + 1} showsHorizontalScrollIndicator={false} contentContainerStyle={{ minWidth: "100%" }}>
          <View style={{ gap: 10, width: gridW + 20 }}>
            {/* 요일 머리 */}
            <View style={[styles.weekHead, { paddingHorizontal: 10 }]}>
              {days.map((d, i) => {
                const isToday = d === today;
                return (
                  <View key={d} style={[styles.dayHead, { width: col }]} accessible accessibilityLabel={`${t("{wd}요일 {d}일", { wd: t(WEEKDAYS[i]), d: parse(d).getDate() })}${isToday ? t(", 오늘") : ""}`}>
                    <Text variant="caption" color={isToday ? p.accent : p.muted} style={isToday ? { fontFamily: fonts.bold } : undefined}>
                      {t(WEEKDAYS[i])}
                    </Text>
                    <Text variant="bodyBold" color={isToday ? p.text : p.muted} style={{ fontSize: 15 }}>
                      {parse(d).getDate()}
                    </Text>
                    <View style={[styles.todayDot, { backgroundColor: isToday ? p.accent : "transparent" }]} />
                  </View>
                );
              })}
            </View>

            {/* 끼니 줄 */}
            {MEAL_SLOTS.map((slot) => {
              const current = isThisWeek && slot === nowSlot;
              return (
                <View key={slot} style={[styles.slotCard, glass(p), current && { borderColor: p.accent, borderWidth: 1.5 }]}>
                  <Text variant="caption" color={current ? p.accent : p.muted} style={styles.slotLabel}>
                    {mealSlotLabel[slot]}
                    {current ? t(" · 지금") : ""}
                  </Text>
                  <View style={styles.slotRow}>
                    {days.map((d, i) => {
                      const meals = mealsOf(d, slot);
                      const m = meals[0];
                      const label = t("{wd}요일 {slot}", { wd: t(WEEKDAYS[i]), slot: mealSlotLabel[slot] });
                      return (
                        <Pressable
                          key={d}
                          onPress={() => {
                            haptic.tap();
                            setCell({ date: d, slot, meals });
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={m ? `${label}, ${meals.map((x) => x.recipe.title).join(", ")}` : t("{label}, 비어 있음. 눌러서 넣기", { label })}
                          style={({ pressed }) => [styles.cell, { width: col, opacity: pressed ? 0.7 : 1 }]}
                        >
                          {m ? (
                            <View>
                              <Cover uri={m.recipe.coverUrl} category={m.recipe.category} rounded={thumb / 2} style={{ width: thumb, height: thumb }} />
                              {meals.length > 1 ? (
                                <View style={[styles.more, { backgroundColor: p.accent, borderColor: p.surface }]}>
                                  <Text variant="caption" color={p.onAccent} style={styles.moreText}>
                                    +{meals.length - 1}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          ) : (
                            <View style={[styles.empty, { width: thumb, height: thumb, borderRadius: thumb / 2, borderColor: p.faint }]}>
                              <Ionicons name="add" size={18} color={p.muted} />
                            </View>
                          )}
                          <Text variant="caption" color={m ? p.text : p.faint} numberOfLines={1} style={[styles.cellName, { width: col - 2 }]}>
                            {m ? m.recipe.title : " "}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

      {plan && hasMeals ? (
        <View style={[styles.totals, glass(p)]}>
          <Total label={t("재료비(추정)")} value={won(plan.totals.costKrw)} />
          <Total label={t("하루 평균")} value={plan.totals.kcalPerDayAvg ? `${Math.round(plan.totals.kcalPerDayAvg)}kcal` : "-"} />
          <Total label={t("레시피")} value={t("{n}개", { n: plan.totals.recipes })} />
        </View>
      ) : null}

      <View style={styles.actions}>
        <View style={{ flex: 1 }}>
          <SecondaryButton label={t("식단 제안 받기")} icon="sparkles-outline" onPress={() => setSuggestOpen(true)} />
        </View>
        {hasMeals ? (
          <View style={{ flex: 1 }}>
            <SecondaryButton label={busy ? t("넣는 중…") : t("재료 장보기로")} icon="cart-outline" onPress={toShopping} disabled={busy} />
          </View>
        ) : null}
      </View>

      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      {undo ? (
        <View style={[styles.undo, glass(p)]} accessibilityRole="alert">
          <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
            {t("{title}을(를) 뺐어요", { title: undo.recipe.title })}
          </Text>
          <TextButton label={t("되돌리기")} color={p.accent} onPress={restore} />
        </View>
      ) : null}

      <ShoppingCard />

      <SuggestSheet
        visible={suggestOpen}
        week={week}
        paid={paid}
        onClose={() => setSuggestOpen(false)}
        onDone={(pl, requested) => {
          setPlan(pl);
          setSuggestOpen(false);
          haptic.success();
          setMsg(pl.limits.suggestDays < requested ? t("무료로는 하루치만 채워요. 일주일을 채우려면 구독이 필요해요.") : null);
        }}
      />
      <CellSheet
        cell={cell}
        onClose={() => setCell(null)}
        onRemove={(e) => {
          setCell(null);
          void remove(e);
        }}
        onAdded={(pl) => {
          setPlan(pl);
          setCell(null);
          haptic.success();
        }}
      />
    </Screen>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text variant="bodyBold">{value}</Text>
      <Text variant="caption" color={p.muted}>
        {label}
      </Text>
    </View>
  );
}

/** 칸 하나를 눌렀을 때: 들어 있는 요리(열기·빼기) + 요리 넣기(저장한 레시피·인기·검색). */
function CellSheet({ cell, onClose, onRemove, onAdded }: { cell: Cell | null; onClose: () => void; onRemove: (e: MealEntry) => void; onAdded: (p: MealPlan) => void }) {
  const p = usePalette();
  const adult = useIsAdult();
  const saved = useSavedMap();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const open = !!cell;
  const found = useAsync(
    () => api.recipes.list(query ? { q: query, size: 12 } : { sort: "POPULAR", size: 12 }),
    [query, open],
    open,
  );
  const mine = savedCards(saved).slice(0, 6);
  const list: RecipeCard[] = useMemo(() => {
    const src = query ? (found.data?.items ?? []) : [...mine, ...(found.data?.items ?? [])];
    const seen = new Set<number>();
    return visibleCards(src, adult, true)
      .filter((x) => !isAd(x))
      .filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)))
      .slice(0, 12);
  }, [query, found.data, mine, adult]);

  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) {
      setQ("");
      setQuery("");
      setMsg(null);
    }
  }

  const add = async (r: RecipeCard) => {
    if (!cell) return;
    setBusyId(r.id);
    setMsg(null);
    try {
      onAdded(await api.mealPlan.add({ date: cell.date, slot: cell.slot, recipeId: r.id, servings: 2 }));
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const d = cell ? parse(cell.date) : null;
  return (
    <Sheet visible={open} onClose={onClose}>
      <View style={styles.sheetHead}>
        <Text variant="h2" accessibilityRole="header" style={{ flex: 1 }}>
          {d && cell ? t("{m}월 {d}일 {wd}요일 {slot}", { m: d.getMonth() + 1, d: d.getDate(), wd: t(WEEKDAYS[(d.getDay() + 6) % 7]), slot: mealSlotLabel[cell.slot] }) : ""}
        </Text>
        <IconCircle icon="close" label={t("닫기")} onPress={onClose} />
      </View>
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
        {cell?.meals.map((m) => (
          <View key={m.id} style={[styles.pickRow, glass(p)]}>
            <Pressable
              onPress={() => {
                onClose();
                router.push({ pathname: "/recipe/[id]", params: { id: String(m.recipe.id) } });
              }}
              accessibilityRole="button"
              accessibilityLabel={t("{title} 열기, {n}인분", { title: m.recipe.title, n: m.servings })}
              style={styles.pickMain}
            >
              <Cover uri={m.recipe.coverUrl} category={m.recipe.category} rounded={22} style={styles.pickImg} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold" numberOfLines={1}>
                  {m.recipe.title}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {t("{n}인분", { n: m.servings })} · {minutesLabel(m.recipe.minutes)}
                </Text>
              </View>
            </Pressable>
            <IconCircle icon="trash-outline" label={t("{title} 빼기", { title: m.recipe.title })} onPress={() => onRemove(m)} />
          </View>
        ))}

        <SectionHead title={t("요리 넣기")} />
        <View style={[styles.search, glass(p)]}>
          <Ionicons name="search" size={18} color={p.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={() => setQuery(q.trim())}
            returnKeyType="search"
            placeholder={t("레시피 이름으로 찾기")}
            placeholderTextColor={p.muted}
            accessibilityLabel={t("넣을 레시피 찾기")}
            selectionColor={p.accent}
            style={[styles.searchInput, { color: p.text }]}
          />
        </View>
        {!query && mine.length ? (
          <Text variant="caption" color={p.muted}>
            {t("저장한 레시피와 인기 레시피예요")}
          </Text>
        ) : null}
        {found.loading && !list.length ? (
          <Skeleton height={140} radius={r5.small} />
        ) : found.error && !list.length ? (
          <ErrorState compact error={found.error} onRetry={found.reload} />
        ) : list.length ? (
          list.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => add(r)}
              disabled={busyId !== null}
              accessibilityRole="button"
              accessibilityLabel={t("{title} 넣기", { title: r.title })}
              style={({ pressed }) => [styles.pickRow, glass(p), { opacity: pressed || busyId === r.id ? 0.7 : 1 }]}
            >
              <Cover uri={r.coverUrl} category={r.category} rounded={22} style={styles.pickImg} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold" numberOfLines={1}>
                  {r.title}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {minutesLabel(r.minutes)}
                  {r.sponsor ? t(" · 광고 · {brand}", { brand: r.sponsor.brand }) : ""}
                </Text>
              </View>
              <View style={[styles.addPill, { borderColor: p.accent }]}>
                <Text variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                  {busyId === r.id ? t("넣는 중") : t("+ 넣기")}
                </Text>
              </View>
            </Pressable>
          ))
        ) : (
          <Text variant="body" color={p.muted}>
            {t("찾는 레시피가 없어요. 다른 이름으로 찾아볼까요?")}
          </Text>
        )}
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

/** 장보기 리스트 카드: 진행 원 + 체크(orange) + 이름·양 + 쓰는 요리 수 배지. 기기 목록을 바로 바꾸고 서버와 맞춘다. */
export function ShoppingCard() {
  const p = usePalette();
  const { list } = useShoppingState();
  const items = useMemo(() => list.items.slice().sort((a, b) => Number(a.checked) - Number(b.checked)), [list.items]);
  const done = items.filter((i) => i.checked).length;
  const pct = items.length ? (done / items.length) * 100 : 0;
  const shown = items.slice(0, 6);
  return (
    <View style={[styles.shop, glass(p)]}>
      <View style={styles.shopHead}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="h2" accessibilityRole="header">
            {t("장보기 리스트")}
          </Text>
          <Text variant="caption" color={p.muted}>
            {items.length ? t("{total}개 중 {done}개 샀어요", { total: items.length, done }) : t("아직 장볼 것이 없어요")}
          </Text>
        </View>
        {items.length ? <ProgressRing pct={pct} /> : null}
      </View>
      {shown.length ? (
        shown.map((i, idx) => (
          <Pressable
            key={i.id}
            onPress={() => {
              haptic.tap();
              toggleShoppingItem(i.id);
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: i.checked }}
            accessibilityLabel={`${i.name}${i.amount ? ` ${i.amount}` : ""}${i.recipes.length ? t(", 요리 {n}개에 써요", { n: i.recipes.length }) : ""}`}
            style={({ pressed }) => [styles.shopRow, idx < shown.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line }, { opacity: pressed ? 0.7 : 1 }]}
          >
            <CheckBox checked={i.checked} />
            <Text variant="body" numberOfLines={1} color={i.checked ? p.faint : p.text} style={[{ flex: 1 }, i.checked && { textDecorationLine: "line-through" }]}>
              {i.name}
            </Text>
            {i.amount ? (
              <Text variant="caption" color={p.muted} numberOfLines={1}>
                {i.amount}
              </Text>
            ) : null}
            {i.recipes.length ? (
              <View style={[styles.count, { backgroundColor: p.surface2 }]}>
                <Text variant="caption" color={p.muted} style={styles.countText}>
                  {i.recipes.length}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))
      ) : (
        <Text variant="body" color={p.muted}>
          {t("레시피에서 '장보기'를 누르거나, 식단 재료를 장보기로 보내 보세요.")}
        </Text>
      )}
      <Pressable onPress={() => router.push("/shopping")} accessibilityRole="button" accessibilityLabel={t("장보기 리스트 전체 보기")} style={styles.shopMore}>
        <Text variant="bodyBold" color={p.accent} style={{ fontSize: 15 }}>
          {items.length > shown.length ? t("{n}개 더 · 전체 보기", { n: items.length - shown.length }) : t("전체 보기")}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={p.accent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  weekHead: { flexDirection: "row" },
  dayHead: { alignItems: "center", gap: 1 },
  todayDot: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  slotCard: { borderRadius: r5.small, paddingVertical: 10, paddingHorizontal: 10, gap: 6 },
  slotLabel: { fontFamily: fonts.bold, paddingLeft: 4 },
  slotRow: { flexDirection: "row" },
  cell: { alignItems: "center", gap: 4, minHeight: 64, justifyContent: "flex-start" },
  cellName: { fontSize: 11, lineHeight: 14, textAlign: "center" },
  empty: { borderWidth: 1.5, borderStyle: "dashed", alignItems: "center", justifyContent: "center" },
  more: { position: "absolute", right: -4, bottom: -2, minWidth: 20, height: 18, borderRadius: 9, borderWidth: 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  moreText: { fontSize: 10, lineHeight: 12, fontFamily: fonts.bold },
  totals: { flexDirection: "row", borderRadius: r5.small, paddingVertical: 12 },
  actions: { flexDirection: "row", gap: 8 },
  undo: { borderRadius: r5.small, paddingLeft: 16, paddingRight: 4, flexDirection: "row", alignItems: "center" },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  pickRow: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: r5.small, padding: 8, paddingRight: 10, minHeight: 60 },
  pickMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touchMin },
  pickImg: { width: 44, height: 44 },
  addPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: r5.pill, paddingHorizontal: 16, height: 48 },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 16, height: 46 },
  shop: { borderRadius: r5.small, padding: 16, gap: 4 },
  shopHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 6 },
  shopRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  count: { minWidth: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  countText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  shopMore: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: size.touchMin, alignSelf: "flex-end" },
});
