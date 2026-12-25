import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { STEP_ACTION_LABEL, HEATED_ARTS, color, sceneSpots, t, type ScenePanel, type StepScene } from "@sotdam/shared";
import { Text } from "./Text";
import { sceneImages } from "./sceneImages";
import { radius } from "./theme";

/**
 * 단계 그림(DESIGN §21, 웹 components/StepScene.tsx 와 같은 규칙): 단계 사진이 없을 때 완성 사진 대신
 * "이 단계에서 할 일"을 하는 순서대로 최대 3칸으로 보여 준다.
 */
export function StepScenePanels({ scene }: { scene: StepScene }) {
  const many = scene.panels.length > 1;
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel={t("단계 그림: {list}", { list: scene.panels.map((x) => STEP_ACTION_LABEL[x.action]).join(" → ") })}>
      {scene.panels.map((x, i) => (
        <View key={i} style={styles.panel}>
          <Art panel={x} heat={scene.heat ?? 2} />
          <View style={styles.label}>
            {many ? (
              <View style={styles.num}>
                <Text style={styles.numText}>{i + 1}</Text>
              </View>
            ) : null}
            <Text variant="bodyBold" color={color.cookText} style={{ flexShrink: 1, textAlign: "center", fontSize: scene.panels.length === 3 ? 15 : 18, lineHeight: 24 }}>
              {STEP_ACTION_LABEL[x.action]}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function Art({ panel, heat }: { panel: ScenePanel; heat: 1 | 2 | 3 }) {
  const [w, setW] = useState(0);
  return (
    <View style={styles.art} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Image source={sceneImages[HEATED_ARTS.includes(panel.art) ? `${panel.art}-${heat}` : panel.art]} style={StyleSheet.absoluteFill} contentFit="contain" />
      {w > 0
        ? sceneSpots(panel).map((s, k) => {
            const fs = (s.size * 0.8 * w) / 100, box = fs * 1.4;
            return (
              <Text key={k} allowFontScaling={false}
                style={{ position: "absolute", width: box, height: box, left: (s.x * w) / 100 - box / 2, top: (s.y * w) / 100 - box / 2, fontSize: fs, lineHeight: box, textAlign: "center" }}>
                {s.emoji}
              </Text>
            );
          })
        : null}
    </View>
  );
}

const unit = (u: "h" | "m" | "s", n: number | string) => (u === "h" ? t("{n}시간", { n }) : u === "m" ? t("{n}분", { n }) : t("{n}초", { n }));

/** 불 세기 · 온도 · 시간 · 다 된 모습 — 글에 있는 것만 */
export function StepFacts({ scene, korean }: { scene: StepScene; korean: boolean }) {
  const items: { icon: string; text: string }[] = [];
  if (scene.heat) items.push({ icon: "🔥".repeat(scene.heat), text: scene.heat === 1 ? t("약한 불") : scene.heat === 2 ? t("중간 불") : t("센 불") });
  if (scene.temperature) items.push({ icon: "🌡️", text: scene.temperature });
  if (scene.time) items.push({ icon: "⏱️", text: unit(scene.time.unit, scene.time.to ? `${scene.time.from}~${scene.time.to}` : scene.time.from) });
  if (korean && scene.until) items.push({ icon: "👀", text: scene.until });
  if (!items.length) return null;
  return (
    <View style={styles.facts}>
      {items.map((x) => (
        <View key={x.icon} style={styles.fact} accessible accessibilityLabel={x.text}>
          <Text variant="bodyBold" color={color.cookText}>{x.icon} {x.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6, width: "100%" },
  panel: { flex: 1, minWidth: 0, alignItems: "center", backgroundColor: "#fff4de", borderRadius: 18, paddingHorizontal: 4, paddingTop: 8, paddingBottom: 12 },
  art: { width: "100%", maxWidth: 230, aspectRatio: 1 },
  label: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 4 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.saffron, alignItems: "center", justifyContent: "center" },
  numText: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: color.cookText },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { minHeight: 40, justifyContent: "center", borderWidth: 2, borderColor: color.cookLine, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
});
