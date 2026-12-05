import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { won, type Allergen, type Diet, type MealEntry, type MealPlan, type MealSlot, type MealSuggestRequest } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { ALLERGENS, allergenLabel, DIETS, dietLabel, MEAL_SLOTS, mealSlotLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { requireLogin, useIsPaid, useUser } from "@/lib/session";
import { shoppingV3 } from "@/lib/shopping";
import { useAsync } from "@/lib/useAsync";
import { IconButton, PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Cover } from "@/ui/Cover";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function mondayOf(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // 월=0
  x.setDate(x.getDate() - dow);
  return x;
}
const addDays = (s: string, n: number) => {
  const [y, m, d] = s.split("-").map(Number);
  return ymd(new Date(y, m - 1, d + n));
};
const dayName = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric", weekday: "short" });
};

/** 주간 식단: 요일별 끼니 · 식단 제안(FREE 1일) · 장보기로 보내기. */
export default function MealPlanScreen() {
  const p = usePalette();
  const user = useUser();
  const paid = useIsPaid();
  const [week, setWeek] = useState(() => ymd(mondayOf(new Date())));
  const res = useAsync(() => api.mealPlan.get(week), [week, user?.id], !!user);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [undo, setUndo] = useState<MealEntry | null>(null);
  useEffect(() => setPlan(res.data ?? null), [res.data]);

  if (!user) {
    return (
      <Screen back title="식단" headline={{ soft: "이번 주에는", strong: "뭘 먹을까요?" }}>
        <EmptyState icon="calendar-outline" title="로그인하면 식단을 짤 수 있어요" action={<SecondaryButton label="로그인" onPress={() => requireLogin("식단은 로그인하면 쓸 수 있어요.")} />} />
      </Screen>
    );
  }

  const remove = async (e: MealEntry) => {
    setMsg(null);
    try {
      setPlan(await api.mealPlan.remove(e.id));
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
      router.push("/shopping");
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const thisWeek = ymd(mondayOf(new Date()));
  const hasMeals = !!plan?.days.some((d) => d.meals.length);
  return (
    <Screen
      back
      title="식단"
      headline={{ soft: "이번 주에는", strong: "뭘 먹을까요?" }}
      footer={hasMeals ? <PrimaryButton label="이 주 재료를 장보기로" onPress={toShopping} loading={busy} /> : <PrimaryButton label="식단 제안 받기" onPress={() => setSuggestOpen(true)} />}
    >
      <View style={styles.weekRow}>
        <IconButton icon="chevron-back" label="지난주" onPress={() => setWeek(addDays(week, -7))} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text variant="bodyBold">{week === thisWeek ? "이번 주" : `${dayName(week)} 주`}</Text>
          <Text variant="caption" color={p.muted}>
            {dayName(week)} ~ {dayName(addDays(week, 6))}
          </Text>
        </View>
        <IconButton icon="chevron-forward" label="다음 주" onPress={() => setWeek(addDays(week, 7))} />
      </View>

      {plan && hasMeals ? (
        <View style={[styles.totals, glass(p)]}>
          <Total label="재료비" value={`${won(plan.totals.costKrw)}`} />
          <Total label="하루 평균" value={plan.totals.kcalPerDayAvg ? `${Math.round(plan.totals.kcalPerDayAvg)}kcal` : "-"} />
          <Total label="레시피" value={`${plan.totals.recipes}개`} />
        </View>
      ) : null}
      {plan && hasMeals ? (
        <View style={styles.rowBetween}>
          <Text variant="caption" color={p.muted}>
            재료비·열량은 추정이에요.
          </Text>
          <TextButton label="식단 제안 받기" onPress={() => setSuggestOpen(true)} />
        </View>
      ) : null}

      {res.loading && !plan ? (
        <Skeleton height={240} />
      ) : res.error && !plan ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : plan ? (
        hasMeals ? (
          plan.days.map((d) => (
            <View key={d.date} style={[styles.day, glass(p)]}>
              <Text variant="bodyBold" accessibilityRole="header">
                {dayName(d.date)}
              </Text>
              {d.meals.length ? (
                MEAL_SLOTS.filter((sl) => d.meals.some((m) => m.slot === sl)).map((sl) => (
                  <View key={sl} style={{ gap: 4 }}>
                    <Text variant="caption" color={p.muted}>
                      {mealSlotLabel[sl]}
                    </Text>
                    {d.meals
                      .filter((m) => m.slot === sl)
                      .map((m) => (
                        <View key={m.id} style={styles.meal}>
                          <Pressable
                            onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(m.recipe.id) } })}
                            accessibilityRole="button"
                            accessibilityLabel={`${mealSlotLabel[sl]} ${m.recipe.title}, ${m.servings}인분`}
                            style={styles.mealMain}
                          >
                            <Cover uri={m.recipe.coverUrl} category={m.recipe.category} style={styles.mealImg} rounded={10} />
                            <View style={{ flex: 1 }}>
                              <Text variant="body" numberOfLines={1}>
                                {m.recipe.title}
                              </Text>
                              <Text variant="caption" color={p.muted}>
                                {m.servings}인분 · {minutesLabel(m.recipe.minutes)}
                                {m.recipe.costPerServingKrw ? ` · ${won(m.recipe.costPerServingKrw * m.servings)} 추정` : ""}
                              </Text>
                            </View>
                          </Pressable>
                          <IconButton icon="close" label={`${m.recipe.title} 빼기`} onPress={() => remove(m)} />
                        </View>
                      ))}
                  </View>
                ))
              ) : (
                <Text variant="caption" color={p.muted}>
                  비어 있어요
                </Text>
              )}
            </View>
          ))
        ) : (
          <EmptyState icon="calendar-outline" title="아직 식단이 없어요" body="인원·예산·시간을 고르면 한 주 식단을 채워 드려요. 밥·국·반찬 조합도 돼요." />
        )
      ) : null}

      {msg ? (
        <Text variant="body" color={p.muted} accessibilityRole="alert">
          {msg}
        </Text>
      ) : null}
      {undo ? (
        <View style={[styles.undo, { backgroundColor: p.primaryBg }]} accessibilityRole="alert">
          <Text variant="body" color={p.primaryText} style={{ flex: 1 }} numberOfLines={1}>
            {undo.recipe.title}을(를) 뺐어요
          </Text>
          <TextButton label="되돌리기" color={p.primaryText} onPress={restore} />
        </View>
      ) : null}

      <SuggestSheet
        visible={suggestOpen}
        week={week}
        paid={paid}
        onClose={() => setSuggestOpen(false)}
        onDone={(pl, requested) => {
          setPlan(pl);
          setSuggestOpen(false);
          haptic.success();
          setMsg(pl.limits.suggestDays < requested ? `무료로는 하루치만 채워요. 일주일을 채우려면 구독이 필요해요.` : null);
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

const STYLES: { v: NonNullable<MealSuggestRequest["style"]>; label: string }[] = [
  { v: "KOREAN_SET", label: "밥·국·반찬" },
  { v: "ONE_DISH", label: "한 그릇" },
  { v: "MIXED", label: "섞어서" },
];
const BUDGETS = [3000, 5000, 8000];
const TIMES = [15, 30, 60];
const toggle = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);

function SuggestSheet({ visible, week, paid, onClose, onDone }: { visible: boolean; week: string; paid: boolean; onClose: () => void; onDone: (p: MealPlan, requestedDays: number) => void }) {
  const p = usePalette();
  const [style, setStyle] = useState<NonNullable<MealSuggestRequest["style"]>>("KOREAN_SET");
  const [people, setPeople] = useState(2);
  const [budget, setBudget] = useState<number>();
  const [maxMinutes, setMaxMinutes] = useState<number>();
  const [slots, setSlots] = useState<MealSlot[]>(["DINNER"]);
  const [diets, setDiets] = useState<Diet[]>([]);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [usePantry, setUsePantry] = useState(true);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const days = paid ? 7 : 1;

  const go = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const plan = await api.mealPlan.suggest({ weekStart: week, days, slots, people, maxMinutes, budgetPerMealKrw: budget, diets, allergenFree: allergens, usePantry, replace, style });
      onDone(plan, days);
    } catch (e) {
      if (errorKind(e) === "plan") {
        onClose();
        router.push({ pathname: "/paywall", params: { reason: "mealplan" } });
      } else setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">식단 제안</Text>
      <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 14 }}>
        <Group title="차림">
          {STYLES.map((s) => (
            <Chip key={s.v} label={s.label} selected={style === s.v} onPress={() => setStyle(s.v)} />
          ))}
        </Group>
        <View style={styles.rowBetween}>
          <Text variant="bodyBold">인원</Text>
          <View style={styles.stepper}>
            <IconButton icon="remove" label="한 명 줄이기" onPress={() => setPeople((n) => Math.max(1, n - 1))} />
            <Text variant="h2" accessibilityLabel={`${people}명`}>
              {people}명
            </Text>
            <IconButton icon="add" label="한 명 늘리기" onPress={() => setPeople((n) => Math.min(12, n + 1))} />
          </View>
        </View>
        <Group title="끼니">
          {MEAL_SLOTS.map((s) => (
            <Chip key={s} label={mealSlotLabel[s]} selected={slots.includes(s)} onPress={() => setSlots((l) => (l.includes(s) && l.length === 1 ? l : toggle(l, s)))} check />
          ))}
        </Group>
        <Group title="한 끼 예산">
          {BUDGETS.map((b) => (
            <Chip key={b} label={`${won(b)} 안`} selected={budget === b} onPress={() => setBudget(budget === b ? undefined : b)} />
          ))}
        </Group>
        <Group title="시간">
          {TIMES.map((t) => (
            <Chip key={t} label={t === 60 ? "1시간 안" : `${t}분 안`} selected={maxMinutes === t} onPress={() => setMaxMinutes(maxMinutes === t ? undefined : t)} />
          ))}
        </Group>
        <Group title="식단">
          {DIETS.map((d) => (
            <Chip key={d} label={dietLabel[d]} selected={diets.includes(d)} onPress={() => setDiets((l) => toggle(l, d))} />
          ))}
        </Group>
        <Group title="알레르기 없이">
          {ALLERGENS.map((a) => (
            <Chip key={a} label={allergenLabel[a]} selected={allergens.includes(a)} onPress={() => setAllergens((l) => toggle(l, a))} />
          ))}
        </Group>
        <SwitchRow label="냉장고 재료 먼저 쓰기" value={usePantry} onChange={setUsePantry} />
        <SwitchRow label="이미 있는 끼니도 바꾸기" value={replace} onChange={setReplace} />
        {!paid ? (
          <View style={[styles.note, glass(p)]}>
            <Ionicons name="information-circle-outline" size={18} color={p.muted} />
            <Text variant="caption" color={p.muted} style={{ flex: 1 }}>
              무료로는 하루치를 채워요. 일주일을 한 번에 채우려면 구독해요.
            </Text>
          </View>
        ) : null}
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
      <PrimaryButton label={paid ? "일주일 채우기" : "하루치 채우기"} onPress={go} loading={busy} />
      {!paid ? (
        <TextButton
          label="일주일 채우기(구독)"
          onPress={() => {
            onClose();
            router.push({ pathname: "/paywall", params: { reason: "mealplan" } });
          }}
        />
      ) : null}
    </Sheet>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="bodyBold">{title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
    </View>
  );
}
function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={[styles.rowBetween, { minHeight: size.touchMin }]}>
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  weekRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  totals: { flexDirection: "row", borderWidth: 1, borderRadius: radius.card, paddingVertical: 12 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  day: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 8 },
  meal: { flexDirection: "row", alignItems: "center", gap: 4 },
  mealMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: size.touchMin },
  mealImg: { width: 44, height: 44 },
  undo: { borderRadius: radius.small, paddingLeft: 16, paddingRight: 4, flexDirection: "row", alignItems: "center" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  note: { flexDirection: "row", gap: 8, borderWidth: 1, borderRadius: radius.small, padding: 10, alignItems: "center" },
});
