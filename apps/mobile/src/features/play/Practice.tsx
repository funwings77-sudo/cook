import { View } from "react-native";
import { router } from "expo-router";
import { getLocale, t } from "@sotdam/shared";
import { GAME_LOCALES, putOk } from "@sotdam/shared/games";
import { api } from "@/lib/api";
import { guestKey } from "@/lib/play";
import { useAsync } from "@/lib/useAsync";
import { SecondaryButton } from "@/ui/Button";
import { Text } from "@/ui/Text";

/** 만들기 전에 연습하기: 놀이에 쓰는 요리일 때만 보인다(재료 넣기 · 순서 맞추기) */
export function Practice({ recipeId }: { recipeId: number }) {
  const d = useAsync(async () => api.play.dishes(await guestKey(), recipeId), [recipeId], GAME_LOCALES.includes(getLocale())).data?.[0];
  if (!d || !(putOk(d) || d.order)) return null;
  const go = (code: string) => router.push({ pathname: "/play-game", params: { code, dish: d.code } });
  return (
    <View style={{ gap: 10 }}>
      <Text variant="h2" accessibilityRole="header">{t("만들기 전에 연습하기")}</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {putOk(d) ? <SecondaryButton label={t("재료 넣어 보기")} onPress={() => go("put")} style={{ flex: 1 }} /> : null}
        {d.order ? <SecondaryButton label={t("순서 맞춰 보기")} onPress={() => go("order")} style={{ flex: 1 }} /> : null}
      </View>
    </View>
  );
}
