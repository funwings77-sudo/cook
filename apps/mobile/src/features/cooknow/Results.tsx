import { memo, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  BASIC_SEASONINGS,
  COOKABLE_MATCH,
  COOKABLE_WEIGHTS,
  intlLocale,
  cookableReason,
  countryName,
  localized,
  t,
  tk,
  won,
  type CookableRecipe,
  type CookableResult,
  type IngredientMatch,
  type IngredientRole,
} from "@sotdam/shared";
import { flagEmoji } from "@/features/CountryRegionSheet";
import { haptic } from "@/lib/haptics";
import { cookingMethodLabel, courseLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { addShoppingItem } from "@/lib/shopping";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Cover } from "@/ui/Cover";
import { Text } from "@/ui/Text";
import { color, fonts, glass, r5, size, space, usePalette } from "@/ui/theme";
import { GlassCard } from "@/ui/V5";

const roleLabel: Record<IngredientRole, string> = localized({ MAIN: "주재료", SUB: "부재료", SEASONING: "양념", GARNISH: "고명", OPTIONAL: "선택" });

export type CookSort = "best" | "missing" | "uses" | "expiring" | "time" | "country";
export const COOK_SORTS: { key: CookSort; label: string }[] = [
  { key: "best", label: tk("만들 수 있는 순") },
  { key: "missing", label: tk("빠진 재료 적은 순") },
  { key: "uses", label: tk("가진 재료 많이 쓰는 순") },
  { key: "expiring", label: tk("곧 기한 재료 먼저") },
  { key: "time", label: tk("시간 짧은 순") },
  { key: "country", label: tk("나라별") }, // 같은 재료 다른 나라
];
const TIER_RANK = { READY: 0, ALMOST: 1, SHOPPING: 2 } as const;
const byScore = (a: CookableRecipe, b: CookableRecipe) => b.score - a.score;
const byBest = (a: CookableRecipe, b: CookableRecipe) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || byScore(a, b) || a.counts.missing - b.counts.missing;
const COMPARE: Record<CookSort, (a: CookableRecipe, b: CookableRecipe) => number> = {
  best: byBest,
  missing: (a, b) => a.counts.missing - b.counts.missing || byScore(a, b),
  uses: (a, b) => b.counts.have + b.counts.substitute - (a.counts.have + a.counts.substitute) || byScore(a, b),
  expiring: (a, b) => b.usesExpiring.length - a.usesExpiring.length || byScore(a, b),
  time: (a, b) => a.recipe.minutes - b.recipe.minutes || byBest(a, b),
  country: byBest,
};
/** 하나의 목록으로 합쳐 정렬(서버 응답 그대로, 계약 변경 없음). 같은 레시피가 두 묶음에 있으면 앞 것만. */
export function sortCookable(data: CookableResult, sort: CookSort, adult: boolean): CookableRecipe[] {
  const seen = new Set<number>();
  return [...data.ready, ...data.almost, ...data.shopping]
    .filter((c) => (adult || !c.recipe.adultOnly) && (seen.has(c.recipe.id) ? false : (seen.add(c.recipe.id), true)))
    .sort(COMPARE[sort]);
}

const PAGE = 20;

