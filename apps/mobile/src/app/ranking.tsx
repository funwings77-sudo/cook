import { useState } from "react";
import { View } from "react-native";
import { categoryLabel, t, type Category } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useIsAdult } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { RankRow } from "@/features/discover/RankRow";
import { Chip } from "@/ui/Chip";
import { Screen } from "@/ui/Screen";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";

/** 인기 랭킹: 이번 주 · 이번 달, 분류별. 순위 변화 표시. */
export default function Ranking() {
  const adult = useIsAdult();
  const [period, setPeriod] = useState<"WEEK" | "MONTH">("WEEK");
  const [category, setCategory] = useState<Category>();
  const res = useAsync(() => api.recipes.ranking({ period, category, size: 30 }), [period, category]);
  const items = (res.data ?? []).filter((e) => adult || !e.recipe.adultOnly);
  return (
    <Screen back title={t("랭킹")} headline={{ soft: t("많이 저장하고 끝까지 만든"), strong: t("인기 레시피") }} onRefresh={res.reload} refreshing={false}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Chip label={t("이번 주")} selected={period === "WEEK"} onPress={() => setPeriod("WEEK")} />
        </View>
        <View style={{ flex: 1 }}>
          <Chip label={t("이번 달")} selected={period === "MONTH"} onPress={() => setPeriod("MONTH")} />
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label={t("전체")} selected={!category} onPress={() => setCategory(undefined)} />
        {(Object.keys(categoryLabel) as Category[]).map((c) => (
          <Chip key={c} label={categoryLabel[c]} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>
      {res.loading && !res.data ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={64} />
          <Skeleton height={64} />
          <Skeleton height={64} />
        </View>
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : items.length ? (
        <View style={{ gap: 12 }}>
          {items.map((e) => (
            <RankRow key={`${e.rank}-${e.recipe.id}`} e={e} />
          ))}
        </View>
      ) : (
        <EmptyState icon="trophy-outline" title={t("아직 순위가 없어요")} body={t("조금 뒤에 다시 와 주세요.")} />
      )}
    </Screen>
  );
}
