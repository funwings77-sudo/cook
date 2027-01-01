import { useEffect, useState } from "react";
import { KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { categoryLabel, t, type Category, type ImportResult, type Ingredient, type RecipeDetail, type RecipeDraft } from "@sotdam/shared";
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
  const [rest, setRest] = useState<string[]>(imported?.leftover ?? []); // 어디에도 넣지 못한 줄
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (existing.data && !form) setForm(fromDetail(existing.data));
  }, [existing.data, form]);

  if (!form) {
    return <Screen back title={t("레시피 고치기")}>{existing.loading ? <Skeleton height={300} /> : <ErrorState error={existing.error} onRetry={existing.reload} />}</Screen>;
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
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Screen
        back
        title={id ? t("레시피 고치기") : imported ? t("가져온 초안") : t("직접 쓰기")}
        headline={id ? { soft: t("내 레시피를"), strong: t("고쳐요") } : imported ? { soft: t("가져온 초안을"), strong: t("다듬어요") } : { soft: t("나만의 레시피를"), strong: t("직접 써요") }}
        subtitle={t("저장하면 나만 볼 수 있어요.")}
        footer={<PrimaryButton label={t("나만 보기로 저장")} onPress={save} disabled={!valid} loading={busy} />}
      >
        {imported ? (
          <View style={[styles.box, glass(p)]}>
            <Text variant="bodyBold">
              <Ionicons name="checkmark-circle-outline" size={16} />{" "}
              {imported.engine === "AI" ? t("AI가 사진을 읽었어요") : imported.engine === "STRUCTURED_DATA" ? t("페이지의 레시피 정보를 읽었어요") : t("글을 재료와 순서로 나눴어요")}
            </Text>
            <Text variant="caption" color={p.muted}>
              {t("재료 {n}개 · 순서 {m}단계. 틀린 곳이 있으면 고쳐 주세요.", { n: draft.ingredients.length, m: draft.steps.length })}
            </Text>
            {imported.warnings.map((w) => (
              <Text key={w} variant="caption" color={p.muted}>
                · {t(w)}
              </Text>
            ))}
          </View>
        ) : null}
        {rest.length ? (
          <View style={[styles.box, glass(p)]}>
            <Text variant="bodyBold">{t("넣지 않은 줄 {n}개", { n: rest.length })}</Text>
            <Text variant="caption" color={p.muted}>{t("재료인지 순서인지 알 수 없어 따로 뒀어요. 필요한 줄만 넣어 주세요. 그대로 두면 저장되지 않아요.")}</Text>
            {rest.map((line, i) => (
              <View key={`${i}-${line}`} style={{ gap: 6, marginTop: 8 }}>
                <Text variant="body">{line}</Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <SecondaryButton label={t("재료에 넣기")} style={{ flex: 1 }} onPress={() => { set({ ingredients: [...form.ingredients, { name: line.slice(0, 80), household: "" }] }); setRest((xs) => xs.filter((_, n) => n !== i)); }} />
                  <SecondaryButton label={t("순서에 넣기")} style={{ flex: 1 }} onPress={() => { set({ steps: [...form.steps, { text: line, timerMin: "" }] }); setRest((xs) => xs.filter((_, n) => n !== i)); }} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <Field label={t("이름")} value={form.title} onChangeText={(v) => set({ title: v })} placeholder={t("예: 엄마표 된장찌개")} maxLength={80} />
        <Field label={t("한 줄 소개 (안 써도 돼요)")} value={form.summary} onChangeText={(v) => set({ summary: v })} maxLength={200} />
        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Field label={t("인분")} value={form.servings} onChangeText={(v) => set({ servings: v.replace(/\D/g, "") })} keyboardType="number-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t("걸리는 시간(분)")} value={form.minutes} onChangeText={(v) => set({ minutes: v.replace(/\D/g, "") })} keyboardType="number-pad" />
          </View>
        </View>
        <View style={styles.wrap}>
          {(Object.keys(categoryLabel) as Category[]).map((c) => (
            <Chip key={c} label={categoryLabel[c]} selected={form.category === c} onPress={() => set({ category: c })} />
          ))}
        </View>

        <Text variant="h2">{t("재료")}</Text>
        {form.ingredients.map((i, k) => (
          <View key={k} style={styles.lineRow}>
            <View style={{ flex: 1.4 }}>
              <Field value={i.name} onChangeText={(v) => setIng(k, { name: v })} placeholder={t("재료")} accessibilityLabel={t("{n}번째 재료 이름", { n: k + 1 })} />
            </View>
            <View style={{ flex: 1 }}>
              <Field value={i.household} onChangeText={(v) => setIng(k, { household: v })} placeholder={t("분량")} accessibilityLabel={t("{n}번째 재료 분량", { n: k + 1 })} />
            </View>
            <IconButton icon="close" label={t("{n}번째 재료 빼기", { n: k + 1 })} onPress={() => set({ ingredients: form.ingredients.filter((_, x) => x !== k) })} />
          </View>
        ))}
        <SecondaryButton label={t("재료 더하기")} icon="add" onPress={() => set({ ingredients: [...form.ingredients, { name: "", household: "" }] })} />

        <Text variant="h2">{t("만드는 순서")}</Text>
        {form.steps.map((s, k) => (
          <View key={k} style={[styles.box, glass(p)]}>
            <View style={styles.rowBetween}>
              <Text variant="bodyBold">{t("{n}단계", { n: k + 1 })}</Text>
              <IconButton icon="close" label={t("{n}단계 빼기", { n: k + 1 })} onPress={() => set({ steps: form.steps.filter((_, x) => x !== k) })} />
            </View>
            <Field value={s.text} onChangeText={(v) => setStep(k, { text: v })} placeholder={t("한 문장으로 써요")} multiline accessibilityLabel={t("{n}단계 설명", { n: k + 1 })} style={{ minHeight: 80 }} />
            <Field value={s.timerMin} onChangeText={(v) => setStep(k, { timerMin: v.replace(/[^0-9.]/g, "") })} placeholder={t("타이머(분, 안 써도 돼요)")} keyboardType="decimal-pad" accessibilityLabel={t("{n}단계 타이머 분", { n: k + 1 })} />
          </View>
        ))}
        <SecondaryButton label={t("단계 더하기")} icon="add" onPress={() => set({ steps: [...form.steps, { text: "", timerMin: "" }] })} />

        {form.sourceUrl ? (
          <Text variant="caption" color={p.muted}>
            {t("원문: {url}", { url: form.sourceUrl })}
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
