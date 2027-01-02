import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { Text } from "@/ui/Text";
import { fonts, glass, usePalette } from "@/ui/theme";

/** 우리 동네 재료로 바꾸기: 한국 마트에서 구하기 어려운 재료가 있을 때만 보인다(로그인 없이) */
export function LocalSwaps({ recipeId }: { recipeId: number }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const q = useAsync(() => api.recipes.swaps(recipeId), [recipeId]);
  if (!q.data?.length) return null;
  return (
    <View style={[styles.card, glass(p)]}>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.head}>
        <Text variant="bodyBold" style={{ flex: 1 }}>🧺 {t("우리 동네 재료로 바꾸기")} · {t("{n}가지", { n: q.data.length })}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={p.muted} />
      </Pressable>
      {open
        ? q.data.map((s) => (
            <View key={s.ingredient} style={{ gap: 8 }}>
              <Text variant="bodyBold">{s.ingredient}</Text>
              {s.options.map((o) => (
                <View key={o.name} style={[styles.option, { backgroundColor: p.surface2 }]}>
                  <Text variant="bodyBold">→ {o.name}</Text>
                  <Text variant="caption" color={p.muted}>{o.ratio}</Text>
                  <Text variant="body">{o.taste}</Text>
                  {o.allergen ? <Text variant="caption" style={{ fontFamily: fonts.bold }}>{t("알레르기 확인: {name}", { name: o.allergen })}</Text> : null}
                </View>
              ))}
            </View>
          ))
        : null}
      {open ? <Text variant="caption" color={p.muted}>{t("어림한 비율이에요. 조금씩 넣고 맛을 보며 맞춰요.")}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, gap: 12 },
  head: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  option: { borderRadius: 14, padding: 12, gap: 2 },
});
