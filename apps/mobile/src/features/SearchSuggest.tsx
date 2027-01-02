import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, BackHandler, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextStyle } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glyph, Ic, Ionicons } from "@/ui/Icon";
import {
  addRecentSearch, cleanSearchTerm, COURSE_EMOJI, countryName, getLocale, intlLocale, levelLabel, METHOD_EMOJI, parseRecentSearches,
  removeRecentSearch, searchKey, splitSearchMatch, t, themeEmoji, themeLabel,
  type Course, type RecentSearch, type RecipeCard, type RecipeTheme, type SearchAutocomplete, type SearchBrowse, type SearchTrending,
} from "@sotdam/shared";
import { api } from "@/lib/api";
import { COOKING_METHODS, cookingMethodLabel, courseLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { readJson, writeJson } from "@/lib/storage";
import { useAsync } from "@/lib/useAsync";
import { Cover } from "@/ui/Cover";
import { Text } from "@/ui/Text";
import { fonts, press, skyBg, usePalette, type Palette } from "@/ui/theme";

/*
 * 앱 찾기 '검색' 화면(검색줄을 누르면 화면 전체로 열린다). 웹 SearchBox 와 같은 구성:
 * - 비었을 때: 최근 검색어 · 인기 검색어(알약 칩 + 순위) · 많이 찾는 레시피(대표 사진) · 둘러보기(테마 · 음식 종류 · 조리법 아이콘 원)
 * - 쓰는 중: ‘검색어’ 검색(결과 수) · 키워드 · 재료(동그라미) · 레시피(대표 사진) — 맞은 글자는 강조색
 * - 화면 언어(Accept-Language)마다 서버가 따로 맞추고 센다. 한글은 입력 도중("김ㅊ") · 초성으로도.
 */

const RECENT_KEY = "sotdam.recentSearches.v1";
const RECENT_OFF_KEY = "sotdam.recentSearchesOff.v1";
const DEBOUNCE_MS = 120;
const BROWSE_COURSES: Course[] = ["RICE", "SOUP", "SIDE", "MAIN", "NOODLE", "SALAD", "BREAD", "DESSERT", "DRINK", "PRESERVE"];
const acCache = new Map<string, SearchAutocomplete>();
const cacheKeyOf = (q: string) => `${getLocale()}|${searchKey(q)}`;

async function readRecent() { return parseRecentSearches(await readJson<unknown>(RECENT_KEY, [])); }

/** 검색어를 확정했을 때(최근 검색어 + 인기 검색어에 센다) */
export async function rememberSearch(q: string) {
  const term = cleanSearchTerm(q);
  if (!term) return;
  void api.search.log({ q: term }).catch(() => {});
  if (!(await readJson<boolean>(RECENT_OFF_KEY, false))) await writeJson(RECENT_KEY, addRecentSearch(await readRecent(), term));
}

/** 검색으로 레시피를 골랐을 때(많이 찾는 레시피에 센다) */
export async function rememberPick(q: string, recipeId: number) {
  const term = cleanSearchTerm(q);
  void api.search.log({ q: term || undefined, recipeId }).catch(() => {});
  if (term && !(await readJson<boolean>(RECENT_OFF_KEY, false))) await writeJson(RECENT_KEY, addRecentSearch(await readRecent(), term));
}

function Hl({ text, q, color, base }: { text: string; q: string; color: string; base?: StyleProp<TextStyle> }) {
  const parts = q ? splitSearchMatch(text, q) : null;
  if (!parts) return <Text style={base} numberOfLines={1}>{text}</Text>;
  return (
    <Text style={base} numberOfLines={1}>
      {parts[0]}<Text style={{ color, fontFamily: fonts.bold }}>{parts[1]}</Text>{parts[2]}
    </Text>
  );
}

export function SearchSuggest({ text, setText, onSearch, onBrowse, onClose }: {
  text: string;
  setText: (v: string) => void;
  /** 검색어 확정(결과를 바로 보여 준다) */
  onSearch: (term: string) => void;
  /** 둘러보기(테마 · 음식 종류 · 조리법)를 골랐을 때 */
  onBrowse?: (b: SearchBrowse) => void;
  onClose: () => void;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const q = text.trim();
  const locale = getLocale();
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [off, setOff] = useState(false);
  useEffect(() => {
    void readRecent().then(setRecent);
    void readJson<boolean>(RECENT_OFF_KEY, false).then(setOff);
  }, []);
  // 안드로이드 뒤로 가기: 검색 화면만 닫는다
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);

  // ── 자동완성 ──
  const [ac, setAc] = useState<SearchAutocomplete | null>(null);
  const [acLoading, setAcLoading] = useState(false);
  const [acError, setAcError] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    if (!q) { setAc(null); setAcLoading(false); setAcError(false); return; }
    const hit = acCache.get(cacheKeyOf(q));
    if (hit) { setAc(hit); setAcLoading(false); setAcError(false); return; }
    setAcLoading(true);
    const my = ++seq.current;
    const id = setTimeout(() => {
      api.search.autocomplete(q, 6).then((r) => {
        acCache.set(cacheKeyOf(q), r);
        if (acCache.size > 60) acCache.delete(acCache.keys().next().value as string);
        if (my === seq.current) { setAc(r); setAcError(false); }
      }).catch(() => { if (my === seq.current) setAcError(true); })
        .finally(() => { if (my === seq.current) setAcLoading(false); });
    }, DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [q, locale]);
  const acFresh = !!ac && searchKey(ac.q) === searchKey(q);
  const shownAc = acFresh ? ac : ac && acLoading ? ac : null;

  const trending = useAsync<SearchTrending>(() => api.search.trending(), [locale]);
  const themes = useAsync(() => api.recipes.themes(), [locale], !!onBrowse);

  const search = useCallback((term: string) => {
    const s = cleanSearchTerm(term);
    if (!s) return;
    void rememberSearch(s);
    setText(s);
    onSearch(s);
    onClose();
  }, [setText, onSearch, onClose]);
  const openRecipe = useCallback((r: RecipeCard) => {
    void rememberPick(q, r.id);
    onClose();
    router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } });
  }, [q, onClose]);
  const browse = useCallback((b: SearchBrowse) => { onBrowse?.(b); onClose(); }, [onBrowse, onClose]);
  const setRecentList = (next: RecentSearch[]) => { setRecent(next); void writeJson(RECENT_KEY, next); };
  const toggleSave = () => { const next = !off; setOff(next); void writeJson(RECENT_OFF_KEY, next); };

  const keywords = useMemo(() => {
    if (!q) return [] as { term: string; recent: boolean }[];
    const k = searchKey(q);
    const mine = off ? [] : recent.filter((r) => searchKey(r.q) !== k && splitSearchMatch(r.q, q)).slice(0, 2).map((r) => ({ term: r.q, recent: true }));
    const seen = new Set(mine.map((x) => searchKey(x.term)));
    const pop = acFresh && ac ? ac.terms.filter((x) => !seen.has(searchKey(x))).map((x) => ({ term: x, recent: false })) : [];
    return [...mine, ...pop];
  }, [q, recent, off, ac, acFresh]);
  useEffect(() => {
    if (!acFresh || !ac) return;
    const n = ac.recipes.length + ac.ingredients.length + keywords.length;
    AccessibilityInfo.announceForAccessibility(n ? t("자동완성 {n}개", { n }) : t("맞는 자동완성이 없어요"));
  }, [acFresh, ac, keywords.length]);

  const s = useMemo(() => makeStyles(p), [p]);
  const accentBg = p.accentSoft;

  return (
    <View style={[StyleSheet.absoluteFill, skyBg(p), { paddingTop: insets.top, zIndex: 50 }]} accessibilityViewIsModal>
      {/* 머리: 뒤로 · 홈 · 제목 */}
      <View style={s.header}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("검색 닫기")} hitSlop={6} style={({ pressed }) => [s.iconBtn, press(pressed, "icon")]}>
          <Ionicons name="arrow-back" size={24} color={p.text} />
        </Pressable>
        <Pressable onPress={() => { onClose(); router.navigate("/"); }} accessibilityRole="button" accessibilityLabel={t("홈")} hitSlop={6} style={({ pressed }) => [s.iconBtn, press(pressed, "icon")]}>
          <Ionicons name="home-outline" size={22} color={p.text} />
        </Pressable>
        <Text variant="topTitle" style={s.title} accessibilityRole="header">{t("검색")}</Text>
      </View>

      {/* 검색창: 오른쪽 돋보기(강조색) */}
      <View style={s.inputWrap}>
        <View style={[s.input, { borderColor: p.gold, backgroundColor: p.glass }]}>
          <TextInput
            ref={inputRef}
            autoFocus
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => search(text)}
            placeholder={t("레시피나 재료를 검색하세요")}
            placeholderTextColor={p.muted}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            selectionColor={p.gold}
            accessibilityLabel={t("레시피 검색")}
            style={[s.inputText, { color: p.text }]}
          />
          {text ? (
            <Pressable onPress={() => { setText(""); inputRef.current?.focus(); }} accessibilityRole="button" accessibilityLabel={t("지우기")} hitSlop={6} style={s.clear}>
              <Ionicons name="close" size={18} color={p.faint} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => (q ? search(q) : inputRef.current?.focus())} accessibilityRole="button" accessibilityLabel={t("찾기")} hitSlop={6} style={({ pressed }) => [s.searchBtn, press(pressed, "icon")]}>
            <Ionicons name="search-outline" size={24} color={p.gold} />
          </Pressable>
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 48 }}>
        {!q ? (
          <>
            {/* 최근 검색어 */}
            <View style={s.bigHead}>
              <Text style={s.bigLabel} accessibilityRole="header">{t("최근 검색어")}</Text>
              {!off && recent.length ? (
                <Pressable onPress={() => setRecentList([])} accessibilityRole="button" hitSlop={8}><Text variant="caption" color={p.muted}>{t("모두 지우기")}</Text></Pressable>
              ) : null}
            </View>
            {off ? <Text variant="caption" color={p.muted} style={{ fontSize: 14 }}>{t("최근 검색어 저장이 꺼져 있어요.")}</Text>
              : !recent.length ? <Text variant="caption" color={p.muted} style={{ fontSize: 14 }}>{t("최근 검색 내역이 없어요.")}</Text>
              : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.bleed} contentContainerStyle={s.hRow}>
                  {recent.map((r) => (
                    <View key={r.q} style={[s.chip, { borderColor: p.line }]}>
                      <Pressable onPress={() => search(r.q)} accessibilityRole="button" accessibilityLabel={t("{q} 검색", { q: r.q })} style={s.chipMain}>
                        <Text variant="caption" style={{ fontSize: 14, maxWidth: 160 }} numberOfLines={1}>{r.q}</Text>
                      </Pressable>
                      <Pressable onPress={() => setRecentList(removeRecentSearch(recent, r.q))} accessibilityRole="button" accessibilityLabel={t("{q} 지우기", { q: r.q })} hitSlop={6} style={s.chipX}>
                        <Ionicons name="close" size={14} color={p.faint} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              )}
            <Pressable onPress={toggleSave} accessibilityRole="button" style={{ alignSelf: "flex-end", paddingVertical: 6 }} hitSlop={6}>
              <Text variant="caption" color={p.faint} style={{ fontSize: 13 }}>{off ? t("검색어 저장 켜기") : t("검색어 저장 끄기")}</Text>
            </Pressable>

            {/* 인기 검색어(알약 칩) */}
            <View style={s.bigHead}>
              <Text style={s.bigLabel} accessibilityRole="header">{t("인기 검색어")}</Text>
              {trending.data ? (
                <Text variant="caption" color={p.faint} style={{ fontSize: 13, flexShrink: 1 }} numberOfLines={1}>
                  {trending.data.basis === "SEARCHES"
                    ? t("최근 7일, {time} 기준", { time: new Intl.DateTimeFormat(intlLocale(), { hour: "2-digit", minute: "2-digit" }).format(new Date(trending.data.updatedAt)) })
                    : t("추천 검색어")}
                </Text>
              ) : null}
            </View>
            {trending.loading ? <ActivityIndicator color={p.gold} style={{ alignSelf: "flex-start", marginVertical: 8 }} />
              : trending.error ? (
                <Pressable onPress={trending.reload} accessibilityRole="button"><Text variant="caption" color={p.muted}>{t("인기 검색어를 불러오지 못했어요.")} {t("다시 시도")}</Text></Pressable>
              ) : trending.data?.terms.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.bleed} contentContainerStyle={s.hRow}>
                  {trending.data.terms.map((x) => {
                    const ch = x.change === "UP" ? t("{n}계단 올랐어요", { n: x.diff }) : x.change === "DOWN" ? t("{n}계단 내려갔어요", { n: x.diff }) : x.change === "NEW" ? t("새로 올랐어요") : "";
                    return (
                      <Pressable key={x.term} onPress={() => search(x.term)} accessibilityRole="button"
                        accessibilityLabel={`${t("{n}위", { n: x.rank })}, ${x.term}${ch ? ", " + ch : ""}`}
                        style={({ pressed }) => [s.pill, { backgroundColor: accentBg }, press(pressed, "sm")]}>
                        <Text style={[s.pillText, { color: p.gold, opacity: 0.7 }]}>{x.rank}</Text>
                        <Text style={[s.pillText, { color: p.gold }]} numberOfLines={1}>{x.term}</Text>
                        {x.change === "NEW" ? <Text style={{ fontFamily: fonts.heavy, fontSize: 13, color: p.gold }}>N</Text>
                          : x.change === "UP" ? <Updown up n={x.diff} />
                          : x.change === "DOWN" ? <Updown n={x.diff} /> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : <Text variant="caption" color={p.muted} style={{ fontSize: 14 }}>{t("아직 인기 검색어가 없어요.")}</Text>}

            {/* 많이 찾는 레시피 */}
            {trending.data?.recipes.length ? (
              <>
                <View style={s.bigHead}><Text style={s.bigLabel} accessibilityRole="header">{t("많이 찾는 레시피")}</Text></View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={[s.hRow, { gap: 12 }]}>
                  {trending.data.recipes.map((r, i) => (
                    <Pressable key={r.id} onPress={() => openRecipe(r)} accessibilityRole="button" accessibilityLabel={`${t("{n}위", { n: i + 1 })}, ${r.title}`}
                      style={({ pressed }) => [{ width: 104 }, press(pressed, "card")]}>
                      <View style={s.popThumb}>
                        <Cover uri={r.coverUrl} category={r.category} dish={r} style={StyleSheet.absoluteFill} />
                        <View style={[s.popRank, { backgroundColor: i < 3 ? p.accent : "#ffffff" }]}>
                          <Text style={{ fontFamily: fonts.heavy, fontSize: 12, lineHeight: 16 }}>{i + 1}</Text>
                        </View>
                      </View>
                      <Text variant="caption" style={{ fontFamily: fonts.bold, marginTop: 6 }} numberOfLines={2}>{r.title}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            ) : null}

            {/* 둘러보기: 아이콘 원 */}
            {onBrowse ? (
              <>
                <View style={s.bigHead}><Text style={s.bigLabel} accessibilityRole="header">{t("둘러보기")}</Text></View>
                {themes.data?.some((x) => x.count > 0) ? (
                  <BrowseRow p={p} s={s} title={t("테마")} items={themes.data.filter((x) => x.count > 0).map((x) => ({ key: x.theme, emoji: themeEmoji[x.theme] ?? "🏷️", label: themeLabel[x.theme as RecipeTheme] ?? x.theme, run: () => browse({ kind: "theme", value: x.theme }) }))} />
                ) : null}
                <BrowseRow p={p} s={s} title={t("음식 종류")} items={BROWSE_COURSES.map((c) => ({ key: c, emoji: COURSE_EMOJI[c], label: courseLabel[c], run: () => browse({ kind: "course", value: c }) }))} />
                <BrowseRow p={p} s={s} title={t("조리법")} items={COOKING_METHODS.filter((m) => m !== "OTHER").map((m) => ({ key: m, emoji: METHOD_EMOJI[m as keyof typeof METHOD_EMOJI], label: cookingMethodLabel[m], run: () => browse({ kind: "method", value: m }) }))} />
              </>
            ) : null}
          </>
        ) : (
          <>
            {/* ‘검색어’ 검색 */}
            <Pressable onPress={() => search(q)} accessibilityRole="button" style={({ pressed }) => [s.row, { marginTop: 4 }, press(pressed, "sm")]}>
              <Text style={[s.rowText, { flex: 1 }]} numberOfLines={1}>{t("‘{q}’ 검색", { q })}</Text>
              {acFresh && ac?.total ? <Text variant="caption" color={p.faint}>{t("{n}개", { n: ac.total.toLocaleString(intlLocale()) })}</Text> : null}
            </Pressable>

            {/* 키워드 */}
            {keywords.length ? (
              <>
                <Text style={s.label} accessibilityRole="header">{t("키워드")}</Text>
                {keywords.map((x) => (
                  <Pressable key={x.term} onPress={() => search(x.term)} accessibilityRole="button"
                    accessibilityLabel={x.recent ? t("최근 검색어 {q}", { q: x.term }) : t("{q} 검색", { q: x.term })}
                    style={({ pressed }) => [s.row, press(pressed, "sm")]}>
                    <Hl text={x.term} q={q} color={p.gold} base={[s.rowText, { flex: 1 }]} />
                    {x.recent ? <Text variant="caption" color={p.faint} style={{ fontSize: 13 }}>{t("최근")}</Text> : null}
                  </Pressable>
                ))}
              </>
            ) : null}

            {/* 재료(동그라미 그림) */}
            {shownAc?.ingredients.length ? (
              <View style={!acFresh && { opacity: 0.6 }}>
                <Text style={s.label} accessibilityRole="header">{t("재료")}</Text>
                {shownAc.ingredients.map((x) => (
                  <Pressable key={x.slug} onPress={() => search(x.name)} accessibilityRole="button"
                    accessibilityLabel={`${x.alias ? `${x.alias}, ${x.name}` : x.name}, ${t("레시피 {n}개", { n: x.recipeCount })}`}
                    style={({ pressed }) => [s.row, { paddingVertical: 6 }, press(pressed, "sm")]}>
                    <View style={[s.thumb, { borderRadius: 24 }]}><Cover category={undefined} dish={{ title: x.name }} style={StyleSheet.absoluteFill} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Hl text={x.alias || x.name} q={q} color={p.gold} base={s.rowText} />
                      <Text variant="caption" color={p.faint} style={{ fontSize: 13 }} numberOfLines={1}>{x.alias ? `${x.name}, ` : ""}{t("레시피 {n}개", { n: x.recipeCount.toLocaleString(intlLocale()) })}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {/* 레시피(대표 사진) */}
            {shownAc?.recipes.length ? (
              <View style={!acFresh && { opacity: 0.6 }}>
                <Text style={s.label} accessibilityRole="header">{t("레시피")}</Text>
                {shownAc.recipes.map((h) => {
                  const r = h.recipe;
                  return (
                    <Pressable key={r.id} onPress={() => openRecipe(r)} accessibilityRole="button"
                      accessibilityLabel={`${r.title}, ${countryName[r.country] ?? r.country}, ${minutesLabel(r.minutes)}${h.match === "INGREDIENT" && h.ingredient ? `, ${t("재료")} ${h.ingredient}` : ""}`}
                      style={({ pressed }) => [s.row, { paddingVertical: 6 }, press(pressed, "sm")]}>
                      <View style={s.thumb}><Cover uri={r.coverUrl} category={r.category} dish={r} style={StyleSheet.absoluteFill} /></View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                          {h.match === "INGREDIENT"
                            ? <Text style={[s.rowText, { flexShrink: 1 }]} numberOfLines={1}>{r.title}</Text>
                            : <Hl text={r.title} q={q} color={p.gold} base={[s.rowText, { flexShrink: 1 }]} />}
                          {r.verified ? <Ionicons name="shield-checkmark" size={13} color={p.success} accessibilityLabel={t("전문가 검수")} /> : null}
                        </View>
                        {h.match === "INGREDIENT" && h.ingredient ? (
                          <Text variant="caption" color={p.faint} style={{ fontSize: 13 }} numberOfLines={1}>{t("재료")}: {h.ingredient}</Text>
                        ) : (
                          <Text variant="caption" color={p.faint} style={{ fontSize: 13 }} numberOfLines={1}>
                            {countryName[r.country] ?? r.country}, {minutesLabel(r.minutes)}, {levelLabel[r.level]}
                          </Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : !shownAc && acLoading ? (
              <ActivityIndicator color={p.gold} style={{ marginVertical: 18 }} />
            ) : acError && !shownAc ? (
              <Text variant="caption" color={p.muted} style={s.note}>{t("자동완성을 불러오지 못했어요. 엔터를 누르면 바로 찾아요.")}</Text>
            ) : acFresh && ac && !ac.recipes.length && !ac.ingredients.length && !keywords.length ? (
              <Text variant="caption" color={p.muted} style={s.note}>{t("‘{q}’와 딱 맞는 자동완성이 없어요. 엔터를 누르면 비슷한 레시피를 찾아 줘요.", { q })}</Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

/** 오르내림: 위 · 아래 꺾쇠 + 계단 수 */
const Updown = ({ up, n }: { up?: boolean; n: number }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 1 }}><Ic name={up ? "chevronUp" : "chevronDown"} size={10} color="#6e6b65" /><Text variant="caption" color="#6e6b65" style={{ fontSize: 13, lineHeight: 18 }}>{n}</Text></View>
);

function BrowseRow({ p, s, title, items }: { p: Palette; s: Styles; title: string; items: { key: string; emoji: string; label: string; run: () => void }[] }) {
  return (
    <View style={{ marginTop: 10 }}>
      <Text variant="caption" color={p.muted} style={{ fontFamily: fonts.bold, marginBottom: 8 }}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bleed} contentContainerStyle={[s.hRow, { gap: 4, paddingHorizontal: 16 }]}>
        {items.map((x) => (
          <Pressable key={x.key} onPress={x.run} accessibilityRole="button" accessibilityLabel={x.label} style={({ pressed }) => [s.browseItem, press(pressed, "sm")]}>
            <View style={[s.browseCircle, { backgroundColor: p.surface }]}><Glyph e={x.emoji} size={22} /></View>
            <Text variant="caption" style={{ fontSize: 13, lineHeight: 15, textAlign: "center" }} numberOfLines={2}>{x.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function makeStyles(p: Palette) {
  return StyleSheet.create({
    header: { height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
    iconBtn: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
    title: { position: "absolute", left: 0, right: 0, textAlign: "center", zIndex: -1 },
    inputWrap: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8 },
    input: { height: 52, borderRadius: 17, borderWidth: 1, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 4 },
    inputText: { flex: 1, height: 52, fontSize: 16, fontFamily: fonts.regular },
    clear: { width: 36, height: 48, alignItems: "center", justifyContent: "center" },
    searchBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
    bigHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 32, marginTop: 24, marginBottom: 8 },
    bigLabel: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 25, letterSpacing: -0.5, color: p.text },
    label: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: p.muted, marginTop: 18, marginBottom: 4 },
    bleed: { marginHorizontal: -20 },
    hRow: { paddingHorizontal: 20, gap: 8 },
    chip: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 14, height: 42, paddingLeft: 15 },
    chipMain: { height: 42, justifyContent: "center" },
    chipX: { width: 30, height: 42, alignItems: "center", justifyContent: "center" },
    pill: { flexDirection: "row", alignItems: "center", gap: 6, height: 42, borderRadius: 14, paddingHorizontal: 15 },
    pillText: { fontFamily: fonts.bold, fontSize: 14 },
    popThumb: { width: 104, height: 104, borderRadius: 15, overflow: "hidden" },
    popRank: { position: "absolute", left: 6, top: 6, minWidth: 20, height: 22, borderRadius: 7, paddingHorizontal: 5, alignItems: "center", justifyContent: "center" },
    browseItem: { width: 68, alignItems: "center", gap: 6, paddingVertical: 4 },
    browseCircle: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
    row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
    rowText: { fontSize: 16, lineHeight: 22, fontFamily: fonts.regular, color: p.text },
    thumb: { width: 48, height: 48, borderRadius: 12, overflow: "hidden" },
    note: { paddingVertical: 14 },
  });
}
