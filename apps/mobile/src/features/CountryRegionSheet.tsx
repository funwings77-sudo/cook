import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { countryName, intlLocale, regionLabel, t } from "@sotdam/shared";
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
 * 찾기 '나라로' 거르기 시트(웹 CountryRegionSheet 와 같은 칸): 나라는 하나만, 지역은 여러 곳.
 * 시트 안에서 고른 것은 '적용하기'를 눌러야 결과에 들어간다.
 */
export function CountryRegionSheet({ visible, onClose, countries, total, country, regions, onApply }: {
  visible: boolean;
  onClose: () => void;
  countries: { country: string; count: number }[];
  total: number | null;
  country?: string;
  regions: string[];
  onApply: (country: string | undefined, regions: string[]) => void;
}) {
  const p = usePalette();
  const [draftCountry, setDraftCountry] = useState<string | undefined>(country);
  const [draftRegions, setDraftRegions] = useState<string[]>(regions);
  useEffect(() => {
    if (visible) {
      setDraftCountry(country);
      setDraftRegions(regions);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const regionList = useAsync(() => api.recipes.regions(draftCountry), [draftCountry], visible && !!draftCountry);
  const num = (n: number) => n.toLocaleString(intlLocale());
  // 적용하면 보일 레시피 수(나라 · 지역 기준)
  const regionTotal = draftRegions.reduce((n, r) => n + (regionList.data?.find((x) => x.region === r)?.count ?? 0), 0);
  const countryCount = countries.find((x) => x.country === draftCountry)?.count;
  const applyCount = !draftCountry ? total : draftRegions.length ? (regionList.data ? regionTotal : null) : countryCount != null && countryCount >= 0 ? countryCount : null;

  const pickCountry = (c: string | undefined) => {
    setDraftCountry(c);
    setDraftRegions([]);
  };
  const toggleRegion = (r: string) => setDraftRegions((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]));

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="title" accessibilityRole="header" style={{ marginBottom: 12 }}>
        {t("나라·지역 고르기")}
      </Text>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 8 }}>
        <Text variant="eyebrow" color={p.gold}>
          {t("나라는 하나만 골라요")}
        </Text>
        <View style={styles.wrap} accessibilityRole="radiogroup">
          <Chip label={total != null ? `${t("전체")} ${num(total)}` : t("전체")} selected={!draftCountry} onPress={() => pickCountry(undefined)} />
          {countries.map(({ country: c, count }) => (
            <Chip key={c} emoji={flagEmoji(c)} label={`${countryName[c] ?? t("기타")}${count >= 0 ? ` ${num(count)}` : ""}`} selected={draftCountry === c} onPress={() => pickCountry(c)} />
          ))}
        </View>

        {draftCountry ? (
          <View style={[styles.region, { borderTopColor: p.line }]}>
            <Text variant="eyebrow" color={p.gold}>
              {t("지역은 여러 곳 고를 수 있어요")}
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
                <Chip label={t("모든 지역")} selected={draftRegions.length === 0} onPress={() => setDraftRegions([])} />
                {regionList.data.map((r) => (
                  <Chip key={r.region} check label={`${regionLabel(r.region)} ${num(r.count)}`} selected={draftRegions.includes(r.region)} onPress={() => toggleRegion(r.region)} />
                ))}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: p.line }]}>
        <SecondaryButton label={t("처음부터")} onPress={() => pickCountry(undefined)} style={{ flex: 1 }} />
        <PrimaryButton
          label={applyCount != null ? `${t("적용하기")} ${num(applyCount)}` : t("적용하기")}
          onPress={() => {
            onApply(draftCountry, draftCountry ? draftRegions : []);
            onClose();
          }}
          style={{ flex: 2 }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  region: { marginTop: 22, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth },
  footer: { flexDirection: "row", gap: 10, paddingTop: 14, marginTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
