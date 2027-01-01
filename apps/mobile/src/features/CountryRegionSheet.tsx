import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { continentEmoji, continentLabel, continentOf, countryName, groupByContinent, intlLocale, regionLabel, t, withNoRegion, type Continent } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Sheet } from "@/ui/Sheet";
import { ErrorState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

/** 나라 코드 → 국기 이모지(ZZ · 모르는 코드 = 지구). */
export function flagEmoji(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code) || code.toUpperCase() === "ZZ") return "🌍";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

/**
 * 찾기 '나라로' 거르기 시트(웹 CountryRegionSheet 와 같은 칸): 여섯 대륙 → 누른 대륙의 나라(여러 개) → 나라가 하나면 그 안의 지역(여러 곳).
 * 시트 안에서 고른 것은 '적용하기'를 눌러야 결과에 들어간다.
 */
export function CountryRegionSheet({ visible, onClose, countries, total, picked, regions, onApply }: {
  visible: boolean;
  onClose: () => void;
  countries: { country: string; count: number }[];
  total: number | null;
  picked: string[];
  regions: string[];
  onApply: (countries: string[], regions: string[]) => void;
}) {
  const p = usePalette();
  const [draft, setDraft] = useState<string[]>(picked);
  const [openKey, setOpenKey] = useState<Continent | "OTHER" | null>(null);
  const [draftRegions, setDraftRegions] = useState<string[]>(regions);
  useEffect(() => {
    if (visible) {
      setDraft(picked);
      setDraftRegions(regions);
      setOpenKey(picked.length ? continentOf(picked[0]) : null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const one = draft.length === 1 ? draft[0] : undefined; // 지역은 나라가 하나일 때만 고른다
  const regionList = useAsync(() => api.recipes.regions(one), [one], visible && !!one);
  const num = (n: number) => n.toLocaleString(intlLocale());
  // 적용하면 보일 레시피 수(나라 · 지역 기준)
  const counts = new Map(countries.filter((x) => x.count >= 0).map((x) => [x.country, x.count]));
  const regionRows = withNoRegion(regionList.data ?? [], one ? counts.get(one) : null);
  const regionTotal = draftRegions.reduce((n, r) => n + (regionRows.find((x) => x.region === r)?.count ?? 0), 0);
  const sum = (cs: string[]) => (counts.size ? cs.reduce((n, c) => n + (counts.get(c) ?? 0), 0) : null);
  const applyCount = !draft.length ? total : draftRegions.length ? (regionList.data ? regionTotal : null) : sum(draft);
  const groups = groupByContinent(countries.map((x) => x.country));
  const shown = groups.find((g) => g.key === openKey);
  const allShown = !!shown?.countries.length && shown.countries.every((c) => draft.includes(c));

  const pick = (cs: string[]) => {
    setDraft(cs);
    setDraftRegions([]);
  };
  const toggleRegion = (r: string) => setDraftRegions((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]));

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="title" accessibilityRole="header" style={{ marginBottom: 12 }}>
        {t("나라·지역 고르기")}
      </Text>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 8 }}>
        <View style={styles.head}>
          <Text variant="eyebrow" color={p.gold} style={{ flexShrink: 1 }}>
            {t("대륙을 누르면 나라가 나와요")}
          </Text>
          <Chip label={total != null ? `${t("전체")} ${num(total)}` : t("전체")} selected={!draft.length} onPress={() => pick([])} />
        </View>
        <View style={styles.grid}>
          {groups.map((g) => {
            const on = g.key === openKey;
            const n = g.countries.filter((c) => draft.includes(c)).length;
            const count = sum(g.countries);
            return (
              <Pressable
                key={g.key}
                accessibilityRole="button"
                accessibilityState={{ expanded: on }}
                accessibilityLabel={[continentLabel[g.key], count != null ? num(count) : "", n ? t("나라 {n}곳 골랐어요", { n }) : ""].filter(Boolean).join(", ")}
                onPress={() => setOpenKey(on ? null : g.key)}
                style={({ pressed }) => [styles.tile, { backgroundColor: on ? p.accentSoft : p.surface2, borderColor: on ? p.accent : p.line, opacity: pressed ? 0.8 : 1 }]}
              >
                <Text style={styles.emoji}>{continentEmoji[g.key]}</Text>
                <Text variant="bodyBold" style={styles.tileText}>{continentLabel[g.key]}</Text>
                {count != null ? <Text variant="caption" color={p.muted}>{num(count)}</Text> : null}
                {n ? (
                  <View style={[styles.badge, { backgroundColor: p.accent }]}>
                    <Text variant="caption" color={p.onAccent}>{n}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {shown ? (
          <View style={{ marginTop: 20 }}>
            <Text variant="eyebrow" color={p.gold}>
              {t("나라는 여러 개 고를 수 있어요")}
            </Text>
            {!shown.countries.length ? (
              <Text variant="body" color={p.muted} style={{ marginTop: 8 }}>
                {t("아직 레시피가 없어요")}
              </Text>
            ) : (
              <View style={styles.wrap}>
                {shown.countries.length > 1 ? (
                  <Chip
                    label={t("{name} 전체", { name: continentLabel[shown.key] })}
                    selected={allShown}
                    onPress={() => pick(allShown ? draft.filter((c) => !shown.countries.includes(c)) : [...new Set([...draft, ...shown.countries])])}
                  />
                ) : null}
                {shown.countries.map((c) => (
                  <Chip
                    key={c}
                    emoji={flagEmoji(c)}
                    label={`${countryName[c] ?? t("기타")}${counts.has(c) ? ` ${num(counts.get(c)!)}` : ""}`}
                    selected={draft.includes(c)}
                    onPress={() => pick(draft.includes(c) ? draft.filter((x) => x !== c) : [...draft, c])}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}

        {draft.length > 1 ? (
          <Text variant="body" color={p.muted} style={{ marginTop: 18 }}>
            {t("지역은 나라를 하나만 골랐을 때 고를 수 있어요")}
          </Text>
        ) : null}

        {one ? (
          <View style={[styles.region, { borderTopColor: p.line }]}>
            <Text variant="eyebrow" color={p.gold}>
              {countryName[one] ?? t("기타")} · {t("지역은 여러 곳 고를 수 있어요")}
            </Text>
            {regionList.loading ? (
              <Text variant="body" color={p.muted} style={{ marginTop: 8 }}>
                {t("지역을 불러오는 중이에요…")}
              </Text>
            ) : regionList.error ? (
              <ErrorState error={regionList.error} onRetry={regionList.reload} />
            ) : !regionList.data?.length ? (
              <Text variant="body" color={p.muted} style={{ marginTop: 8 }}>
                {t("이 나라는 아직 지역별로 나눈 레시피가 없어요.")}
              </Text>
            ) : (
              <View style={styles.wrap}>
                <Chip label={counts.has(one) ? `${t("모든 지역")} ${num(counts.get(one)!)}` : t("모든 지역")} selected={draftRegions.length === 0} onPress={() => setDraftRegions([])} />
                {regionRows.map((r) => (
                  <Chip key={r.region} check label={`${regionLabel(r.region)} ${num(r.count)}`} selected={draftRegions.includes(r.region)} onPress={() => toggleRegion(r.region)} />
                ))}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: p.line }]}>
        <SecondaryButton label={t("처음부터")} onPress={() => { pick([]); setOpenKey(null); }} style={{ flex: 1 }} />
        <PrimaryButton
          label={applyCount != null ? `${t("적용하기")} ${num(applyCount)}` : t("적용하기")}
          onPress={() => {
            onApply(draft, one ? draftRegions : []);
            onClose();
          }}
          style={{ flex: 2 }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  tile: { flexBasis: "30%", flexGrow: 1, minHeight: 96, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingVertical: 8, paddingHorizontal: 4, gap: 2 },
  tileText: { fontSize: 15, textAlign: "center" },
  emoji: { fontSize: 24, lineHeight: 30 },
  badge: { position: "absolute", top: 6, right: 6, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  region: { marginTop: 22, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth },
  footer: { flexDirection: "row", gap: 10, paddingTop: 14, marginTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
