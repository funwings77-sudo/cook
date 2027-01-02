import { Linking, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { countryName, levelLabel, regionLabel, t, type RecipeCard } from "@sotdam/shared";
import { OldMeasures } from "@/features/recipe/OldMeasures";
import { api } from "@/lib/api";
import { allergenLabel, cookingMethodLabel, courseLabel, langLabel } from "@/lib/labels";
import { minutesLabel } from "@/lib/recipes";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { ErrorState, Skeleton } from "@/ui/States";
import { Ic } from "@/ui/Icon";
import { Text } from "@/ui/Text";
import { CREAM, Head, INK, SUB, Tag } from "./CountryCard";

/** 지도에서 누른 레시피 하나(웹 DishCard와 같은 내용) */
export function DishCard({ card: r, back, onClose }: { card: RecipeCard; back?: string; onClose: () => void }) {
  const q = useAsync(() => api.recipes.get(r.id), [r.id]);
  const d = q.data, lang = r.source?.textLanguage, n = d?.perServing, cc = r.source?.coverCredit;
  const facts = [minutesLabel(r.minutes), levelLabel[r.level], d && t("{n}인분", { n: d.servings }), r.course && courseLabel[r.course], r.cookingMethod && r.cookingMethod !== "OTHER" && cookingMethodLabel[r.cookingMethod],
    r.officialKcal ? t("공식 열량 {n} kcal", { n: Math.round(r.officialKcal) }) : n?.kcal ? t("1인분 약 {n} kcal", { n: Math.round(n.kcal) }) : null].filter(Boolean) as string[];
  const open = (path: "/recipe/[id]" | "/cook/[id]") => router.push({ pathname: path, params: { id: String(r.id) } });
  return (
    <View style={{ backgroundColor: CREAM, marginHorizontal: 20, marginBottom: 20, borderWidth: 1, borderColor: "#eceae6", borderRadius: 22, overflow: "hidden" }}>
      <Pressable onPress={onClose} accessibilityRole="button" style={styles.back}><Ic name="chevronLeft" size={16} /><Text variant="bodyBold" color={INK}>{back ? t("{name}(으)로 돌아가기", { name: back }) : t("닫기")}</Text></Pressable>
      <Cover uri={r.coverUrl} category={r.category} dish={r} emojiSize={72} style={{ width: "100%", aspectRatio: 4 / 3 }} />
      <View style={styles.body}>
        {cc ? <Text variant="caption" color={SUB}>{cc.match === "SIMILAR" && cc.dish ? t("비슷한 요리({dish})의 사진이에요", { dish: cc.dish }) : t("참고 사진")}, {[cc.author, cc.license].filter(Boolean).join(", ")}</Text> : null}
        <Text variant="title" color={INK} accessibilityRole="header" style={{ fontSize: 21, lineHeight: 29, letterSpacing: -0.7 }}>{r.title}</Text>
        <Text variant="body" color={INK}>{countryName[r.country] ?? r.country}{r.region ? `, ${regionLabel(r.region)}` : ""}{r.rating > 0 ? `, ${t("{n}점", { n: r.rating.toFixed(1) })}` : ""}</Text>
        {lang ? <View style={styles.box}><Text variant="bodyBold" color={INK}>{t("{lang} 원문이에요. 아직 번역하지 않았어요.", { lang: langLabel[lang] ?? lang })}</Text></View> : null}
        {d?.summary ? <Text variant="body" color={INK}>{d.summary}</Text> : null}
        <View style={styles.wrap}>{facts.map((x) => <Tag key={x} label={x} />)}</View>
        {d?.minutesEstimated ? <Text variant="caption" color={SUB}>{t("시간은 원본에 없어서 어림한 값이에요.")}</Text> : null}
        <PrimaryButton label={t("레시피 열기")} onPress={() => open("/recipe/[id]")} />
        <SecondaryButton label={t("바로 요리하기")} onPress={() => open("/cook/[id]")} />
        {q.error && !d ? <ErrorState compact error={q.error} onRetry={q.reload} /> : !d ? <Skeleton height={260} /> : (
          <>
            <Head>{t("재료 {n}가지", { n: d.ingredients.length })}</Head>
            <View style={styles.box}>
              {d.ingredients.map((i, k) => (
                <View key={k} style={[styles.ing, k > 0 && styles.line]}>
                  <View style={{ flex: 1 }}><Text variant="body" color={INK}>{i.name}</Text>{i.note ? <Text variant="caption" color={SUB}>{i.note}</Text> : null}</View>
                  <Text variant="bodyBold" color={INK} style={{ maxWidth: "50%", textAlign: "right" }}>{i.household}</Text>
                </View>
              ))}
            </View>
            {d.allergens?.length ? <Text variant="body" color={INK}>{t("알레르기")}, {d.allergens.map((a) => allergenLabel[a]).join(", ")}</Text> : null}
            <Head>{t("만드는 순서")}</Head>
            {d.steps.map((s) => (
              <View key={s.order} style={[styles.box, { flexDirection: "row", gap: 10 }]}><View style={styles.no}><Text variant="caption">{s.order}</Text></View><Text variant="body" color={INK} style={{ flex: 1 }}>{s.text}</Text></View>
            ))}
            {d.locked ? <Text variant="caption" color={SUB}>{t("나머지 단계는 레시피 화면에서 볼 수 있어요.")}</Text> : null}
            {r.source ? <OldMeasures recipeId={r.id} /> : null}
            {r.source ? <Pressable onPress={() => Linking.openURL(r.source!.url).catch(() => undefined)} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}><Text variant="caption" color={SUB}>{t("출처")}: {r.source.attribution ?? r.source.name}, {r.source.license}</Text></Pressable> : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 54, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", gap: 8 },
  body: { padding: 18, gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  box: { backgroundColor: "#f7f6f4", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  ing: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#eceae6" },
  no: { width: 28, height: 28, borderRadius: 9, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" },
});
