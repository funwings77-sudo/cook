import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { intlLocale, localized, t } from "@sotdam/shared";
import type { ImageCredit, RecipeCredit } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";

const recipeKindLabel: Record<RecipeCredit["kind"], string> = localized({ PUBLIC_DATA: "공공데이터", PUBLIC_DOMAIN: "퍼블릭 도메인", OPEN_LICENSE: "자유 라이선스(CC BY-SA)", SOTDAM: "솥담 작성" });
const kindLabel: Record<ImageCredit["kind"], string> = localized({ RECIPE: "레시피", CLASS: "클래스", GUIDE: "가이드", PRODUCT: "마켓 상품" });

const open = (url: string | null) => {
  if (url) Linking.openURL(url).catch(() => undefined);
};

/** 사진·레시피 출처: 공개 레시피 출처(v6)와 시드 사진의 작가·라이선스·원본 링크(CC BY·BY-SA 표기 의무). */
export default function Credits() {
  const p = usePalette();
  const list = useAsync(() => api.credits.images(), []);
  const recipes = useAsync(() => api.credits.recipes(), []);
  const reload = () => {
    list.reload();
    recipes.reload();
  };
  return (
    <Screen back title={t("사진·레시피 출처")} headline={{ soft: t("빌려 온 사진과 레시피의"), strong: t("출처를 밝혀요") }} onRefresh={reload} refreshing={false}>
      <Text variant="h2" accessibilityRole="header">
        {t("레시피 출처")}
      </Text>
      <Text variant="caption" color={p.muted}>
        {t("누구나 쓸 수 있게 공개된 레시피를 '솥담 공개 레시피'로 옮겼어요. 영어 레시피는 솥담이 쉬운 말로 번역했어요.")}
      </Text>
      {recipes.loading && !recipes.data ? (
        <View style={{ gap: 12 }}>{[0, 1].map((i) => <Skeleton key={i} height={96} />)}</View>
      ) : recipes.error ? (
        <ErrorState error={recipes.error} onRetry={recipes.reload} />
      ) : !recipes.data?.length ? (
        <EmptyState icon="book-outline" title={t("표시할 레시피 출처가 없어요")} />
      ) : (
        <View style={{ gap: 10 }}>
          {recipes.data.map((c) => (
            <View key={`${c.kind}:${c.name}`} style={[styles.card, glass(p)]}>
              <View style={styles.cardHead}>
                <Text variant="caption" color={p.muted}>
                  {recipeKindLabel[c.kind]}
                </Text>
                <Text variant="caption" color={p.muted}>
                  {t("레시피 {n}개", { n: c.count.toLocaleString(intlLocale()) })}
                </Text>
              </View>
              <Pressable onPress={() => open(c.url)} disabled={!c.url} accessibilityRole="link" accessibilityLabel={t("{name} 원본 열기", { name: c.name })} hitSlop={8} style={styles.linkLg}>
                <Text variant="bodyBold" numberOfLines={2} style={{ textDecorationLine: "underline" }}>
                  {c.name}
                </Text>
              </Pressable>
              <Text variant="caption" color={p.muted}>
                {c.license}
              </Text>
              {c.attribution ? <Text variant="caption">{c.attribution}</Text> : null}
            </View>
          ))}
        </View>
      )}

      <Text variant="h2" accessibilityRole="header" style={{ marginTop: 12 }}>
        {t("사진 출처")}
      </Text>
      <Text variant="caption" color={p.muted}>{t("Wikimedia Commons에 자유 라이선스로 공개된 사진이에요. 눌러서 원본과 라이선스를 볼 수 있어요.")}</Text>
      {list.loading && !list.data ? (
        <View style={{ gap: 12 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={72} />)}</View>
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data?.length ? (
        <EmptyState icon="images-outline" title={t("표시할 사진 출처가 없어요")} />
      ) : (
        <View>
          {list.data.map((c) => (
            <View key={`${c.kind}:${c.key}`} style={[styles.row, { borderBottomColor: p.line }]}>
              <Image source={{ uri: c.imageUrl }} style={[styles.thumb, { backgroundColor: p.surface }]} contentFit="cover" accessibilityIgnoresInvertColors />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="caption" color={p.muted}>{kindLabel[c.kind]}</Text>
                <Pressable onPress={() => open(c.sourceUrl)} accessibilityRole="link" hitSlop={8} style={styles.link}>
                  <Text variant="bodyBold" numberOfLines={2} style={{ textDecorationLine: "underline" }}>{c.title}</Text>
                </Pressable>
                <Pressable onPress={() => open(c.licenseUrl)} disabled={!c.licenseUrl} accessibilityRole="link" hitSlop={8} style={styles.link}>
                  <Text variant="caption" color={p.muted}>
                    {t("작가 {author}", { author: c.author })}, {c.license}{c.note ? `, ${c.note}` : ""}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      <Text variant="h2" accessibilityRole="header" style={{ marginTop: 12 }}>
        {t("아이콘과 글꼴")}
      </Text>
      <View style={{ gap: 10 }}>
        {ASSETS.map((c) => (
          <View key={c.name} style={[styles.card, glass(p)]}>
            <Pressable onPress={() => open(c.url)} accessibilityRole="link" accessibilityLabel={t("{name} 원본 열기", { name: c.name })} style={styles.linkLg}>
              <Text variant="bodyBold" style={{ textDecorationLine: "underline" }}>{c.name}</Text>
            </Pressable>
            <Text variant="caption" color={p.muted}>{c.license}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

/** 화면에 쓴 아이콘과 글꼴(웹 출처 화면과 같다) */
const ASSETS = [
  { name: "Flaticon UIcons", license: "Icons by Flaticon UIcons (flaticon.com)", url: "https://www.flaticon.com/uicons" },
  { name: "Pretendard", license: "SIL Open Font License 1.1", url: "https://github.com/orioncactus/pretendard" },
  { name: "Noto Serif KR", license: "SIL Open Font License 1.1", url: "https://github.com/notofonts/noto-cjk" },
  { name: "Nanum Pen Script", license: "SIL Open Font License 1.1", url: "https://github.com/google/fonts/tree/main/ofl/nanumpenscript" },
  { name: "Smokey Millet Super Grain Bowl With Crispy Tofu", license: "Simmer + Sauce, CC BY 3.0 (cropped, color adjusted)", url: "https://commons.wikimedia.org/wiki/File:Smokey_Millet_Super_Grain_Bowl_With_Crispy_Tofu.jpg" },
];

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, alignItems: "center" },
  thumb: { width: 72, height: 56, borderRadius: 12 },
  link: { minHeight: 32, justifyContent: "center" },
  linkLg: { minHeight: 48, justifyContent: "center" },
  card: { borderRadius: 20, padding: 16, gap: 4 },
  cardHead: { flexDirection: "row", justifyContent: "space-between" },
});
