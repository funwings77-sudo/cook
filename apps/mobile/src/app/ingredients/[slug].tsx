import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { won, type Product } from "@sotdam/shared";
import { api } from "@/lib/api";
import { addToCart } from "@/lib/cart";
import { haptic } from "@/lib/haptics";
import { allergenLabel, dietLabel, ingredientGroupLabel, langLabel } from "@/lib/labels";
import { useIsAdult } from "@/lib/session";
import { addShoppingItem } from "@/lib/shopping";
import { useAsync } from "@/lib/useAsync";
import { Pill } from "@/ui/Badges";
import { SecondaryButton, TextButton } from "@/ui/Button";
import { Checklist } from "@/ui/Checklist";
import { Cover } from "@/ui/Cover";
import { Screen, Section } from "@/ui/Screen";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, usePalette } from "@/ui/theme";

/** 재료 사전: 손질 · 보관 · 대체 · 영양(100g) · 제철 · 마켓 가격 비교(100g당). */
export default function IngredientGuide() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const p = usePalette();
  const adult = useIsAdult();
  const info = useAsync(() => api.ingredients.get(slug), [slug]);
  const cmp = useAsync(() => api.ingredients.compare(slug), [slug]);
  const [added, setAdded] = useState<number[]>([]);
  const [listed, setListed] = useState(false);
  const i = info.data;
  if (!i) {
    return <Screen back title="재료">{info.loading ? <Skeleton height={260} /> : <ErrorState error={info.error} onRetry={info.reload} />}</Screen>;
  }
  const products = (cmp.data?.products ?? [])
    .filter((x) => x.stock > 0 && (!x.adultOnly || adult))
    .slice()
    .sort((a, b) => (a.unitPricePer100gKrw ?? Infinity) - (b.unitPricePer100gKrw ?? Infinity));
  const cheapest = products[0]?.unitPricePer100gKrw;
  const aliases = Object.entries(i.aliases)
    .filter(([k, v]) => k !== "ko" && v.length)
    .slice(0, 6);
  const n = i.per100g;
  return (
    <Screen back title={i.name} subtitle={ingredientGroupLabel[i.group]}>
      <View style={styles.wrap}>
        {i.diets.map((d) => (
          <Pill key={d} label={dietLabel[d]} strong />
        ))}
        {i.allergens.map((a) => (
          <Pill key={a} label={`알레르기 · ${allergenLabel[a]}`} />
        ))}
      </View>
      {i.seasonMonths.length ? (
        <Text variant="body">
          제철 {i.seasonMonths.join("·")}월{i.pricePer100gKrw ? ` · 100g에 ${won(i.pricePer100gKrw)} 쯤(추정)` : ""}
        </Text>
      ) : null}
      <SecondaryButton
        label={listed ? "장보기에 넣었어요" : "장보기에 넣기"}
        icon={listed ? "checkmark" : "cart-outline"}
        onPress={() => {
          if (listed) return router.push("/shopping");
          addShoppingItem(i.name);
          haptic.tap();
          setListed(true);
        }}
      />

      {i.prep.length ? (
        <Section title="손질">
          <Checklist items={i.prep.map((t, k) => ({ key: String(k), title: t, state: "upcoming" as const, sub: `${k + 1}단계` }))} />
        </Section>
      ) : null}
      {i.storage.length ? (
        <Section title="보관">
          {i.storage.map((t) => (
            <Text key={t} variant="body">
              · {t}
            </Text>
          ))}
        </Section>
      ) : null}
      {i.substitutes.length ? (
        <Section title="대신 쓸 수 있어요">
          {i.substitutes.map((s) => (
            <View key={s.name} style={[styles.card, { borderColor: p.line }]}>
              <View style={styles.rowBetween}>
                <Text variant="bodyBold">{s.name}</Text>
                <Text variant="caption" color={p.muted}>
                  {s.ratio}
                </Text>
              </View>
              {s.note ? (
                <Text variant="caption" color={p.muted}>
                  {s.note}
                </Text>
              ) : null}
              {s.slug ? <TextButton label="이 재료 보기" onPress={() => router.push({ pathname: "/ingredients/[slug]", params: { slug: s.slug! } })} /> : null}
            </View>
          ))}
        </Section>
      ) : null}
      {n ? (
        <Section title="영양 (100g, 추정)">
          <View style={[styles.nutri, { borderColor: p.line }]}>
            {(
              [
                ["열량", `${Math.round(n.kcal)}kcal`],
                ["탄수화물", `${n.carbs}g`],
                ["단백질", `${n.protein}g`],
                ["지방", `${n.fat}g`],
                ["나트륨", `${Math.round(n.sodiumMg)}mg`],
              ] as const
            ).map(([k, v]) => (
              <View key={k} style={{ flex: 1, alignItems: "center" }}>
                <Text variant="bodyBold">{v}</Text>
                <Text variant="caption" color={p.muted}>
                  {k}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      <Section title="마켓 가격 비교">
        {cmp.loading && !cmp.data ? (
          <Skeleton height={80} />
        ) : products.length ? (
          <View style={{ gap: 8 }}>
            {products.map((x: Product & { unitPricePer100gKrw?: number }) => {
              const did = added.includes(x.id);
              return (
                <View key={x.id} style={[styles.product, { borderColor: p.line }]}>
                  <Cover uri={x.imageUrl} style={styles.pImg} rounded={12} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body" numberOfLines={2}>
                      {x.title}
                    </Text>
                    <Text variant="caption" color={p.muted}>
                      {x.seller.displayName} · {won(x.priceKrw)}
                      {x.netGrams ? ` · ${x.netGrams}g` : ""}
                    </Text>
                    {x.unitPricePer100gKrw ? (
                      <Text variant="caption" color={x.unitPricePer100gKrw === cheapest ? p.text : p.muted}>
                        100g에 {won(x.unitPricePer100gKrw)}
                        {x.unitPricePer100gKrw === cheapest && products.length > 1 ? " · 가장 싸요" : ""}
                      </Text>
                    ) : null}
                  </View>
                  <SecondaryButton
                    label={did ? "담았어요" : "담기"}
                    icon={did ? "checkmark" : "bag-add-outline"}
                    onPress={() => {
                      addToCart(x);
                      haptic.tap();
                      setAdded((l) => [...l, x.id]);
                    }}
                  />
                </View>
              );
            })}
            {added.length ? <TextButton label="장바구니 보기" onPress={() => router.push("/cart")} /> : null}
          </View>
        ) : (
          <Text variant="body" color={p.muted}>
            이 재료를 파는 마켓 상품이 아직 없어요.
          </Text>
        )}
      </Section>

      {aliases.length ? (
        <Text variant="caption" color={p.muted}>
          다른 나라 이름: {aliases.map(([k, v]) => `${langLabel[k] ?? k} ${v[0]}`).join(" · ")}
        </Text>
      ) : null}
      <Text variant="caption" color={p.muted}>
        출처: {i.source}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  card: { borderWidth: 1, borderRadius: radius.small, padding: 12, gap: 4 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nutri: { flexDirection: "row", borderWidth: 1, borderRadius: radius.card, paddingVertical: 12 },
  product: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: radius.small, padding: 10 },
  pImg: { width: 56, height: 56 },
});
