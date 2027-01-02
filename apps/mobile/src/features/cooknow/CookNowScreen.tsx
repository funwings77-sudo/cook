import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Ionicons } from "@/ui/Icon";
import { COMMON_SEASONINGS, t, tk, type CookableQuery, type CookableResult, type IngredientInfo, type PantryEntry, type PantryRecognize, type PantryZone } from "@sotdam/shared";
import { api, errorKind } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useOnline } from "@/lib/network";
import {
  addEntry,
  cookNowOptionsStore,
  daysLeft,
  guessZone,
  removeEntry,
  toggleEntry,
  updateEntry,
  useCookNowOptions,
  useEntries,
  usePantryEntriesReady,
  ZONES,
  type CookNowOptions,
} from "@/lib/pantryEntries";
import { COOKING_METHODS, cookingMethodLabel, courseLabel, MAIN_COURSES } from "@/lib/labels";
import { useIsAdult, useUser } from "@/lib/session";
import { SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { fonts, glass, r5, size, usePalette } from "@/ui/theme";
import { GlassCard, IconCircle } from "@/ui/V5";
import { CookNowResults } from "@/features/cooknow/Results";
import { IngredientPickerSheet } from "@/features/cooknow/IngredientPickerSheet";
import { dueLabel, ItemSheet, OptionsSheet, SwitchRow } from "@/features/cooknow/Sheets";

const QUICK = [tk("달걀"), tk("두부"), tk("양파"), tk("대파"), tk("김치"), tk("감자"), tk("돼지고기"), tk("밥")];
const SURE = 0.7;

type Recog = { found: string[]; ambiguous: PantryRecognize[]; unknown: string[] };

/**
 * 냉장고털기(탭 · /cook-now): 우리 집 재료 칩(냉장고·냉동실·실온·양념) → 열자마자 분석 →
 * 한 목록 정렬(만들 수 있는 순 기본) → 이것만 사면. 로그인하면 재료가 비어 있을 때 서버가 저장된 냉장고+재고를 합친다.
 */
export function CookNowScreen({ back }: { back?: boolean }) {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const online = useOnline();
  const ready = usePantryEntriesReady();
  const entries = useEntries();
  const opts = useCookNowOptions();

  const [zone, setZone] = useState<PantryZone>("FRIDGE");
  const [text, setText] = useState("");
  const [picker, setPicker] = useState(false);
  const [suggest, setSuggest] = useState<IngredientInfo[]>([]);
  const [recog, setRecog] = useState<Recog | null>(null);
  const [recogBusy, setRecogBusy] = useState(false);
  const [editing, setEditing] = useState<PantryEntry | null>(null);
  const [optsOpen, setOptsOpen] = useState(false);

  const setOpts = (o: CookNowOptions) => cookNowOptionsStore.set(o);

  // ── 자동 완성(잠깐 멈추면 사전에서 찾기)
  useEffect(() => {
    const q = text.trim();
    if (!q || /[,\n]/.test(q)) {
      setSuggest([]);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      api.ingredients
        .search(q, 6)
        .then((l) => alive && setSuggest(l.slice(0, 6)))
        .catch(() => alive && setSuggest([]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [text]);

  const added = (ok: boolean) => {
    if (ok) haptic.tap();
  };

  const addOne = useCallback(
    (name: string, slug?: string, z?: PantryZone) => {
      const ok = addEntry({ name, slug, zone: z ?? (zone === "SEASONING" ? "SEASONING" : guessZone(name, zone)) });
      added(ok);
      return ok;
    },
    [zone],
  );

  const submit = async () => {
    const raw = text.trim();
    if (!raw) return;
    const parts = Array.from(new Set(raw.split(/[,\n、]+/).map((s) => s.trim()).filter(Boolean)));
    setText("");
    setSuggest([]);
    if (parts.length === 1) {
      const exact = suggest.find((s) => s.name === parts[0]);
      addOne(exact?.name ?? parts[0], exact?.slug);
      if (!exact) {
        // 사전 이름·slug만 조용히 채운다
        api.pantry
          .recognize(parts)
          .then(([r]) => {
            if (r?.slug && r.confidence >= SURE) updateEntry(parts[0], { slug: r.slug });
          })
          .catch(() => undefined);
      }
      return;
    }
    // 여러 개: 사전으로 알아보기
    setRecogBusy(true);
    try {
      const rs = await api.pantry.recognize(parts);
      const found: string[] = [];
      const ambiguous: PantryRecognize[] = [];
      const unknown: string[] = [];
      for (const r of rs) {
        if (r.slug && r.name && r.confidence >= SURE) {
          if (addEntry({ name: r.name, slug: r.slug, zone: zone === "SEASONING" ? "SEASONING" : r.zone })) found.push(r.name);
        } else if (r.candidates.length) {
          ambiguous.push(r);
        } else {
          addEntry({ name: r.input, zone: guessZone(r.input, zone) });
          unknown.push(r.input);
        }
      }
      if (found.length || unknown.length) haptic.tap();
      setRecog({ found, ambiguous, unknown });
    } catch {
      // 알아보기가 안 되면 적은 그대로 넣는다
      let any = false;
      for (const n of parts) any = addEntry({ name: n, zone: guessZone(n, zone) }) || any;
      added(any);
      setRecog(null);
    } finally {
      setRecogBusy(false);
    }
  };

  const pickCandidate = (r: PantryRecognize, c?: { slug: string; name: string }) => {
    if (c) addOne(c.name, c.slug, zone === "SEASONING" ? "SEASONING" : r.zone);
    else addOne(r.input, undefined, r.zone);
    setRecog((s) => (s ? { ...s, ambiguous: s.ambiguous.filter((x) => x !== r), found: c ? [...s.found, c.name] : s.found, unknown: c ? s.unknown : [...s.unknown, r.input] } : s));
  };

  // ── 분석: 바뀌면 600ms 뒤 자동, 버튼으로도
  const [result, setResult] = useState<CookableResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const seq = useRef(0);

  const query: CookableQuery = useMemo(
    () => ({
      // 기기 재료가 있으면 그것으로, 비었고 로그인했으면 서버의 저장된 냉장고(+재고)로
      items: entries.length ? entries : undefined,
      useSaved: !entries.length && !!user,
      includeInventory: !!user && opts.includeInventory,
      assumeBasics: opts.assumeBasics,
      allowSubstitutes: opts.allowSubstitutes,
      maxMissing: opts.maxMissing,
      servings: opts.servings,
      maxMinutes: opts.maxMinutes,
      diets: opts.diets.length ? opts.diets : undefined,
      allergenFree: opts.allergenFree.length ? opts.allergenFree : undefined,
      exclude: opts.exclude.length ? opts.exclude : undefined,
      course: opts.course,
      cookingMethod: opts.cookingMethod,
      limit: 50,
    }),
    [entries, opts, user],
  );

  const analyze = useCallback(async () => {
    if (!query.items?.length && !query.useSaved) {
      setResult(null);
      setError(null);
      return;
    }
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const r = await api.pantry.cookable(query);
      if (id === seq.current) setResult(r);
    } catch (e) {
      if (id === seq.current) setError(e);
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => void analyze(), 600);
    return () => clearTimeout(timer);
  }, [analyze, ready]);

  const zoneItems = entries.filter((e) => e.zone === zone);
  const counts = useMemo(() => {
    const c: Record<PantryZone, number> = { FRIDGE: 0, FREEZER: 0, ROOM: 0, SEASONING: 0 };
    entries.forEach((e) => (c[e.zone] += 1));
    return c;
  }, [entries]);
  const optCount =
    (opts.servings ? 1 : 0) + (opts.maxMinutes ? 1 : 0) + (opts.allowSubstitutes ? 0 : 1) + (opts.maxMissing !== 2 ? 1 : 0) + opts.exclude.length + opts.diets.length + opts.allergenFree.length;
  const limit = error != null && errorKind(error) === "limit";

  return (
    <Screen
      back={back}
      tabs={!back}
      headline={{ strong: t("냉장고털기") }}
      subtitle={t("우리 집 재료로 만들 수 있는 요리")}
      right={<IconCircle icon="options-outline" label={optCount ? t("자세히, {n}개 고름", { n: optCount }) : t("자세히")} badge={optCount || undefined} onPress={() => setOptsOpen(true)} />}
    >
      <Text variant="caption" color={p.muted}>
        {user ? t("재료는 내 냉장고에 저장돼요. 비워 두면 저장된 냉장고와 재고로 찾아요.") : t("로그인하지 않아도 돼요. 재료는 이 기기에만 저장돼요.")}
      </Text>
      {/* 두는 곳 */}
      <View style={[styles.segment, { backgroundColor: p.surface }]} accessibilityRole="tablist">
        {ZONES.map((z) => {
          const on = zone === z.key;
          return (
            <Pressable
              key={z.key}
              onPress={() => setZone(z.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${t(z.label)}, ${t("{n}개", { n: counts[z.key] })}`}
              style={[styles.seg, on && styles.segOn]}
            >
              <Text variant={on ? "bodyBold" : "body"} style={{ fontSize: 15, lineHeight: 20 }} numberOfLines={1}>
                {t(z.label)}
                {counts[z.key] ? ` ${counts[z.key]}` : ""}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 이 칸의 재료 */}
      {zoneItems.length ? (
        <View style={styles.wrap}>
          {zoneItems
            .filter((e) => zone !== "SEASONING" || !(COMMON_SEASONINGS as readonly string[]).includes(e.name))
            .map((e) => (
              <ItemChip key={e.name} e={e} onPress={() => setEditing(e)} onRemove={() => removeEntry(e.name)} />
            ))}
        </View>
      ) : null}

      {/* 입력 */}
      <View style={{ gap: 8 }}>
        <View style={[styles.input, glass(p)]}>
          <Ionicons name="add-circle-outline" size={22} color={p.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            placeholder={zone === "SEASONING" ? t("양념 이름 (예: 굴소스)") : t("재료 이름 (여러 개는 쉼표로)")}
            placeholderTextColor={p.muted}
            returnKeyType="done"
            submitBehavior="submit"
            multiline
            accessibilityLabel={t("{zone}에 재료 더하기. 여러 개는 쉼표나 줄바꿈으로 나눠요", { zone: t(ZONES.find((z) => z.key === zone)?.label ?? "") })}
            style={[styles.inputText, { color: p.text }]}
          />
          <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel={t("더하기")} style={[styles.addBtn, { backgroundColor: p.accent }]}>
            <Ionicons name="add" size={22} color={p.onAccent} />
          </Pressable>
        </View>
        {suggest.length ? (
          <View style={styles.wrap}>
            {suggest.map((s) => (
              <Chip
                key={s.slug}
                label={s.name}
                onPress={() => {
                  addOne(s.name, s.slug);
                  setText("");
                  setSuggest([]);
                }}
              />
            ))}
          </View>
        ) : null}
        {/* 직접 적기 말고, 레시피에 쓰인 재료 목록에서 여러 개 고르기 */}
        <SecondaryButton label={t("레시피 재료에서 고르기")} icon="book-outline" onPress={() => setPicker(true)} />
        <IngredientPickerSheet
          visible={picker}
          onClose={() => setPicker(false)}
          zoneName={t(ZONES.find((z) => z.key === zone)?.label ?? "")}
          seasoning={zone === "SEASONING"}
          have={(n) => entries.some((e) => e.name.trim().toLowerCase() === n.trim().toLowerCase())}
          onAdd={(ps) => ps.forEach((i) => addOne(i.name, i.slug))}
        />
        {recogBusy ? <Skeleton height={56} radius={r5.small} /> : null}
        {recog ? <RecogCard recog={recog} onPick={pickCandidate} onClose={() => setRecog(null)} /> : null}
      </View>

      {/* 양념 */}
      {zone === "SEASONING" ? (
        <GlassCard small>
          <SwitchRow
            label={t("기본 양념은 있다고 보기")}
            sub={t("소금·후추·물·설탕·식용유·간장")}
            value={opts.assumeBasics}
            onChange={(v) => setOpts({ ...opts, assumeBasics: v })}
          />
          <View style={styles.wrap}>
            {COMMON_SEASONINGS.map((n) => {
              const on = entries.some((e) => e.name === n);
              return (
                <Chip
                  key={n}
                  label={t(n)}
                  check
                  selected={on}
                  onPress={() => {
                    haptic.tap();
                    toggleEntry(n, "SEASONING");
                  }}
                />
              );
            })}
          </View>
        </GlassCard>
      ) : null}

      {/* 비었을 때 */}
      {ready && entries.length === 0 && !user ? (
        <GlassCard>
          <Text variant="bodyBold">{t("가진 재료를 눌러 보세요")}</Text>
          <Text variant="body" color={p.muted}>
            {t("두세 가지만 넣어도 만들 수 있는 요리를 찾아 드려요.")}
          </Text>
          <View style={styles.wrap}>
            {QUICK.map((n) => (
              <Chip key={n} label={t(n)} onPress={() => addOne(n, undefined, guessZone(n, n === "밥" || n === "감자" || n === "양파" ? "ROOM" : "FRIDGE"))} />
            ))}
          </View>
        </GlassCard>
      ) : null}

      {entries.length ? (
        <View style={{ gap: 8 }}>
          <Text variant="bodyBold">{t("음식 종류 (골라도 되고 안 골라도 돼요)")}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} accessibilityLabel={t("음식 종류")}>
            <Chip label={t("전체")} selected={!opts.course} onPress={() => setOpts({ ...opts, course: undefined })} />
            {MAIN_COURSES.map((c) => (
              <Chip key={c} label={courseLabel[c]} selected={opts.course === c} onPress={() => setOpts({ ...opts, course: opts.course === c ? undefined : c })} />
            ))}
          </ScrollView>
          <Text variant="bodyBold">{t("조리법")}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} accessibilityLabel={t("조리법")}>
            <Chip label={t("전체")} selected={!opts.cookingMethod} onPress={() => setOpts({ ...opts, cookingMethod: undefined })} />
            {COOKING_METHODS.map((m) => (
              <Chip
                key={m}
                label={cookingMethodLabel[m]}
                selected={opts.cookingMethod === m}
                onPress={() => setOpts({ ...opts, cookingMethod: opts.cookingMethod === m ? undefined : m })}
              />
            ))}
          </ScrollView>
          {opts.cookingMethod ? (
            <Text variant="caption" color={p.muted}>
              {t("조리법은 공개 레시피에만 적혀 있어서, 고르면 크리에이터 레시피는 대부분 빠져요.")}
            </Text>
          ) : null}
        </View>
      ) : null}
      {entries.length || user ? (
        <SecondaryButton label={loading ? t("살펴보는 중…") : t("다시 분석하기")} icon="refresh" onPress={() => void analyze()} disabled={!online || loading} />
      ) : null}
      {!online && (entries.length || user) ? (
        <Text variant="caption" color={p.muted}>
          {t("인터넷에 연결되면 분석할 수 있어요. 재료는 그대로 저장돼요.")}
        </Text>
      ) : null}

      {/* 결과 */}
      {entries.length === 0 && !user ? null : error != null && !loading ? (
        limit ? (
          <GlassCard>
            <Text variant="bodyBold">{t("잠깐 쉬었다가 다시 해 주세요")}</Text>
            <Text variant="body" color={p.muted}>
              {t("분석은 1분에 30번까지 할 수 있어요. 조금 뒤에 다시 눌러 주세요.")}
            </Text>
            <SecondaryButton label={t("다시 해 보기")} icon="refresh" onPress={() => void analyze()} />
          </GlassCard>
        ) : (
          <ErrorState error={error} onRetry={() => void analyze()} />
        )
      ) : loading && !result ? (
        <View style={{ gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={120} radius={r5.small} />
          ))}
        </View>
      ) : result ? (
        <View style={{ opacity: loading ? 0.6 : 1 }}>
          {result.unrecognized.length ? (
            <Text variant="caption" color={p.muted} style={{ marginBottom: 8 }}>
              {t("{names}: 사전에 없어요(이름으로 맞춰 볼게요)", { names: result.unrecognized.join(", ") })}
            </Text>
          ) : null}
          <CookNowResults data={result} adult={adult} maxMissing={opts.maxMissing} />
        </View>
      ) : null}

      <ItemSheet
        entry={editing}
        onClose={() => setEditing(null)}
        onSave={(patch) => editing && updateEntry(editing.name, patch)}
        onRemove={() => editing && removeEntry(editing.name)}
      />
      <OptionsSheet visible={optsOpen} onClose={() => setOptsOpen(false)} value={opts} onChange={setOpts} loggedIn={!!user} />
    </Screen>
  );
}

function ItemChip({ e, onPress, onRemove }: { e: PantryEntry; onPress: () => void; onRemove: () => void }) {
  const p = usePalette();
  const left = daysLeft(e.bestBefore);
  const due = dueLabel(left);
  const soon = left !== undefined && left <= 3;
  const detail = [e.qty != null ? `${e.qty}${e.unit ?? ""}` : "", due ?? ""].filter(Boolean).join(", ");
  return (
    <View style={[styles.item, glass(p), soon && { borderColor: p.accent, backgroundColor: p.accentSoft }]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${e.name}${detail ? `, ${detail}` : ""}. ${t("눌러서 양·기한 고치기")}`} style={styles.itemMain}>
        <Text variant="bodyBold">{e.name}</Text>
        {detail ? (
          <Text variant="caption" color={soon ? p.gold : p.muted}>
            {detail}
          </Text>
        ) : null}
      </Pressable>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={t("{name} 빼기", { name: e.name })} style={styles.itemX}>
        <Ionicons name="close" size={18} color={p.muted} />
      </Pressable>
    </View>
  );
}

function RecogCard({ recog, onPick, onClose }: { recog: Recog; onPick: (r: PantryRecognize, c?: { slug: string; name: string }) => void; onClose: () => void }) {
  const p = usePalette();
  return (
    <GlassCard small>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text variant="bodyBold" style={{ flex: 1 }}>
          {t("이렇게 알아봤어요")}
        </Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("닫기")} style={styles.itemX}>
          <Ionicons name="close" size={18} color={p.muted} />
        </Pressable>
      </View>
      {recog.found.length ? (
        <Text variant="body">
          <Ionicons name="checkmark-circle" size={16} color={p.success} /> {recog.found.join(", ")}
        </Text>
      ) : null}
      {recog.ambiguous.map((r) => (
        <View key={r.input} style={{ gap: 6 }}>
          <Text variant="caption" color={p.muted}>
            {t("‘{input}’은 어떤 재료인가요?", { input: r.input })}
          </Text>
          <View style={styles.wrap}>
            {r.candidates.map((c) => (
              <Chip key={c.slug} label={c.name} onPress={() => onPick(r, c)} />
            ))}
            <Chip label={t("적은 그대로")} onPress={() => onPick(r)} />
          </View>
        </View>
      ))}
      {recog.unknown.length ? (
        <Text variant="caption" color={p.muted}>
          {t("{names}: 사전에 없어요(이름으로 맞춰 볼게요)", { names: recog.unknown.join(", ") })}
        </Text>
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: "row", borderRadius: 16, padding: 4 },
  segOn: { backgroundColor: "#ffffff", boxShadow: "0 1px 4px rgba(27,26,24,0.1)" },
  seg: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  input: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 17, paddingLeft: 16, paddingRight: 5, minHeight: 54 },
  inputText: { flex: 1, fontFamily: fonts.regular, fontSize: 16, minHeight: 48, maxHeight: 120, paddingVertical: 12 },
  addBtn: { width: 44, height: 44, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chipRow: { flexDirection: "row", gap: 8, paddingRight: 8 },
  item: { flexDirection: "row", alignItems: "center", borderRadius: r5.pill, paddingLeft: 16, minHeight: size.touchMin },
  itemMain: { minHeight: size.touchMin, justifyContent: "center", paddingVertical: 4 },
  itemX: { width: size.touchMin, height: size.touchMin, alignItems: "center", justifyContent: "center" },
});
