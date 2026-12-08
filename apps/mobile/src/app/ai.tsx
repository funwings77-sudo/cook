import { useEffect, useRef, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import type { IngredientInfo, RecipeCard, RecipeDetail, Substitute } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useOnline } from "@/lib/network";
import { pantryStore } from "@/lib/offline";
import { pantryEntriesStore } from "@/lib/pantryEntries";
import { isAd, minutesLabel, visibleCards } from "@/lib/recipes";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { BASIC_STORAGE, REHEAT } from "@/features/AiHelper";
import { Cover } from "@/ui/Cover";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { fonts, glass, r5, size, skyBg, space, usePalette } from "@/ui/theme";
import { goBack, IconCircle, ListRow } from "@/ui/V5";
import { hasIntent, minutesIn, nutritionSourceLabel, stripIntentWords, t, tk } from "@sotdam/shared";

/**
 * AI 대화 화면(/ai, DESIGN.md 12.2): 뒤로 + 둥근 ✦ + "솥담 AI" + 초록 점 "대화 가능" + ⋯ →
 * 도우미 말풍선 → 제안 칩 2열 → 사용자(orange)·도우미(사진 + 말풍선) → 입력 알약 + orange 원형 보내기.
 * 답은 기존 데이터를 먼저 쓴다: 지금 만들 수 있는 요리(cookable) · 레시피 검색 · 재료 사전(보관·대체) ·
 * 서버 /ai/substitute·/ai/pantry-recipe(키가 없으면 서버가 규칙으로 답함).
 */

type Msg =
  | { id: number; role: "user"; text: string }
  | {
      id: number;
      role: "bot";
      text: string;
      lines?: string[];
      recipes?: RecipeCard[];
      subs?: Substitute[];
      pickFrom?: string[];
      source?: string;
      ai?: boolean;
      more?: { label: string; onPress: () => void };
    };

type Suggest = { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; ask: string };
const SUGGESTS: Suggest[] = [
  // ask: 한국어 원문은 낱말 알아듣기(answer)에 그대로 쓰고, 말풍선에는 번역된 글자를 보여 준다(웹 AiChat과 같음)
  { key: "pantry", label: tk("냉장고 재료로 만들기"), icon: "basket-outline", ask: tk("냉장고 재료로 만들 수 있는 요리") },
  { key: "quick", label: tk("15분 안에 저녁"), icon: "timer-outline", ask: tk("15분 안에 만드는 요리") },
  { key: "light", label: tk("가벼운 한 끼"), icon: "leaf-outline", ask: tk("가벼운 한 끼 추천") },
  { key: "storage", label: tk("남은 음식 보관법"), icon: "snow-outline", ask: tk("남은 음식 보관법") },
  { key: "reheat", label: tk("다시 데우는 법"), icon: "flame-outline", ask: tk("다시 데우는 법") },
  { key: "sub", label: tk("대체 재료 찾기"), icon: "swap-horizontal-outline", ask: tk("대체 재료") },
];

let seq = 1;

