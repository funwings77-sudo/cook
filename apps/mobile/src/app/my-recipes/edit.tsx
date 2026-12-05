import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { categoryLabel, type Category, type ImportResult, type Ingredient, type RecipeDetail, type RecipeDraft } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { takePendingImport } from "@/lib/draft";
import { haptic } from "@/lib/haptics";
import { useAsync } from "@/lib/useAsync";
import { IconButton, PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field, num } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

type StepRow = { text: string; timerMin: string };
type Form = { title: string; summary: string; servings: string; minutes: string; category: Category; ingredients: Ingredient[]; steps: StepRow[]; sourceUrl?: string; country?: string; course?: RecipeDraft["course"] };

const blank: Form = { title: "", summary: "", servings: "2", minutes: "30", category: "COOKING", ingredients: [{ name: "", household: "" }], steps: [{ text: "", timerMin: "" }] };

function fromDraft(d: RecipeDraft): Form {
  return {
    title: d.title ?? "",
    summary: d.summary ?? "",
    servings: d.servings ? String(d.servings) : "2",
    minutes: d.minutes ? String(d.minutes) : "30",
    category: d.category ?? "COOKING",
    ingredients: d.ingredients.length ? d.ingredients.map((i) => ({ name: i.name, household: i.household ?? "", grams: i.grams, note: i.note })) : blank.ingredients,
    steps: d.steps.length ? d.steps.map((s) => ({ text: s.text, timerMin: s.timerSeconds ? String(Math.round(s.timerSeconds / 60)) : "" })) : blank.steps,
    sourceUrl: d.sourceUrl,
    country: d.country,
    course: d.course,
  };
}
const fromDetail = (r: RecipeDetail): Form =>
  fromDraft({ ...r, steps: r.steps.map((s) => ({ order: s.order, text: s.text, timerSeconds: s.timerSeconds })), sourceUrl: r.sourceUrl });

function toDraft(f: Form): RecipeDraft {
  return {
    title: f.title.trim(),
    summary: f.summary.trim() || undefined,
    servings: num(f.servings),
    minutes: num(f.minutes),
    category: f.category,
    country: f.country,
    course: f.course,
    sourceUrl: f.sourceUrl,
    ingredients: f.ingredients.filter((i) => i.name.trim()).map((i) => ({ ...i, name: i.name.trim(), household: i.household.trim() })),
    steps: f.steps
      .filter((s) => s.text.trim())
      .map((s, i) => ({ order: i + 1, text: s.text.trim(), timerSeconds: num(s.timerMin) ? Math.round(num(s.timerMin)! * 60) : undefined })),
  };
}

