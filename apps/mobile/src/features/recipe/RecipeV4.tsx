import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { won, type RecipeDetail } from "@sotdam/shared";
import { api } from "@/lib/api";
import { addToCart } from "@/lib/cart";
import { haptic } from "@/lib/haptics";
import { useIsAdult, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { flavorLabel, rememberProduct } from "@/lib/v4labels";
import { SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { Text } from "@/ui/Text";
import { radius, size, usePalette } from "@/ui/theme";
import { StatusPill } from "@/ui/V4";

/** 이 레시피에 쓰는 도구 + 마켓 주방용품 중 맞는 상품. 없거나 못 불러오면 숨긴다. */
export function RecipeToolsCard({ recipeId }: { recipeId: number }) {
  const p = usePalette();
  const adult = useIsAdult();
  const q = useAsync(() => api.recipes.tools(recipeId), [recipeId]);
  const [added, setAdded] = useState<number[]>([]);
  const t = q.data;
  if (!t || (!t.tools.length && !t.products.length)) return null;
  const products = t.products.filter((x) => !x.adultOnly || adult).slice(0, 4);
  return (
    <View style={{ gap: 10, marginTop: 8 }}>
      <Text variant="h2">필요한 도구</Text>
      {t.tools.length ? (
        <View style={styles.wrap}>
          {t.tools.map((name) => (
            <StatusPill key={name} label={name} />
          ))}
        </View>
      ) : null}
      {products.map((x) => (
        <Pressable
          key={x.id}
          onPress={() => {
            rememberProduct(x);
            router.push({ pathname: "/products/[id]", params: { id: String(x.id) } });
          }}
          accessibilityRole="button"
          accessibilityLabel={`${x.title}, ${won(x.priceKrw)}. 상품 보기`}
          style={[styles.product, { borderColor: p.line }]}
        >
          <Cover uri={x.imageUrl} style={styles.img} rounded={12} />
          <View style={{ flex: 1 }}>
            <Text variant="body" numberOfLines={2}>
              {x.title}
            </Text>
            <Text variant="caption" color={p.muted}>
              {x.seller.displayName} · {won(x.priceKrw)}
            </Text>
          </View>
          {x.stock > 0 ? (
            <SecondaryButton
              label={added.includes(x.id) ? "담았어요" : "담기"}
              icon={added.includes(x.id) ? "checkmark" : "bag-add-outline"}
              onPress={() => {
                addToCart(x, recipeId);
                haptic.tap();
                setAdded((l) => [...l, x.id]);
              }}
            />
          ) : null}
        </Pressable>
      ))}
      {products.length ? (
        <Text variant="caption" color={p.muted}>
          솥담 마켓에서 파는 주방용품이에요. 집에 있는 도구로 해도 돼요.
        </Text>
      ) : null}
    </View>
  );
}

/** 맛 이름표 + 어울리는 음료(미성년·비로그인은 무알코올만). */
export function RecipePairingsCard({ r }: { r: RecipeDetail }) {
  const p = usePalette();
  const user = useUser();
  const adult = useIsAdult();
  const q = useAsync(() => api.recipes.pairings(r.id), [r.id, user?.id, adult]);
  const flavors = q.data?.flavors ?? r.flavors ?? [];
  const drinks = (q.data?.drinks ?? []).filter((x) => adult || !x.drink.alcoholic).slice(0, 4);
  if (!flavors.length && !drinks.length) return null;
  return (
    <View style={{ gap: 10, marginTop: 8 }}>
      {flavors.length ? (
        <View style={{ gap: 6 }}>
          <Text variant="caption" color={p.muted}>
            이 요리의 맛 (재료로 추정)
          </Text>
          <View style={styles.wrap}>
            {flavors.map((f) => (
              <StatusPill key={f} label={flavorLabel[f]} />
            ))}
          </View>
        </View>
      ) : null}
      {drinks.length ? (
        <>
          <View style={styles.rowBetween}>
            <Text variant="h2">어울리는 음료</Text>
            <Pressable onPress={() => router.push("/drinks")} accessibilityRole="button" style={styles.more}>
              <Text variant="caption" color={p.muted} style={{ textDecorationLine: "underline" }}>
                모두 보기
              </Text>
            </Pressable>
          </View>
          {drinks.map((d) => (
            <Pressable
              key={d.drink.slug}
              onPress={() => router.push({ pathname: "/drinks/[slug]", params: { slug: d.drink.slug } })}
              accessibilityRole="button"
              accessibilityLabel={`${d.drink.name}, ${d.reason}`}
              style={[styles.product, { borderColor: p.line }]}
            >
              <Ionicons name={d.drink.alcoholic ? "wine-outline" : "cafe-outline"} size={24} color={p.text} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold">{d.drink.name}</Text>
                <Text variant="caption" color={p.muted} numberOfLines={2}>
                  {d.reason}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={p.muted} />
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  more: { minHeight: size.touchMin, justifyContent: "center", paddingHorizontal: 8 },
  product: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 10, minHeight: size.buttonH },
  img: { width: 56, height: 56 },
});