export default function AiChatScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const user = useUser();
  const adult = useIsAdult();
  const reduce = useReducedMotion();
  const params = useLocalSearchParams<{ recipeId?: string; topic?: string; q?: string }>();
  const recipeRes = useAsync(() => api.recipes.get(params.recipeId!), [params.recipeId], !!params.recipeId);
  const recipe: RecipeDetail | undefined = recipeRes.data;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const push = (m: Omit<Extract<Msg, { role: "bot" }>, "id" | "role"> | { role: "user"; text: string }) => {
    setMsgs((l) => [...l, "role" in m ? { id: seq++, role: "user", text: m.text } : { id: seq++, role: "bot", ...m }]);
  };
  const bot = (m: Omit<Extract<Msg, { role: "bot" }>, "id" | "role">) => push(m);

  useEffect(() => {
    const tm = setTimeout(() => scroll.current?.scrollToEnd({ animated: !reduce }), 50);
    return () => clearTimeout(tm);
  }, [msgs.length, busy, reduce]);

  const cards = (l: RecipeCard[]) => visibleCards(l, adult, true).filter((x) => !isAd(x)).slice(0, 4);
  const openRecipe = (id: number) => router.push({ pathname: "/recipe/[id]", params: { id: String(id) } });

  /** 재료 사전에서 이름으로 찾기(실패하면 null). */
  const lookup = async (name: string): Promise<IngredientInfo | null> => {
    try {
      return (await api.ingredients.search(name, 3))[0] ?? null;
    } catch {
      return null;
    }
  };

  // ── 답 만들기(기존 데이터 우선)
  const cookable = async () => {
    const entries = pantryEntriesStore.get();
    const legacy = pantryStore.get();
    if (!entries.length && !legacy.length && !user) {
      return bot({
        text: t("가진 재료를 먼저 알려 주세요. 냉장고 재료를 고르면 지금 만들 수 있는 요리를 찾아 드려요."),
        more: { label: t("가진 재료 고르기"), onPress: () => router.navigate("/fridge") },
      });
    }
    try {
      const res = await api.pantry.cookable({ items: entries.length ? entries : undefined, useSaved: true, limit: 8 });
      const found = cards([...res.ready, ...res.almost].map((x) => x.recipe));
      if (found.length) {
        return bot({
          text: res.ready.length ? t("지금 가진 재료로 바로 만들 수 있는 요리예요.") : t("한두 가지만 사면 만들 수 있는 요리예요."),
          recipes: found,
          lines: res.bestBuys[0] ? [t("{name}을(를) 사면 {n}가지를 더 만들 수 있어요.", { name: res.bestBuys[0].name, n: res.bestBuys[0].unlocks })] : undefined,
          more: { label: t("자세히 분석하기"), onPress: () => router.navigate("/fridge") },
        });
      }
    } catch (e) {
      if (errorKind(e) === "offline") return bot({ text: errorMessage(e) });
    }
    // 규칙 결과가 없으면 AI 추천(키가 없으면 서버가 규칙으로)
    try {
      const names = entries.length ? entries.map((x) => x.name) : legacy;
      const ai = await api.ai.pantryRecipe({ ingredients: names });
      const found = cards(ai.matches);
      if (found.length || ai.idea) {
        return bot({
          text: found.length ? t("가진 재료와 잘 맞는 요리를 골랐어요.") : t("이런 요리는 어때요? {title}", { title: ai.idea?.title ?? "" }),
          recipes: found,
          lines: ai.idea?.missing.length ? [t("더 있으면 좋은 재료: {items}", { items: ai.idea.missing.join(", ") })] : undefined,
          ai: ai.engine === "AI",
        });
      }
    } catch (e) {
      if (errorKind(e) === "limit" || errorKind(e) === "plan") {
        return bot({ text: t("이번 달 AI 추천을 다 썼어요."), more: { label: t("구독 알아보기"), onPress: () => router.push({ pathname: "/paywall", params: { reason: "ai" } }) } });
      }
    }
    bot({ text: t("지금 재료로는 맞는 요리를 찾지 못했어요. 재료를 더 넣어 볼까요?"), more: { label: t("가진 재료 고치기"), onPress: () => router.navigate("/fridge") } });
  };

  const search = async (query: Parameters<typeof api.recipes.list>[0], text: string, empty: string) => {
    try {
      const found = cards((await api.recipes.list({ size: 8, ...query })).items);
      if (found.length) return bot({ text, recipes: found });
      bot({ text: empty });
    } catch (e) {
      bot({ text: errorMessage(e) });
    }
  };

  const storage = async (name?: string) => {
    const targets: { name: string; slug?: string }[] = name
      ? [{ name }]
      : (recipe?.ingredients ?? []).filter((i) => i.ingredientSlug).slice(0, 3).map((i) => ({ name: i.name, slug: i.ingredientSlug }));
    const infos = await Promise.all(targets.map((x) => (x.slug ? api.ingredients.get(x.slug).catch(() => null) : lookup(x.name))));
    const lines = infos.flatMap((info) => (info && info.storage.length ? [`${info.name}: ${info.storage[0]}`] : []));
    const src = infos.find((x) => x?.source)?.source;
    bot({
      text: name ? t("{name} 보관법이에요.", { name }) : t("남은 음식은 이렇게 보관해요."),
      lines: name && !lines.length ? [t("재료 사전에 '{name}' 보관법이 아직 없어요.", { name }), ...BASIC_STORAGE.map((x) => t(x))] : [...BASIC_STORAGE.map((x) => t(x)), ...lines],
      source: lines.length ? `${t("재료 사전")}${src ? ` · ${src}` : ""}` : undefined,
    });
  };

  const substitute = async (name: string) => {
    try {
      if (recipe) {
        const res = await api.ai.substitute(recipe.id, name);
        return bot({ text: t("{name} 대신 이렇게 써 보세요.", { name }), subs: res.options, ai: res.engine === "AI" });
      }
    } catch (e) {
      if (errorKind(e) === "limit") return bot({ text: t("이번 달 AI 답변을 다 썼어요."), more: { label: t("구독 알아보기"), onPress: () => router.push({ pathname: "/paywall", params: { reason: "ai" } }) } });
    }
    const info = await lookup(name);
    bot(
      info
        ? { text: t("{name} 대신 쓸 재료예요.", { name: info.name }), subs: info.substitutes, source: info.source ? `${t("재료 사전")} · ${nutritionSourceLabel(info.source)}` : t("재료 사전") }
        : { text: t("재료 사전에서 '{name}'을(를) 찾지 못했어요. 다른 이름으로 써 볼까요?", { name }) },
    );
  };

  /** 자유 질문: 낱말로 주제를 고르고, 남은 말은 재료·요리 이름으로 본다. */
  const answer = async (text: string) => {
    const name = stripIntentWords(
      text.replace(/(보관법?|보관|대체\s*재료|대체|대신|뭘로|다시|데우는\s*법|데우기|데우|어떻게|해요|하나요|알려\s*줘|추천|\?|은|는|을|를)/g, " "),
    )
      .trim()
      .split(/\s+/)[0];
    if (/냉장고|가진\s*재료|남은\s*재료|있는\s*재료|만들\s*수\s*있는|뭐\s*만들|뭘\s*만들/.test(text) || hasIntent(text, "leftover")) return cookable();
    if (/데우/.test(text) || hasIntent(text, "reheat")) return bot({ text: t("다시 데울 때는 이렇게 해요."), lines: REHEAT[recipe?.category ?? "COOKING"]?.map((x) => t(x)) });
    if (/보관/.test(text) || hasIntent(text, "store")) return storage(name || undefined);
    if (/대체|대신|없으면|없어/.test(text) || hasIntent(text, "substitute")) {
      if (name) return substitute(name);
      if (recipe) return bot({ text: t("어떤 재료가 없나요? 눌러서 골라 주세요."), pickFrom: recipe.ingredients.map((i) => i.name) });
      return bot({ text: t("없는 재료 이름을 써 주세요. 예: 버터 대체") });
    }
    const min = minutesIn(text);
    if (min || /빨리|빠른|간단/.test(text) || hasIntent(text, "quick")) {
      const m = min ?? 15;
      return search({ maxMinutes: m, sort: "POPULAR" }, t("{n}분 안에 만들 수 있는 요리예요.", { n: m }), t("{n}분 안에 만드는 요리를 찾지 못했어요.", { n: m }));
    }
    if (/가벼운|다이어트|저칼로리|칼로리|담백/.test(text) || hasIntent(text, "light")) {
      return search({ sort: "KCAL_ASC" }, t("1인분 열량이 낮은 요리부터 골랐어요."), t("가벼운 요리를 찾지 못했어요."));
    }
    // 재료 이름이면 사전(보관·대체) + 그 재료로 만드는 요리
    const key = name || text;
    const [info, found] = await Promise.all([
      lookup(key),
      api.recipes
        .list({ q: key, size: 8 })
        .then((r) => cards(r.items))
        .catch(() => [] as RecipeCard[]),
    ]);
    if (info || found.length) {
      return bot({
        text: found.length ? t("'{key}'(으)로 찾은 요리예요.", { key }) : t("{name}에 대해 알려 드릴게요.", { name: info!.name }),
        recipes: found,
        lines: info ? [...info.storage.slice(0, 1).map((s) => t("보관: {text}", { text: s })), ...info.substitutes.slice(0, 2).map((s) => `${t("대신: {name}", { name: s.name })}${s.ratio ? ` (${s.ratio})` : ""}`)] : undefined,
        source: info ? (info.source ? `${t("재료 사전")} · ${nutritionSourceLabel(info.source)}` : t("재료 사전")) : undefined,
        more: info ? { label: t("재료 자세히 보기"), onPress: () => router.push({ pathname: "/ingredients/[slug]", params: { slug: info.slug } }) } : undefined,
      });
    }
    bot({
      text: t("아직 답을 찾지 못했어요. 요리 이름·재료·보관법·데우는 법·대체 재료는 바로 답할 수 있어요."),
      more: {
        label: t("커뮤니티에 물어보기"),
        onPress: () =>
          requireLogin(t("질문은 로그인한 뒤에 할 수 있어요.")) &&
          router.push(recipe ? { pathname: "/community/ask", params: { recipeId: String(recipe.id) } } : "/community/ask"),
      },
    });
  };

  /** shown: 말풍선에 보일 글(없으면 raw). 추천 칩은 한국어 원문으로 알아듣고 화면 언어로 보여 준다 */
  const send = async (raw: string, shown?: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    haptic.tap();
    setQ("");
    push({ role: "user", text: shown ?? text });
    setBusy(true);
    try {
      await answer(text);
    } catch (e) {
      bot({ text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  // 다른 화면에서 질문·주제를 들고 왔으면 한 번 바로 묻는다
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    if (params.recipeId && !recipe && recipeRes.loading) return;
    started.current = true;
    if (params.q) void send(params.q);
    else if (params.topic === "substitute") {
      setChosen("sub");
      push({ role: "user", text: recipe ? t("{title}에 없는 재료가 있어요", { title: recipe.title }) : t("대체 재료") });
      bot(recipe ? { text: t("어떤 재료가 없나요? 눌러서 골라 주세요."), pickFrom: recipe.ingredients.map((i) => i.name) } : { text: t("없는 재료 이름을 써 주세요. 예: 버터 대체") });
    }
  }, [recipe, recipeRes.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const greet = recipe ? t("{title}에 대해 무엇이든 물어보세요.", { title: recipe.title }) : t("오늘은 무슨 요리를 해 볼까요?");

  return (
    <View style={[styles.root, skyBg(p), { paddingTop: insets.top }]}>
      {/* 머리: 뒤로 · 둥근 ✦ + 솥담 AI + 초록 점 대화 가능 · ⋯ */}
      <View style={styles.head}>
        <IconCircle icon="chevron-back" label={t("이전")} onPress={goBack} />
        <View style={styles.headMid}>
          <View style={[styles.logo, { backgroundColor: p.accentSoft, borderColor: p.accent }]} importantForAccessibility="no-hide-descendants">
            <Text style={{ color: p.accent, fontSize: 18, lineHeight: 22, fontFamily: fonts.bold }}>✦</Text>
          </View>
          <View>
            <Text variant="bodyBold" accessibilityRole="header">
              {t("솥담 AI")}
            </Text>
            <View style={styles.status}>
              <View style={[styles.statusDot, { backgroundColor: online ? p.success : p.faint }]} />
              <Text variant="caption" color={p.muted}>
                {online ? t("대화 가능") : t("인터넷 연결 안 됨")}
              </Text>
            </View>
          </View>
        </View>
        <IconCircle icon="ellipsis-horizontal" label={t("더 보기")} onPress={() => setMenu(true)} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          <Bubble side="bot">
            <Text variant="body">{greet}</Text>
            <Text variant="caption" color={p.muted}>
              {t("가진 재료·요리 이름·보관법·대체 재료를 물어보면 레시피와 재료 사전으로 먼저 답해요.")}
            </Text>
          </Bubble>

          {/* 제안 칩 2열 */}
          <View style={styles.suggests}>
            {SUGGESTS.map((s) => {
              const on = chosen === s.key;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => {
                    setChosen(s.key);
                    void (s.key === "sub" && recipe
                      ? send(`${recipe.title} 대체 재료`, t("{title} 대체 재료", { title: recipe.title }))
                      : send(s.ask, t(s.ask)));
                  }}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: busy }}
                  accessibilityLabel={t(s.label)}
                  style={({ pressed }) => [styles.suggest, { borderColor: on ? p.accent : p.line, backgroundColor: on ? p.accentSoft : "transparent", opacity: pressed ? 0.75 : 1 }]}
                >
                  <Ionicons name={s.icon} size={16} color={on ? p.accent : p.muted} />
                  <Text variant="bodyBold" color={on ? p.accent : p.text} numberOfLines={1} style={{ fontSize: 14, flexShrink: 1 }}>
                    {t(s.label)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {msgs.map((m) =>
            m.role === "user" ? (
              <View key={m.id} style={[styles.userBubble, { backgroundColor: p.accent }]}>
                <Text variant="bodyBold" color={p.onAccent}>
                  {m.text}
                </Text>
              </View>
            ) : (
              <BotAnswer key={m.id} m={m} onOpen={openRecipe} onPick={(n) => void send(`${n} 대체`, t("{name} 대체", { name: n }))} />
            ),
          )}
          {busy ? (
            <Bubble side="bot">
              <Text variant="body" color={p.muted} accessibilityLiveRegion="polite">
                {t("찾는 중이에요…")}
              </Text>
            </Bubble>
          ) : null}
          <Text variant="caption" color={p.faint} center style={{ marginTop: 6 }}>
            {t("건강·알레르기는 꼭 제품 표시 사항을 확인해요.")}
          </Text>
        </ScrollView>

        {/* 입력 알약 + orange 원형 보내기(56) */}
        <View style={[styles.inputBar, { paddingBottom: insets.bottom + 10 }]}>
          <View style={[styles.input, glass(p)]}>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={t("AI에게 물어보세요")}
              placeholderTextColor={p.muted}
              onSubmitEditing={() => void send(q)}
              returnKeyType="send"
              accessibilityLabel={t("AI에게 물어보기")}
              selectionColor={p.accent}
              style={[styles.inputText, { color: p.text }]}
            />
          </View>
          <Pressable
            onPress={() => void send(q)}
            disabled={!q.trim() || busy}
            accessibilityRole="button"
            accessibilityLabel={t("보내기")}
            accessibilityState={{ disabled: !q.trim() || busy }}
            style={({ pressed }) => [styles.send, { backgroundColor: p.accent, opacity: !q.trim() || busy ? 0.5 : pressed ? 0.85 : 1 }]}
          >
            <Ionicons name="paper-plane" size={22} color={p.onAccent} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Sheet visible={menu} onClose={() => setMenu(false)}>
        <Text variant="h2">{t("더 보기")}</Text>
        <View style={[styles.menu, glass(p)]}>
          <ListRow
            icon="refresh-outline"
            label={t("대화 지우기")}
            onPress={() => {
              setMsgs([]);
              setChosen(null);
              setMenu(false);
            }}
          />
          <ListRow
            icon="basket-outline"
            label={t("가진 재료 고치기")}
            onPress={() => {
              setMenu(false);
              router.navigate("/fridge");
            }}
          />
          <ListRow
            icon="chatbubbles-outline"
            label={t("커뮤니티에 물어보기")}
            last
            onPress={() => {
              setMenu(false);
              if (requireLogin(t("질문은 로그인한 뒤에 할 수 있어요."))) router.push("/community/ask");
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

function Bubble({ side, children }: { side: "bot" | "user"; children: ReactNode }) {
  const p = usePalette();
  return <View style={[styles.botBubble, side === "bot" ? glass(p) : { backgroundColor: p.accent }]}>{children}</View>;
}

function BotAnswer({ m, onOpen, onPick }: { m: Extract<Msg, { role: "bot" }>; onOpen: (id: number) => void; onPick: (name: string) => void }) {
  const p = usePalette();
  return (
    <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
      <Bubble side="bot">
        <Text variant="body">{m.text}</Text>
        {m.lines?.map((l, i) => (
          <View key={i} style={styles.line}>
            <View style={[styles.bullet, { backgroundColor: p.accent }]} />
            <Text variant="body" color={p.muted} style={{ flex: 1 }}>
              {l}
            </Text>
          </View>
        ))}
        {m.subs ? (
          m.subs.length ? (
            m.subs.map((o) => (
              <View key={o.name} style={{ gap: 2 }}>
                <View style={styles.line}>
                  <Text variant="bodyBold" style={{ flex: 1 }}>
                    {o.name}
                  </Text>
                  {o.ratio ? (
                    <Text variant="caption" color={p.muted}>
                      {o.ratio}
                    </Text>
                  ) : null}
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
        ) : null}
        {m.pickFrom ? (
          <View style={styles.pickWrap}>
            {m.pickFrom.map((n, i) => (
              <Pressable
                key={`${n}-${i}`}
                onPress={() => onPick(n)}
                accessibilityRole="button"
                accessibilityLabel={t("{name} 대체 재료 보기", { name: n })}
                style={({ pressed }) => [styles.pick, { borderColor: p.line, opacity: pressed ? 0.7 : 1 }]}
              >
                <Text variant="bodyBold" style={{ fontSize: 14 }}>
                  {n}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {m.source ? (
          <Text variant="caption" color={p.faint}>
            {t("출처: {source}", { source: m.source })}
          </Text>
        ) : null}
        {m.ai ? (
          <Text variant="caption" color={p.faint}>
            {t("AI가 고른 답이에요. 맛과 양은 조금씩 달라질 수 있어요.")}
          </Text>
        ) : null}
        {m.more ? (
          <Pressable onPress={m.more.onPress} accessibilityRole="button" style={styles.more}>
            <Text variant="bodyBold" color={p.accent} style={{ fontSize: 15 }}>
              {m.more.label}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={p.accent} />
          </Pressable>
        ) : null}
      </Bubble>
      {/* 레시피 답: 사진 썸네일 + 말풍선(누르면 상세) */}
      {m.recipes?.map((r) => (
        <Pressable
          key={r.id}
          onPress={() => onOpen(r.id)}
          accessibilityRole="button"
          accessibilityLabel={`${r.sponsor ? t("광고, {brand} 협찬, ", { brand: r.sponsor.brand }) : ""}${r.title}, ${minutesLabel(r.minutes)}${r.rating ? t(", 별점 {n}", { n: r.rating.toFixed(1) }) : ""}${r.access !== "FREE" ? t(", 잠김") : ""}`}
          style={({ pressed }) => [styles.recipeRow, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Cover uri={r.coverUrl} category={r.category} dish={r} emojiSize={22} rounded={16} style={styles.recipeImg} />
          <View style={[styles.recipeBubble, glass(p)]}>
            <Text variant="bodyBold" numberOfLines={1}>
              {r.title}
            </Text>
            <Text variant="caption" color={p.muted} numberOfLines={1}>
              {r.rating ? (
                <Text variant="caption" color={p.star}>
                  ★{" "}
                </Text>
              ) : null}
              {r.rating ? `${r.rating.toFixed(1)} · ` : ""}
              {minutesLabel(r.minutes)}
              {r.sponsor ? ` · ${t("광고")} · ${r.sponsor.brand}` : ""}
              {r.access !== "FREE" ? ` · ${t("잠김")}` : ""}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={p.faint} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: space.screenX, minHeight: 60 },
  headMid: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  logo: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  status: { flexDirection: "row", alignItems: "center", gap: 5 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  list: { paddingHorizontal: space.screenX, paddingTop: 8, paddingBottom: 16, gap: 12 },
  botBubble: { alignSelf: "flex-start", maxWidth: "88%", borderRadius: 20, borderTopLeftRadius: 6, padding: 14, gap: 6 },
  userBubble: { alignSelf: "flex-end", maxWidth: "82%", borderRadius: 20, borderTopRightRadius: 6, paddingHorizontal: 16, paddingVertical: 12 },
  suggests: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  suggest: { width: "48.8%", flexDirection: "row", alignItems: "center", gap: 6, minHeight: size.touchMin, borderRadius: r5.pill, borderWidth: 1, paddingHorizontal: 14 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  pickWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pick: { minHeight: 40, borderWidth: 1, borderRadius: r5.pill, paddingHorizontal: 14, justifyContent: "center" },
  more: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: size.touchMin },
  recipeRow: { flexDirection: "row", alignItems: "center", gap: 10, maxWidth: "94%", minHeight: 64 },
  recipeImg: { width: 60, height: 60 },
  recipeBubble: { flex: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  inputBar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: space.screenX, paddingTop: 8 },
  input: { flex: 1, height: 56, borderRadius: r5.pill, paddingHorizontal: 20, justifyContent: "center" },
  inputText: { fontFamily: fonts.regular, fontSize: 16, height: 54 },
  send: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  menu: { borderRadius: r5.small, paddingHorizontal: 14 },
});
