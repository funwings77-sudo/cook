import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { LOCALES, getLocale, setLocale, t, type AppLocale } from "@sotdam/shared";
import { setPrefs } from "@/lib/prefs";
import { Chip } from "./Chip";
import { Text } from "./Text";
import { usePalette } from "./theme";

/** 화면 언어 고르기(나 탭). 언어 이름은 그 언어 글자로 보여 준다. 고르면 화면 전체를 다시 그린다 */
export function LanguagePicker() {
  const p = usePalette();
  const [busy, setBusy] = useState<AppLocale | null>(null);
  const cur = getLocale();
  return (
    <View style={{ gap: 10 }}>
      <Text variant="caption" color={p.muted}>{t("화면 글자를 이 언어로 보여 줘요. 레시피 본문은 원래 글 그대로예요.")}</Text>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {LOCALES.map((l) => (
          <View key={l.code} style={styles.cell}>
            <Chip
              label={busy === l.code ? "…" : l.name}
              selected={cur === l.code}
              onPress={async () => {
                if (busy || cur === l.code) return;
                setBusy(l.code);
                setPrefs({ locale: l.code });
                try { await setLocale(l.code); } finally { setBusy(null); }
              }}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  cell: { width: "50%", padding: 4 },
});
