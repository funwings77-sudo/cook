import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { hasIntent, nutritionSourceLabel, stripIntentWords, t, tk, type IngredientInfo, type RecipeDetail, type Substitute } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { cookedStore } from "@/lib/offline";
import { requireLogin } from "@/lib/session";
import { useStore } from "@/lib/store";
import { Cover } from "@/ui/Cover";
import { Sheet } from "@/ui/Sheet";
import { Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, glass, r5, size, usePalette } from "@/ui/theme";
import { IconCircle } from "@/ui/V5";
import { WriteReviewSheet } from "@/features/recipe/RecipeExtras";

/**
 * AI 도우미 시트(DESIGN.md 11.4): "다음 할 일" — 완성 사진 남기기 + 무엇이든 물어보기.
 * 답은 기존 데이터(재료 사전 보관법·대체 재료·지금 만들 수 있는 요리)로 먼저 하고,
 * 대체 재료는 서버 /ai/substitute(키가 없으면 서버가 규칙으로 답함)를 쓴다. 키·네트워크가 없어도 쉬운 기본 안내로 답한다.
 */

type Topic = "storage" | "leftover" | "reheat" | "substitute";
const QUESTIONS: { key: Topic; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "storage", label: tk("남은 음식 보관법"), icon: "snow-outline" },
  { key: "leftover", label: tk("남은 재료로 만들 요리"), icon: "basket-outline" },
  { key: "reheat", label: tk("다시 데우는 법"), icon: "flame-outline" },
  { key: "substitute", label: tk("대체 재료"), icon: "swap-horizontal-outline" },
];

type Answer =
  | { kind: "text"; title: string; lines: string[]; source?: string; more?: { label: string; onPress: () => void } }
  | { kind: "subs"; title: string; options: Substitute[]; engine?: string }
  | { kind: "pick"; title: string };

export const BASIC_STORAGE = [
  tk("완성한 음식은 김이 빠지면 2시간 안에 뚜껑 있는 그릇에 담아 냉장고에 넣어요."),
  tk("냉장은 2~3일 안에 먹고, 더 오래 두려면 한 번 먹을 만큼 나눠 얼려요(한 달 안)."),
  tk("국·찌개는 건더기와 국물을 나눠 담으면 덜 불어요."),
];
export const REHEAT: Record<string, string[]> = {
  COOKING: [
    tk("국·찌개·조림: 냄비에 담아 한 번 팔팔 끓어오를 때까지 데워요."),
    tk("볶음·밥: 팬에 물 1큰술을 두르고 중간 불에서 뒤적이며 데워요."),
    tk("전자레인지: 뚜껑을 살짝 덮고 1분씩 끊어 데우며 가운데까지 뜨거운지 확인해요."),
  ],
  BAKING: [
    tk("빵: 오븐·에어프라이어 160℃에서 3~5분 데우면 겉이 다시 바삭해져요."),
    tk("전자레인지는 10~15초만: 오래 돌리면 딱딱해져요."),
    tk("크림이 든 과자는 데우지 말고 냉장 상태로 먹어요."),
  ],
  FERMENTATION: [
    tk("김치·장아찌 같은 발효 음식은 데우지 않고 차게 먹어요."),
    tk("김치찌개처럼 끓인 음식은 냄비에서 한 번 끓어오를 때까지 데워요."),
  ],
};