/** 냉장고털기 결과: 정렬 고르기 → 한 목록(기본 정렬에서만 묶음 머리) → 이것만 사면 → 어떻게 골랐나요. */
export function CookNowResults({ data, adult, maxMissing }: { data: CookableResult; adult: boolean; maxMissing: number }) {
  const p = usePalette();
  const [sort, setSort] = useState<CookSort>("best");
  const [showShopping, setShowShopping] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const all = useMemo(() => sortCookable(data, sort, adult), [data, sort, adult]);
  const none = all.length === 0;
  const ready = all.filter((c) => c.tier === "READY");
  const almost = all.filter((c) => c.tier === "ALMOST");
  const shopping = all.filter((c) => c.tier === "SHOPPING");

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 2 }} accessibilityLiveRegion="polite">
        <Text variant="bodyBold">
          {t("레시피 {total}개 중 {n}개를 만들 수 있어요", { total: data.analyzedRecipes.toLocaleString(intlLocale()), n: ready.length + almost.length })}
        </Text>
        {data.basicsAssumed.length ? (
          <Text variant="caption" color={p.muted}>
            {t("{names}은 있다고 봤어요", { names: data.basicsAssumed.join("·") })}
          </Text>
        ) : null}
      </View>

      {none ? (
        <ZeroTips />
      ) : (
        <>
          {/* 정렬 고르기 */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.sortRow} accessibilityLabel={t("정렬")}>
            {COOK_SORTS.map((x) => (
              <Chip
                key={x.key}
                label={t(x.label)}
                selected={sort === x.key}
                onPress={() => {
                  haptic.tap();
                  setSort(x.key);
                  setShown(PAGE);
                }}
              />
            ))}
          </ScrollView>

          {sort === "best" ? (
            <>
              <Group title={t("지금 바로")} sub={t("빠진 재료 없이 만들 수 있어요")} items={ready} empty={t("아직 바로 만들 수 있는 요리는 없어요.")} />
              <Group title={t("{range}개만 있으면", { range: maxMissing <= 2 ? "1~2" : `1~${maxMissing}` })} sub={t("주재료는 있고 조금만 사면 돼요")} items={almost} empty={t("조금만 사면 되는 요리는 없어요.")} />
              {shopping.length ? (
                <View style={{ gap: 10 }}>
                  <Pressable
                    onPress={() => setShowShopping((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showShopping }}
                    accessibilityLabel={t("장보면, {n}개", { n: shopping.length })}
                    style={styles.groupHead}
                  >
                    <Text variant="h2" style={{ flex: 1 }}>
                      {t("장보면")} <Text variant="h2" color={p.muted}>{shopping.length}</Text>
                    </Text>
                    <Ionicons name={showShopping ? "chevron-up" : "chevron-down"} size={22} color={p.text} />
                  </Pressable>
                  {showShopping ? shopping.slice(0, shown).map((c) => <CookRow key={c.recipe.id} c={c} />) : null}
                  {showShopping && shopping.length > shown ? <SecondaryButton label={t("{n}개 더 보기", { n: shopping.length - shown })} onPress={() => setShown((n) => n + PAGE)} /> : null}
                </View>
              ) : null}
            </>
          ) : sort === "country" ? (
            <ByCountry list={all} />
          ) : (
            <View style={{ gap: 10 }}>
              {all.slice(0, shown).map((c) => (
                <CookRow key={c.recipe.id} c={c} />
              ))}
              {all.length > shown ? <SecondaryButton label={t("{n}개 더 보기", { n: all.length - shown })} onPress={() => setShown((n) => n + PAGE)} /> : null}
            </View>
          )}
        </>
      )}

      {data.bestBuys.length ? <BestBuys items={data.bestBuys} /> : null}

      <HowWePicked />
    </View>
  );
}

/** 같은 재료 다른 나라: 나라마다 묶어 비교한다. 잘 맞는 요리가 있는 나라부터, 나라마다 3개씩 */
function ByCountry({ list }: { list: CookableRecipe[] }) {
  const p = usePalette();
  const [all, setAll] = useState<string[]>([]);
  const groups = useMemo(() => {
    const m = new Map<string, CookableRecipe[]>();
    for (const c of list) m.set(c.recipe.country, [...(m.get(c.recipe.country) ?? []), c]);
    return [...m];
  }, [list]);
  return (
    <>
      <Text variant="body" color={p.muted}>{t("같은 재료로 {n}개 나라 요리를 만들 수 있어요.", { n: groups.length })}</Text>
      {groups.map(([code, xs]) => (
        <View key={code} style={{ gap: 10 }}>
          <Text variant="h2" accessibilityRole="header">
            {flagEmoji(code)} {countryName[code] ?? t("기타")} <Text variant="h2" color={p.muted}>{xs.length}</Text>
          </Text>
          {(all.includes(code) ? xs : xs.slice(0, 3)).map((c) => <CookRow key={c.recipe.id} c={c} />)}
          {xs.length > 3 && !all.includes(code) ? <SecondaryButton label={t("{n}개 더 보기", { n: xs.length - 3 })} onPress={() => setAll((v) => [...v, code])} /> : null}
        </View>
      ))}
    </>
  );
}

