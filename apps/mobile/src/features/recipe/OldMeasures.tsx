import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { oldUnit, t, type OldMeasure } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { TextButton } from "@/ui/Button";
import { Text } from "@/ui/Text";
import { fonts, glass, usePalette } from "@/ui/theme";

export const bookYear = (b: { year: number; about?: boolean }) => (b.about ? t("{n}년대", { n: Math.floor(b.year / 100) * 100 }) : t("{n}년", { n: b.year }));

export function MeasureRows({ items }: { items: OldMeasure[] }) {
  const p = usePalette();
  return items.map((m, i) => (
    <View key={i} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.glassLine }]}>
      <View style={{ flex: 1 }}>{m.what ? <Text variant="caption" color={p.muted}>{m.what}</Text> : null}<Text variant="body">{m.old}</Text></View>
      <Text variant="bodyBold" style={{ fontFamily: fonts.bold, fontSize: 17 }}>→ {m.now}</Text>
    </View>
  ));
}

/** 옛 요리책 레시피에만: 원문의 옛 계량 → 오늘의 양(웹 OldMeasuresCard와 같다) */
export function OldMeasures({ recipeId }: { recipeId: number }) {
  const p = usePalette();
  const q = useAsync(() => api.oldBooks.measures(recipeId), [recipeId]);
  const b = q.data?.book, ms = q.data?.measures ?? [];
  const [tap, setTap] = useState<boolean>();
  if (!b) return null;
  const open = tap ?? ms.length <= 4, units = [...new Set(ms.map((m) => m.unit))].map(oldUnit).filter((x) => !!x);
  return (
    <View style={[styles.card, glass(p)]}>
      <Text variant="bodyBold">🕰️ {t("{year} 요리책에서 왔어요", { year: bookYear(b) })}</Text>
      <Text variant="caption" color={p.muted}>{b.title}{b.author ? ` · ${b.author}` : ""}</Text>
      {ms.length ? (
        <>
          <Pressable onPress={() => setTap(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.head}>
            <Text variant="bodyBold" style={{ flex: 1 }}>{t("옛 계량을 오늘의 양으로")} · {t("{n}가지", { n: ms.length })}</Text>
            <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={p.muted} />
          </Pressable>
          {open ? (
            <>
              <MeasureRows items={ms} />
              <Text variant="caption" color={p.muted}>{units.map((u) => `${u.name} = ${u.now}`).join(" · ")}</Text>
              <Text variant="caption" color={p.muted}>{t("원문에 적힌 양만 바꿨어요. 적혀 있지 않은 양은 만들지 않아요.")}</Text>
            </>
          ) : null}
        </>
      ) : null}
      <TextButton label={t("이 책의 다른 레시피 보기")} onPress={() => router.push({ pathname: "/time-travel/[code]", params: { code: b.code } })} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
  head: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
});