export function AiHelperSheet({ visible, onClose, recipe, initial }: { visible: boolean; onClose: () => void; recipe?: RecipeDetail; initial?: "substitute" }) {
  const p = usePalette();
  const cooked = useStore(cookedStore, (l) => l);
  const last = cooked[0];
  const photos = useMemo(() => cooked.filter((x) => x.photoUri).slice(0, 2).map((x) => x.photoUri!), [cooked]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [review, setReview] = useState(false);

  // 열릴 때마다 새로 시작(대체 재료로 열면 재료 고르기부터) — 렌더 중 이전 값과 비교하는 React 권장 방식
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setQ("");
      setAnswer(initial === "substitute" && recipe ? { kind: "pick", title: t("어떤 재료가 없나요?") } : null);
    }
  }

  const photoRecipeId = recipe?.id ?? last?.recipeId;
  const photoTitle = recipe?.title ?? last?.title;

  const go = (fn: () => void) => {
    onClose();
    fn();
  };

  /** 재료 사전에서 이름으로 찾기(실패하면 null). */
  const lookup = async (name: string): Promise<IngredientInfo | null> => {
    try {
      const hits = await api.ingredients.search(name, 3);
      return hits[0] ?? null;
    } catch {
      return null;
    }
  };

  const storage = async (name?: string) => {
    setBusy(true);
    try {
      const targets: { name: string; slug?: string }[] = name
        ? [{ name }]
        : (recipe?.ingredients ?? []).filter((i) => i.ingredientSlug).slice(0, 3).map((i) => ({ name: i.name, slug: i.ingredientSlug }));
      const infos = await Promise.all(
        targets.map((tg) => (tg.slug ? api.ingredients.get(tg.slug).catch(() => null) : lookup(tg.name))),
      );
      const lines = infos.flatMap((info) => (info && info.storage.length ? [`${info.name}: ${info.storage[0]}`] : []));
      const src = infos.find((x) => x?.source)?.source;
      setAnswer({
        kind: "text",
        title: name ? t("{name} 보관법", { name }) : t("남은 음식 보관법"),
        lines: name && !lines.length ? [t("재료 사전에 '{name}' 보관법이 아직 없어요.", { name }), ...BASIC_STORAGE.map((x) => t(x))] : [...BASIC_STORAGE.map((x) => t(x)), ...lines],
        source: lines.length ? `${t("재료 사전")}${src ? ` · ${src}` : ""}` : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const substitute = async (name: string) => {
    setBusy(true);
    try {
      if (recipe) {
        const res = await api.ai.substitute(recipe.id, name);
        setAnswer({ kind: "subs", title: t("{name} 대신 쓸 재료", { name }), options: res.options, engine: res.engine });
      } else {
        const info = await lookup(name);
        setAnswer(
          info
            ? { kind: "subs", title: t("{name} 대신 쓸 재료", { name: info.name }), options: info.substitutes }
            : { kind: "text", title: t("대체 재료"), lines: [t("재료 사전에서 '{name}'을(를) 찾지 못했어요. 다른 이름으로 써 볼까요?", { name })] },
        );
      }
    } catch (e) {
      if (errorKind(e) === "limit") return go(() => router.push({ pathname: "/paywall", params: { reason: "ai" } }));
      // 서버가 안 되면 재료 사전으로 한 번 더
      const info = await lookup(name);
      setAnswer(
        info
          ? { kind: "subs", title: t("{name} 대신 쓸 재료", { name: info.name }), options: info.substitutes }
          : { kind: "text", title: t("대체 재료"), lines: [errorMessage(e)] },
      );
    } finally {
      setBusy(false);
    }
  };

  const pick = (topic: Topic) => {
    haptic.tap();
    if (topic === "leftover") return go(() => router.navigate("/fridge"));
    if (topic === "storage") return storage();
    if (topic === "reheat") {
      return setAnswer({ kind: "text", title: t("다시 데우는 법"), lines: REHEAT[recipe?.category ?? "COOKING"].map((x) => t(x)) });
    }
    if (recipe) return setAnswer({ kind: "pick", title: t("어떤 재료가 없나요?") });
    setAnswer({ kind: "text", title: t("대체 재료"), lines: [t("아래 칸에 없는 재료 이름을 써 주세요. 예: 버터 대체")] });
  };

  /** 자유 질문: 낱말로 주제를 고르고, 남은 말은 재료 이름으로 본다. */
  const ask = async () => {
    const text = q.trim();
    if (!text) return;
    haptic.tap();
    const name = stripIntentWords(text.replace(/(보관법?|보관|대체\s*재료|대체|대신|뭘로|다시|데우는\s*법|데우기|데우|어떻게|해요|하나요|\?|은|는|을|를)/g, " ")).trim().split(/\s+/)[0];
    if (/남은\s*재료|뭐\s*만들|뭘\s*만들|만들\s*수\s*있는/.test(text) || hasIntent(text, "leftover")) return go(() => router.navigate("/fridge"));
    if (/데우/.test(text) || hasIntent(text, "reheat")) return setAnswer({ kind: "text", title: t("다시 데우는 법"), lines: REHEAT[recipe?.category ?? "COOKING"].map((x) => t(x)) });
    if (/보관/.test(text) || hasIntent(text, "store")) return storage(name || undefined);
    if ((/대체|대신|없으면|없어/.test(text) || hasIntent(text, "substitute")) && name) return substitute(name);
    // 재료 이름만 쓴 경우: 사전에서 보관법·대체 재료를 함께
    setBusy(true);
    const info = await lookup(name || text);
    setBusy(false);
    if (info) {
      setAnswer({
        kind: "text",
        title: info.name,
        lines: [...info.storage.slice(0, 2).map((s) => t("보관: {text}", { text: s })), ...info.substitutes.slice(0, 3).map((s) => `${t("대신: {name}", { name: s.name })}${s.ratio ? ` (${s.ratio})` : ""}`)],
        source: info.source ? `${t("재료 사전")} · ${nutritionSourceLabel(info.source)}` : t("재료 사전"),
        more: { label: t("재료 자세히 보기"), onPress: () => go(() => router.push({ pathname: "/ingredients/[slug]", params: { slug: info.slug } })) },
      });
    } else {
      setAnswer({
        kind: "text",
        title: t("아직 답을 찾지 못했어요"),
        lines: [t("보관법·데우는 법·대체 재료·남은 재료로 만들 요리는 바로 답할 수 있어요."), t("다른 질문은 커뮤니티에 물어보면 먼저 만들어 본 사람이 답해 줘요.")],
        more: {
          label: t("커뮤니티에 물어보기"),
          onPress: () =>
            requireLogin(t("질문은 로그인한 뒤에 할 수 있어요.")) &&
            go(() => router.push(recipe ? { pathname: "/community/ask", params: { recipeId: String(recipe.id) } } : "/community/ask")),
        },
      });
    }
  };

  const stack = [recipe?.coverUrl, ...photos].filter(Boolean).slice(0, 3) as string[];

  return (
    <>
      <Sheet visible={visible && !review} onClose={onClose}>
        <View style={styles.head}>
          <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
            {t("다음 할 일")}
          </Text>
          <IconCircle icon="close" label={t("닫기")} onPress={onClose} />
        </View>
        <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: 12, paddingBottom: 4 }} keyboardShouldPersistTaps="handled">
          {photoRecipeId ? (
            <View style={[styles.card, glass(p)]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="h2">{t("완성 사진 남기기")}</Text>
                <Text variant="caption" color={p.muted} numberOfLines={2}>
                  {photoTitle ? `${photoTitle} — ` : ""}{t("다른 사람에게 큰 도움이 돼요.")}
                </Text>
                <Pressable
                  onPress={() => {
                    if (!requireLogin(t("사진을 남기려면 로그인이 필요해요."))) return;
                    if (recipe) setReview(true);
                    else go(() => router.push({ pathname: "/recipe/[id]", params: { id: String(photoRecipeId), review: "1" } }));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t("완성 사진 올리기")}
                  style={({ pressed }) => [styles.accentBtn, { backgroundColor: p.accent, opacity: pressed ? 0.85 : 1 }]}
                >
                  <Ionicons name="camera" size={18} color={p.onAccent} />
                  <Text variant="bodyBold" color={p.onAccent}>
                    {t("사진 올리기")}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.stack} importantForAccessibility="no-hide-descendants">
                {(stack.length ? stack : [null, null, null]).map((u, i) => (
                  <Cover
                    key={i}
                    uri={u}
                    category={recipe?.category}
                    rounded={16}
                    style={[styles.stackImg, { right: i * 18, top: i * 6, transform: [{ rotate: `${(i - 1) * 6}deg` }], zIndex: 3 - i, borderColor: p.bg }]}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={[styles.card, glass(p), { flexDirection: "column", alignItems: "stretch" }]}>
            <Text variant="h2">{t("무엇이든 물어보기")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
              {QUESTIONS.map((x) => (
                <Pressable
                  key={x.key}
                  onPress={() => pick(x.key)}
                  accessibilityRole="button"
                  accessibilityLabel={t(x.label)}
                  style={({ pressed }) => [styles.qChip, { backgroundColor: p.surface2, opacity: pressed ? 0.75 : 1 }]}
                >
                  <Ionicons name={x.icon} size={16} color={p.accent} />
                  <Text variant="bodyBold" style={{ fontSize: 15 }}>
                    {t(x.label)}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {busy ? <Skeleton height={90} radius={r5.small} /> : answer ? <AnswerView a={answer} recipe={recipe} onSub={substitute} /> : null}

            <View style={[styles.input, { backgroundColor: p.surface2, borderColor: p.line }]}>
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder={t("예: 두부 보관법, 버터 대신 뭘 써요?")}
                placeholderTextColor={p.muted}
                onSubmitEditing={ask}
                returnKeyType="send"
                accessibilityLabel={t("AI 도우미에게 물어보기")}
                selectionColor={p.accent}
                style={[styles.inputText, { color: p.text }]}
              />
              <Pressable
                onPress={ask}
                disabled={!q.trim() || busy}
                accessibilityRole="button"
                accessibilityLabel={t("보내기")}
                accessibilityState={{ disabled: !q.trim() || busy }}
                style={({ pressed }) => [styles.send, { backgroundColor: p.accent, opacity: !q.trim() ? 0.5 : pressed ? 0.8 : 1 }]}
              >
                <Ionicons name="arrow-up" size={22} color={p.onAccent} />
              </Pressable>
            </View>
            <Text variant="caption" color={p.muted}>
              {t("재료 사전과 레시피 정보로 먼저 답해요. 건강·알레르기는 꼭 표시 사항을 확인해요.")}
            </Text>
          </View>
        </ScrollView>
      </Sheet>
      {recipe ? <WriteReviewSheet recipeId={recipe.id} visible={review} onClose={() => setReview(false)} onDone={() => setReview(false)} /> : null}
    </>
  );
}

function AnswerView({ a, recipe, onSub }: { a: Answer; recipe?: RecipeDetail; onSub: (name: string) => void }) {
  const p = usePalette();
  return (
    <View style={[styles.answer, { backgroundColor: p.surface2 }]} accessibilityLiveRegion="polite">
      <Text variant="bodyBold">{a.title}</Text>
      {a.kind === "text" ? (
        <>
          {a.lines.map((l, i) => (
            <View key={i} style={styles.line}>
              <View style={[styles.bullet, { backgroundColor: p.accent }]} />
              <Text variant="body" style={{ flex: 1 }}>
                {l}
              </Text>
            </View>
          ))}
          {a.source ? (
            <Text variant="caption" color={p.muted}>
              {t("출처: {source}", { source: a.source })}
            </Text>
          ) : null}
          {a.more ? (
            <Pressable onPress={a.more.onPress} accessibilityRole="button" style={styles.more}>
              <Text variant="bodyBold" color={p.accent}>
                {a.more.label}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={p.accent} />
            </Pressable>
          ) : null}
        </>
      ) : a.kind === "subs" ? (
        a.options.length ? (
          a.options.map((o) => (
            <View key={o.name} style={{ gap: 2 }}>
              <View style={styles.line}>
                <Text variant="bodyBold" style={{ flex: 1 }}>
                  {o.name}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {o.ratio}
                </Text>
              </View>
              {o.note ? (
                <Text variant="caption" color={p.muted}>
                  {o.note}
                </Text>
              ) : null}
            </View>
          ))
        ) : (
          <Text variant="body" color={p.muted}>
            {t("마땅한 대체 재료를 찾지 못했어요.")}
          </Text>
        )
      ) : (
        <View style={styles.wrap}>
          {(recipe?.ingredients ?? []).map((i, idx) => (
            <Pressable
              key={`${i.name}-${idx}`}
              onPress={() => onSub(i.name)}
              accessibilityRole="button"
              accessibilityLabel={t("{name} 대체 재료 보기", { name: i.name })}
              style={({ pressed }) => [styles.qChip, { backgroundColor: p.surface, opacity: pressed ? 0.75 : 1 }]}
            >
              <Text variant="bodyBold" style={{ fontSize: 15 }}>
                {i.name}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {a.kind === "subs" && a.engine === "AI" ? (
        <Text variant="caption" color={p.muted}>
          {t("AI가 고른 답이에요. 맛과 양은 조금씩 달라질 수 있어요.")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  card: { borderRadius: r5.small, padding: 16, gap: 12, flexDirection: "row", alignItems: "center" },
  accentBtn: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", minHeight: size.touchMin, borderRadius: r5.pill, paddingHorizontal: 18, marginTop: 6 },
  stack: { width: 110, height: 96 },
  stackImg: { position: "absolute", width: 72, height: 84, borderWidth: 2 },
  qChip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: size.touchMin, borderRadius: r5.pill, paddingHorizontal: 14 },
  input: { flexDirection: "row", alignItems: "center", borderRadius: r5.pill, borderWidth: 1, paddingLeft: 16, paddingRight: 4, minHeight: 56 },
  inputText: { flex: 1, fontFamily: fonts.regular, fontSize: 16, minHeight: 48 },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  answer: { borderRadius: 18, padding: 14, gap: 8 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  more: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: size.touchMin },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
