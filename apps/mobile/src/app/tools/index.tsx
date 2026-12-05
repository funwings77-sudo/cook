import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { GROUP_LABEL, TOOLS } from "@/features/tools";
import { useIsAdult, useUser } from "@/lib/session";
import { TextButton } from "@/ui/Button";
import { Screen, Section } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { glass, radius, size, usePalette } from "@/ui/theme";

/** 도구: 빵·발효·술 계산기. 결과는 모두 추정. 인터넷 없이도 된다. */
export default function Tools() {
  const p = usePalette();
  const adult = useIsAdult();
  const user = useUser();
  const groups = (Object.keys(GROUP_LABEL) as (keyof typeof GROUP_LABEL)[]).filter((g) => adult || g !== "LIQUOR");
  return (
    <Screen back title="도구" headline={{ soft: "반죽과 발효를 돕는", strong: "계산 도구" }} subtitle="계산 결과는 추정이에요. 반죽과 병의 상태를 함께 봐 주세요.">
      {groups.map((g) => (
        <Section key={g} title={GROUP_LABEL[g]}>
          <View style={{ gap: 8 }}>
            {TOOLS.filter((t) => t.group === g).map((t) => (
              <Pressable
                key={t.key}
                onPress={() => router.push({ pathname: "/tools/[key]", params: { key: t.key } })}
                accessibilityRole="button"
                accessibilityLabel={`${t.title}, ${t.sub}`}
                style={({ pressed }) => [styles.row, glass(p), { opacity: pressed ? 0.8 : 1 }]}
              >
                <Ionicons name={t.icon} size={22} color={p.text} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyBold">{t.title}</Text>
                  <Text variant="caption" color={p.muted}>
                    {t.sub}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={p.muted} />
              </Pressable>
            ))}
          </View>
        </Section>
      ))}
      {!adult ? (
        <TextButton
          label="술 빚기 계산기는 성인 확인 뒤에 보여요"
          onPress={() => router.push(user ? "/adult-verify" : { pathname: "/login", params: { reason: "성인 확인은 로그인한 뒤에 할 수 있어요." } })}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: radius.card, padding: 14, minHeight: size.buttonH },
});
