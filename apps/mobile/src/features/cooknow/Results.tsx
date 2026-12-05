import { memo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  BASIC_SEASONINGS,
  COOKABLE_MATCH,
  COOKABLE_WEIGHTS,
  won,
  type CookableRecipe,
  type CookableResult,
  type IngredientMatch,
  type IngredientRole,
} from "@sotdam/shared";
import { haptic } from "@/lib/haptics";
import { minutesLabel } from "@/lib/recipes";
import { addShoppingItem } from "@/lib/shopping";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Text } from "@/ui/Text";
import { color, fonts, glass, r5, size, usePalette } from "@/ui/theme";
import { GlassCard, TimePill } from "@/ui/V5";

const roleLabel: Record<IngredientRole, string> = { MAIN: "주재료", SUB: "부재료", SEASONING: "양념", GARNISH: "고명", OPTIONAL: "선택" };

/** 묶음 세 개 + 이것만 사면 + 어떻게 골랐나요 */
export function CookNowResults({ data, adult, maxMissing }: { data: CookableResult; adult: boolean; maxMissing: number }) {
  const p = usePalette();
  const vis = (l: CookableRecipe[]) => l.filter((c) => adult || !c.recipe.adultOnly);
  const ready = vis(data.ready);
  const almost = vis(data.almost);
  const shopping = vis(data.shopping);
  const [showShopping, setShowShopping] = useState(false);
  const none = ready.length + almost.length + shopping.length === 0;

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 2 }} accessibilityLiveRegion="polite">
        <Text variant="bodyBold">레시피 {data.analyzedRecipes.toLocaleString("ko-KR")}개를 살펴봤어요</Text>
        {data.basicsAssumed.length ? (
          <Text variant="caption" color={p.muted}>
            {data.basicsAssumed.join("·")}은 있다고 봤어요
          </Text>
        ) : null}
      </View>

      {none ? <ZeroTips /> : null}

      {data.bestBuys.length ? <BestBuys items={data.bestBuys} /> : null}

      {!none ? (
        <>
          <Group title="지금 바로" sub="빠진 재료 없이 만들 수 있어요" items={ready} empty="아직 바로 만들 수 있는 요리는 없어요." />
          <Group title={`${maxMissing <= 2 ? "1~2" : `1~${maxMissing}`}개만 있으면`} sub="주재료는 있고 조금만 사면 돼요" items={almost} empty="조금만 사면 되는 요리는 없어요." />
          <View style={{ gap: 10 }}>
            <Pressable
              onPress={() => setShowShopping((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showShopping }}
              accessibilityLabel={`장보면, ${shopping.length}개`}
              style={styles.groupHead}
            >
              <Text variant="h2" style={{ flex: 1 }}>
                장보면 <Text variant="h2" color={p.muted}>{shopping.length}</Text>
              </Text>
              <Ionicons name={showShopping ? "chevron-up" : "chevron-down"} size={22} color={p.text} />
            </Pressable>
            {showShopping ? shopping.map((c) => <CookRow key={c.recipe.id} c={c} />) : null}
          </View>
        </>
      ) : null}

      <HowWePicked />
    </View>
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
  const score = Math.max(0, Math.min(100, Math.round(c.score)));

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
        accessibilityLabel={`${r.title}, ${minutesLabel(r.minutes)}, 맞춤 ${score}퍼센트. ${c.reason}`}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Cover uri={r.coverUrl} category={r.category} style={styles.cover} rounded={r5.small - 6} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="bodyBold" numberOfLines={2}>
            {r.title}
          </Text>
          <View style={styles.meta}>
            <TimePill small label={minutesLabel(r.minutes)} />
            <Text variant="caption" color={p.muted}>
              맞춤 {score}%
            </Text>
          </View>
          <View style={[styles.bar, { backgroundColor: p.divider }]} importantForAccessibility="no">
            <View style={[styles.barFill, { width: `${score}%`, backgroundColor: p.sage }]} />
          </View>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={p.muted} />
      </Pressable>

      <Text variant="caption" color={p.text}>
        {c.reason}
      </Text>
      <View style={styles.badges}>
        {c.usesExpiring.length ? <Badge label={`곧 기한 · ${c.usesExpiring.join(", ")}`} tone="warn" /> : null}
        {c.counts.substitute ? <Badge label={`대체 ${c.counts.substitute}`} /> : null}
        {c.counts.missing ? <Badge label={`부족 ${c.counts.missing}`} tone="miss" /> : null}
        {c.missingCostKrw ? <Badge label={`${won(c.missingCostKrw)} 추정`} /> : null}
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
              <PrimaryButton label="요리 시작" onPress={() => router.push({ pathname: "/cook/[id]", params: { id: String(r.id) } })} />
            ) : null}
            <SecondaryButton label="레시피 보기" icon="book-outline" onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(r.id) } })} />
            {missing.length ? (
              <SecondaryButton
                label={added ? "장보기에 넣었어요" : `빠진 재료 ${missing.length}개 장보기에 넣기`}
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
      ? { name: "checkmark-circle" as const, color: p.sage, label: "있어요" }
      : i.status === "SUBSTITUTE"
        ? { name: "swap-horizontal" as const, color: color.saffron, label: "대신 쓸 수 있어요" }
        : i.status === "STAPLE"
          ? { name: "ellipse-outline" as const, color: p.muted, label: "기본 양념" }
          : { name: "close-circle" as const, color: color.tomato, label: "없어요" };
  const subs: string[] = [];
  if (i.status === "HAVE" && i.matchedWith && i.matchedWith !== i.name) subs.push(`가진 ${i.matchedWith}로 맞췄어요`);
  if (i.status === "SUBSTITUTE" && i.substitute) {
    subs.push(`대신 ${i.substitute.name} · ${i.substitute.ratio}`);
    if (i.substitute.note) subs.push(i.substitute.note);
  }
  if (i.status === "STAPLE") subs.push("기본 양념");
  if (i.status === "MISSING" && i.priceKrw) subs.push(`${won(i.priceKrw)} 추정`);
  if (i.enough === false) subs.push("양이 부족해요");
  if (i.expiringSoon) subs.push("곧 기한");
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
  const bg = tone === "warn" ? color.saffron : tone === "miss" ? (p.dark ? "rgba(255,255,255,0.12)" : "rgba(17,20,19,0.08)") : p.glassStrong;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text variant="caption" color={tone === "warn" ? "#1a1a1a" : p.text} numberOfLines={1}>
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
        이것만 사면
      </Text>
      <Text variant="caption" color={p.muted}>
        하나만 사도 바로 만들 수 있는 요리가 늘어나요.
      </Text>
      {items.map((b) => (
        <View key={b.name} style={styles.buy}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyBold">{b.name}</Text>
            <Text variant="caption" color={p.muted}>
              요리 {b.unlocks}개 더{b.priceKrw ? ` · ${won(b.priceKrw)} 추정` : ""}
            </Text>
          </View>
          <SecondaryButton
            label={added[b.name] ? "넣었어요" : "장보기 추가"}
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
      <Text variant="bodyBold">아직 맞는 요리를 못 찾았어요</Text>
      {["재료를 몇 가지 더 넣어 보세요(달걀·양파·대파가 잘 맞아요).", "'자세히'에서 대체 재료 허용을 켜 보세요.", "빠져도 되는 재료 수를 늘려 보세요.", "기본 양념은 있다고 보기를 켜 보세요.", "시간·식단 조건을 풀어 보세요."].map((t) => (
        <Text key={t} variant="body" color={p.muted}>
          · {t}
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
          어떻게 골랐나요?
        </Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={p.muted} />
      </Pressable>
      {open ? (
        <View style={{ gap: 6, paddingBottom: 12 }}>
          <Text variant="body">레시피 재료를 한 줄씩 내 재료와 맞춰 봐요. 같은 재료 → 다른 이름 → 같은 종류 → 대체 재료 → 기본 양념 순서예요.</Text>
          <Text variant="body" color={p.muted}>
            재료 무게: 주재료 {COOKABLE_WEIGHTS.MAIN} · 부재료 {COOKABLE_WEIGHTS.SUB} · 양념 {COOKABLE_WEIGHTS.SEASONING} · 고명 {COOKABLE_WEIGHTS.GARNISH} · 선택 재료는 점수에서 빼요.
          </Text>
          <Text variant="body" color={p.muted}>
            맞춤 정도: 있음 {COOKABLE_MATCH.HAVE} · 기본 양념 {COOKABLE_MATCH.STAPLE} · 대체 {COOKABLE_MATCH.SUBSTITUTE} · 없음 {COOKABLE_MATCH.MISSING}. 양이 부족하면 절반만 쳐요.
          </Text>
          <Text variant="body" color={p.muted}>
            맞춤 % = 무게×맞춤 정도의 합 ÷ 무게의 합. 곧 기한인 재료를 쓰면 5점 더해요(최대 100).
          </Text>
          <Text variant="body" color={p.muted}>
            주재료가 하나라도 없으면 ‘지금 바로’에 넣지 않아요. 기본 양념은 {BASIC_SEASONINGS.join("·")}이에요.
          </Text>
          <Text variant="caption" color={p.muted}>
            값은 시장 평균으로 계산한 추정이에요.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: size.touchMin },
  row: { borderRadius: r5.small, padding: 12, gap: 8 },
  rowMain: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touchMin },
  cover: { width: 72, height: 72 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badge: { borderRadius: r5.pill, paddingHorizontal: 10, paddingVertical: 3, maxWidth: "100%" },
  ing: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 44, paddingVertical: 6 },
  role: { borderRadius: r5.pill, paddingHorizontal: 8, paddingVertical: 2 },
  buy: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56 },
  how: { borderRadius: r5.small, paddingHorizontal: 14 },
});