/** 초안 확인·고치기 → 저장(나만 보기). 가져오기 결과, 기존 내 레시피, 빈 양식 셋 다 여기서. */
export default function EditMyRecipe() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const p = usePalette();
  const [imported] = useState<ImportResult | null>(() => (id ? null : takePendingImport()));
  const existing = useAsync(() => api.recipes.get(Number(id)), [id], !!id);
  const [form, setForm] = useState<Form | null>(() => (id ? null : imported ? fromDraft(imported.draft) : blank));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (existing.data && !form) setForm(fromDetail(existing.data));
  }, [existing.data, form]);

  if (!form) {
    return <Screen back title="레시피 고치기">{existing.loading ? <Skeleton height={300} /> : <ErrorState error={existing.error} onRetry={existing.reload} />}</Screen>;
  }
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const setIng = (i: number, patch: Partial<Ingredient>) => set({ ingredients: form.ingredients.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const setStep = (i: number, patch: Partial<StepRow>) => set({ steps: form.steps.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const draft = toDraft(form);
  const valid = draft.title.length > 0 && draft.ingredients.length > 0 && draft.steps.length > 0;

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const saved = id ? await api.myRecipes.update(Number(id), draft) : await api.myRecipes.create(draft);
      haptic.success();
      router.replace({ pathname: "/recipe/[id]", params: { id: String(saved.id) } });
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        back
        title={id ? "레시피 고치기" : imported ? "가져온 초안" : "직접 쓰기"}
        headline={id ? { soft: "내 레시피를", strong: "고쳐요" } : imported ? { soft: "가져온 초안을", strong: "다듬어요" } : { soft: "나만의 레시피를", strong: "직접 써요" }}
        subtitle="저장하면 나만 볼 수 있어요."
        footer={<PrimaryButton label="나만 보기로 저장" onPress={save} disabled={!valid} loading={busy} />}
      >
        {imported ? (
          <View style={[styles.box, glass(p)]}>
            <Text variant="bodyBold">
              <Ionicons name="checkmark-circle-outline" size={16} />{" "}
              {imported.engine === "AI" ? "AI가 사진을 읽었어요" : imported.engine === "STRUCTURED_DATA" ? "페이지의 레시피 정보를 읽었어요" : "글을 재료와 순서로 나눴어요"}
            </Text>
            <Text variant="caption" color={p.muted}>
              재료 {draft.ingredients.length}개 · 순서 {draft.steps.length}단계. 틀린 곳이 있으면 고쳐 주세요.
            </Text>
            {imported.warnings.map((w) => (
              <Text key={w} variant="caption" color={p.muted}>
                · {w}
              </Text>
            ))}
          </View>
        ) : null}

        <Field label="이름" value={form.title} onChangeText={(t) => set({ title: t })} placeholder="예: 엄마표 된장찌개" maxLength={80} />
        <Field label="한 줄 소개 (안 써도 돼요)" value={form.summary} onChangeText={(t) => set({ summary: t })} maxLength={200} />
        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Field label="인분" value={form.servings} onChangeText={(t) => set({ servings: t.replace(/\D/g, "") })} keyboardType="number-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="걸리는 시간(분)" value={form.minutes} onChangeText={(t) => set({ minutes: t.replace(/\D/g, "") })} keyboardType="number-pad" />
          </View>
        </View>
        <View style={styles.wrap}>
          {(Object.keys(categoryLabel) as Category[]).map((c) => (
            <Chip key={c} label={categoryLabel[c]} selected={form.category === c} onPress={() => set({ category: c })} />
          ))}
        </View>

        <Text variant="h2">재료</Text>
        {form.ingredients.map((i, k) => (
          <View key={k} style={styles.lineRow}>
            <View style={{ flex: 1.4 }}>
              <Field value={i.name} onChangeText={(t) => setIng(k, { name: t })} placeholder="재료" accessibilityLabel={`${k + 1}번째 재료 이름`} />
            </View>
            <View style={{ flex: 1 }}>
              <Field value={i.household} onChangeText={(t) => setIng(k, { household: t })} placeholder="분량" accessibilityLabel={`${k + 1}번째 재료 분량`} />
            </View>
            <IconButton icon="close" label={`${k + 1}번째 재료 빼기`} onPress={() => set({ ingredients: form.ingredients.filter((_, x) => x !== k) })} />
          </View>
        ))}
        <SecondaryButton label="재료 더하기" icon="add" onPress={() => set({ ingredients: [...form.ingredients, { name: "", household: "" }] })} />

        <Text variant="h2">만드는 순서</Text>
        {form.steps.map((s, k) => (
          <View key={k} style={[styles.box, glass(p)]}>
            <View style={styles.rowBetween}>
              <Text variant="bodyBold">{k + 1}단계</Text>
              <IconButton icon="close" label={`${k + 1}단계 빼기`} onPress={() => set({ steps: form.steps.filter((_, x) => x !== k) })} />
            </View>
            <Field value={s.text} onChangeText={(t) => setStep(k, { text: t })} placeholder="한 문장으로 써요" multiline accessibilityLabel={`${k + 1}단계 설명`} style={{ minHeight: 80 }} />
            <Field value={s.timerMin} onChangeText={(t) => setStep(k, { timerMin: t.replace(/[^0-9.]/g, "") })} placeholder="타이머(분, 안 써도 돼요)" keyboardType="decimal-pad" accessibilityLabel={`${k + 1}단계 타이머 분`} />
          </View>
        ))}
        <SecondaryButton label="단계 더하기" icon="add" onPress={() => set({ steps: [...form.steps, { text: "", timerMin: "" }] })} />

        {form.sourceUrl ? (
          <Text variant="caption" color={p.muted}>
            원문: {form.sourceUrl}
          </Text>
        ) : null}
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 8 },
  two: { flexDirection: "row", gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  lineRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