function Group({ title, sub, items, empty }: { title: string; sub: string; items: CookableRecipe[]; empty: string }) {
  const p = usePalette();
  return (
    <View style={{ gap: 10 }}>
      <View>
        <Text variant="h2" accessibilityRole="header">
          {title} <Text variant="h2" color={p.muted}>{items.length}</Text>
        </Text>
        <Text variant="caption" color={p.muted}>
          {sub}
        </Text>
      </View>
      {items.length ? (
        items.map((c) => <CookRow key={c.recipe.id} c={c} />)
      ) : (
        <Text variant="body" color={p.muted}>
          {empty}
        </Text>
      )}
    </View>
  );
}

const CookRow = memo(function CookRow({ c }: { c: CookableRecipe }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const r = c.recipe;
  const missing = c.ingredients.filter((i) => i.status === "MISSING");
  // 있는 것 = 가진 것 + 대체 + 기본 양념
  const have = c.counts.have + c.counts.substitute + c.counts.staple;
  const total = c.counts.total;
  const tierText = c.tier === "READY" ? t("바로 가능") : c.tier === "ALMOST" ? t("조금만 사면") : "";

  const addMissing = () => {
    missing.forEach((i) => addShoppingItem(i.name, i.amountText));
    haptic.success();
    setAdded(true);
  };

  return (
    <View style={[styles.row, glass(p)]}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${tierText ? `${tierText}, ` : ""}${r.title}, ${minutesLabel(r.minutes)}, ${t("재료 {total}개 중 {have}개 있어요", { total, have })}${missing.length ? t(", 없는 재료 {names}", { names: missing.map((i) => i.name).join(", ") }) : ""}. ${c.reason}`}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Cover uri={r.coverUrl} category={r.category} dish={r} emojiSize={22} style={styles.cover} rounded={12} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.meta}>
            {c.tier === "READY" ? (
              <View style={[styles.tier, { backgroundColor: "#e6f3ea", borderColor: p.success }]}>
                <Text variant="caption" color={p.success} style={{ fontFamily: fonts.bold }}>
                  {t("바로 가능")}
                </Text>
              </View>
            ) : c.tier === "ALMOST" ? (
              <View style={[styles.tier, { backgroundColor: p.accentSoft, borderColor: p.gold }]}>
                <Text variant="caption" color={p.gold} style={{ fontFamily: fonts.bold }}>
                  {t("조금만 사면")}
                </Text>
              </View>
            ) : null}
            <Text variant="caption" color={p.muted}>
              ⏱ {minutesLabel(r.minutes)}
              {r.course ? ` · ${courseLabel[r.course]}` : ""}
              {r.cookingMethod && r.cookingMethod !== "OTHER" ? ` · ${cookingMethodLabel[r.cookingMethod]}` : ""}
            </Text>
          </View>
          <Text variant="bodyBold" numberOfLines={2}>
            {r.title}
          </Text>
          <View style={styles.matchRow}>
            <View style={[styles.bar, { backgroundColor: p.surface2, flex: 1 }]} importantForAccessibility="no">
              <View style={[styles.barFill, { width: `${Math.round((have / Math.max(1, total)) * 100)}%`, backgroundColor: c.tier === "READY" ? p.success : p.accent }]} />
            </View>
            <Text variant="caption" style={{ fontFamily: fonts.bold }}>
              {t("재료 {have}/{total}개 있어요", { have, total })}
            </Text>
          </View>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={p.muted} />
      </Pressable>

      {missing.length ? (
        <Text variant="caption" color={p.muted} numberOfLines={2}>
          <Text variant="caption" color={p.tomato} style={{ fontFamily: fonts.bold }}>
            {t("없는 재료")}{" "}
          </Text>
          {missing.map((i) => i.name).join(", ")}
        </Text>
      ) : null}
      <Text variant="caption" color={p.text}>
        {cookableReason(c)}
      </Text>
      <View style={styles.badges}>
        {c.usesExpiring.length ? <Badge label={t("곧 기한 · {names}", { names: c.usesExpiring.join(", ") })} tone="warn" /> : null}
        {c.counts.substitute ? <Badge label={t("대체 {n}", { n: c.counts.substitute })} /> : null}
        {c.missingCostKrw ? <Badge label={t("{price} 추정", { price: won(c.missingCostKrw) })} /> : null}
      </View>

      {open ? (
        <View style={{ gap: 12 }}>
          <View style={{ gap: 2 }}>
            {c.ingredients.map((i, idx) => (
              <IngredientLine key={`${i.name}-${idx}`} i={i} />
            ))}
          </View>
          <View style={{ gap: 8 }}>
            {c.tier === "READY" ? (
              <PrimaryButton label={t("요리 시작")} onPress={() => router.push({ pathname: "/cook/[id]", params: { id: String(r.id) } })} />
            ) : null}
            <SecondaryButton label={t("레시피 보기")} icon="book-outline" onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } })} />
            {missing.length ? (
              <SecondaryButton
                label={added ? t("장보기에 넣었어요") : t("빠진 재료 {n}개 장보기에 넣기", { n: missing.length })}
                icon={added ? "checkmark" : "cart-outline"}
                onPress={addMissing}
                disabled={added}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
});

function IngredientLine({ i }: { i: IngredientMatch }) {
  const p = usePalette();
  const icon =
    i.status === "HAVE"
      ? { name: "checkmark-circle" as const, color: p.success, label: t("있어요") }
      : i.status === "SUBSTITUTE"
        ? { name: "swap-horizontal" as const, color: p.gold, label: t("대신 쓸 수 있어요") }
        : i.status === "STAPLE"
          ? { name: "ellipse-outline" as const, color: p.muted, label: t("기본 양념") }
          : { name: "close-circle" as const, color: color.tomato, label: t("없어요") };
  const subs: string[] = [];
  if (i.status === "HAVE" && i.matchedWith && i.matchedWith !== i.name) subs.push(t("가진 {name}로 맞췄어요", { name: i.matchedWith }));
  if (i.status === "SUBSTITUTE" && i.substitute) {
    subs.push(t("대신 {name} · {ratio}", { name: i.substitute.name, ratio: i.substitute.ratio }));
    if (i.substitute.note) subs.push(i.substitute.note);
  }
  if (i.status === "STAPLE") subs.push(t("기본 양념"));
  if (i.status === "MISSING" && i.priceKrw) subs.push(t("{price} 추정", { price: won(i.priceKrw) }));
  if (i.enough === false) subs.push(t("양이 부족해요"));
  if (i.expiringSoon) subs.push(t("곧 기한"));
  return (
    <View style={styles.ing} accessible accessibilityLabel={`${i.name} ${i.amountText ?? ""}, ${roleLabel[i.role]}, ${icon.label}. ${subs.join(". ")}`}>
      <Ionicons name={icon.name} size={20} color={icon.color} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text variant="body" style={i.status === "MISSING" ? { fontFamily: fonts.bold } : undefined}>
          {i.name}
          {i.amountText ? <Text variant="caption" color={p.muted}>{`  ${i.amountText}`}</Text> : null}
        </Text>
        {subs.length ? (
          <Text variant="caption" color={i.enough === false ? color.tomato : p.muted}>
            {subs.join(" · ")}
          </Text>
        ) : null}
      </View>
      <View style={[styles.role, glass(p, true)]}>
        <Text variant="caption" color={i.role === "MAIN" ? p.text : p.muted}>
          {roleLabel[i.role]}
        </Text>
      </View>
    </View>
  );
}

function Badge({ label, tone }: { label: string; tone?: "warn" | "miss" }) {
  const p = usePalette();
  const bg = tone === "warn" ? p.accentSoft : tone === "miss" ? p.surface2 : p.glassStrong;
  return (
    <View style={[styles.badge, { backgroundColor: bg }, tone === "warn" && { borderWidth: 1, borderColor: p.gold }]}>
      <Text variant="caption" color={tone === "warn" ? p.gold : p.text} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function BestBuys({ items }: { items: CookableResult["bestBuys"] }) {
  const p = usePalette();
  const [added, setAdded] = useState<Record<string, boolean>>({});
  return (
    <GlassCard>
      <Text variant="h2" accessibilityRole="header">
        {t("이것만 사면")}
      </Text>
      <Text variant="caption" color={p.muted}>
        {t("하나만 사도 바로 만들 수 있는 요리가 늘어나요.")}
      </Text>
      {items.map((b) => (
        <View key={b.name} style={styles.buy}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyBold">{b.name}</Text>
            <Text variant="caption" color={p.muted}>
              {t("요리 {n}개 더", { n: b.unlocks })}{b.priceKrw ? " · " + t("한 번 쓸 만큼 약 {price}(추정)", { price: won(b.priceKrw) }) : ""}
            </Text>
          </View>
          <SecondaryButton
            label={added[b.name] ? t("넣었어요") : t("장보기 추가")}
            icon={added[b.name] ? "checkmark" : "add"}
            disabled={!!added[b.name]}
            onPress={() => {
              addShoppingItem(b.name);
              haptic.success();
              setAdded((s) => ({ ...s, [b.name]: true }));
            }}
          />
        </View>
      ))}
    </GlassCard>
  );
}

function ZeroTips() {
  const p = usePalette();
  return (
    <GlassCard>
      <Text variant="bodyBold">{t("아직 맞는 요리를 못 찾았어요")}</Text>
      {[t("재료를 몇 가지 더 넣어 보세요(달걀·양파·대파가 잘 맞아요)."), t("'자세히'에서 대체 재료 허용을 켜 보세요."), t("빠져도 되는 재료 수를 늘려 보세요."), t("기본 양념은 있다고 보기를 켜 보세요."), t("시간·식단 조건을 풀어 보세요.")].map((tip) => (
        <Text key={tip} variant="body" color={p.muted}>
          · {tip}
        </Text>
      ))}
    </GlassCard>
  );
}

function HowWePicked() {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.how, glass(p)]}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.groupHead}>
        <Ionicons name="help-circle-outline" size={20} color={p.text} />
        <Text variant="bodyBold" style={{ flex: 1 }}>
          {t("어떻게 골랐나요?")}
        </Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={p.muted} />
      </Pressable>
      {open ? (
        <View style={{ gap: 6, paddingBottom: 12 }}>
          <Text variant="body">{t("레시피 재료를 한 줄씩 내 재료와 맞춰 봐요. 같은 재료 → 다른 이름 → 같은 종류 → 대체 재료 → 기본 양념 순서예요.")}</Text>
          <Text variant="body" color={p.muted}>
            {t("재료 무게: 주재료 {main} · 부재료 {sub} · 양념 {seasoning} · 고명 {garnish} · 선택 재료는 점수에서 빼요.", { main: COOKABLE_WEIGHTS.MAIN, sub: COOKABLE_WEIGHTS.SUB, seasoning: COOKABLE_WEIGHTS.SEASONING, garnish: COOKABLE_WEIGHTS.GARNISH })}
          </Text>
          <Text variant="body" color={p.muted}>
            {t("맞춤 정도: 있음 {have} · 기본 양념 {staple} · 대체 {substitute} · 없음 {missing}. 양이 부족하면 절반만 쳐요.", { have: COOKABLE_MATCH.HAVE, staple: COOKABLE_MATCH.STAPLE, substitute: COOKABLE_MATCH.SUBSTITUTE, missing: COOKABLE_MATCH.MISSING })}
          </Text>
          <Text variant="body" color={p.muted}>
            {t("맞춤 % = 무게×맞춤 정도의 합 ÷ 무게의 합. 곧 기한인 재료를 쓰면 5점 더해요(최대 100).")}
          </Text>
          <Text variant="body" color={p.muted}>
            {t("주재료가 하나라도 없으면 ‘지금 바로’에 넣지 않아요. 기본 양념은 {names}이에요.", { names: BASIC_SEASONINGS.map((s) => t(s)).join("·") })}
          </Text>
          <Text variant="caption" color={p.muted}>
            {t("값은 시장 평균으로 계산한 추정이에요.")}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: size.touchMin },
  bleed: { marginHorizontal: -space.screenX },
  sortRow: { paddingHorizontal: space.screenX, gap: 8 },
  tier: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
  matchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  row: { borderRadius: r5.small, padding: 12, gap: 8 },
  rowMain: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touchMin },
  cover: { width: 76, height: 76 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  bar: { height: 6, borderRadius: 3, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badge: { borderRadius: r5.pill, paddingHorizontal: 10, paddingVertical: 3, maxWidth: "100%" },
  ing: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 44, paddingVertical: 6 },
  role: { borderRadius: r5.pill, paddingHorizontal: 8, paddingVertical: 2 },
  buy: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56 },
  how: { borderRadius: r5.small, paddingHorizontal: 14 },
});
