import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { intlLocale, t, type IngredientGroup } from "@sotdam/shared";
import { api } from "@/lib/api";
import { ingredientGroupLabel } from "@/lib/labels";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Sheet } from "@/ui/Sheet";
import { ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, usePalette } from "@/ui/theme";

/** 냉장고털기 '레시피 재료에서 고르기'(웹 IngredientPickerSheet 와 같은 칸): 많이 쓰인 재료를 분류별로 여러 개 고른다. */
export function IngredientPickerSheet({ visible, onClose, zoneName, seasoning, have, onAdd }: {
  visible: boolean;
  onClose: () => void;
  zoneName: string;
  /** 양념 칸이면 양념 · 기름 · 향신료만, 아니면 그것과 물은 빼고 */
  seasoning: boolean;
  have: (name: string) => boolean;
  onAdd: (picked: { slug: string; name: string }[]) => void;
}) {
  const p = usePalette();
  const list = useAsync(() => api.ingredients.popular(200), [], visible);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<IngredientGroup | null>(null);
  const [picked, setPicked] = useState<{ slug: string; name: string }[]>([]);
  useEffect(() => {
    if (visible) {
      setPicked([]);
      setQ("");
      setGroup(null);
    }
  }, [visible]);
  const SEASON_GROUPS: IngredientGroup[] = ["SEASONING", "OIL", "HERB_SPICE"];
  const base = (list.data ?? []).filter((i) => (seasoning ? SEASON_GROUPS.includes(i.group) : !SEASON_GROUPS.includes(i.group) && i.slug !== "water"));
  const groups = useMemo(() => {
    const seen: IngredientGroup[] = [];
    for (const i of base) if (!seen.includes(i.group)) seen.push(i.group);
    return seen;
  }, [base]);
  const shown = base.filter((i) => (!group || i.group === group) && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase())));
  const isPicked = (slug: string) => picked.some((x) => x.slug === slug);
  const toggle = (i: { slug: string; name: string }) => setPicked((ps) => (ps.some((x) => x.slug === i.slug) ? ps.filter((x) => x.slug !== i.slug) : [...ps, { slug: i.slug, name: i.name }]));

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="title" accessibilityRole="header">{t("레시피 재료에서 고르기")}</Text>
      <Text variant="caption" color={p.muted} style={{ marginTop: 4 }}>{t("솥담 레시피에 많이 쓰인 순서예요. 숫자는 그 재료를 쓰는 레시피 수예요.")}</Text>
      <TextInput value={q} onChangeText={setQ} placeholder={t("재료 이름으로 거르기")} placeholderTextColor={p.muted} accessibilityLabel={t("재료 이름으로 거르기")}
        style={[styles.search, glass(p, true), { color: p.text }]} />
      {groups.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={{ flexGrow: 0 }}>
          <Chip label={t("전체")} selected={!group} onPress={() => setGroup(null)} />
          {groups.map((g) => <Chip key={g} label={ingredientGroupLabel[g] ?? g} selected={group === g} onPress={() => setGroup(group === g ? null : g)} />)}
        </ScrollView>
      ) : null}
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingVertical: 8 }}>
        {list.loading ? (
          <Text variant="body" color={p.muted}>{t("재료를 불러오는 중이에요…")}</Text>
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : !shown.length ? (
          <Text variant="body" color={p.muted}>{t("목록에 없어요. 위 입력창에 직접 적어 주세요.")}</Text>
        ) : (
          <View style={styles.wrap}>
            {shown.map((i) => {
              const owned = have(i.name);
              return <Chip key={i.slug} check label={`${i.name} ${owned ? t("있음") : i.count.toLocaleString(intlLocale())}`} selected={owned || isPicked(i.slug)} onPress={owned ? undefined : () => toggle(i)} />;
            })}
          </View>
        )}
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: p.line }]}>
        <PrimaryButton
          label={picked.length ? t("{zone}에 {n}개 넣기", { zone: zoneName, n: picked.length }) : t("넣을 재료를 골라 주세요")}
          disabled={!picked.length}
          onPress={() => {
            onAdd(picked);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 48, borderRadius: 14, paddingHorizontal: 14, marginTop: 12, fontSize: 16 },
  row: { gap: 8, paddingVertical: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  footer: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
