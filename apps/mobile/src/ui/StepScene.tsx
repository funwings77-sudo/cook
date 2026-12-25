import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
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
          <Art panel={x} heat={scene.heat ?? 2} count={scene.panels.length} />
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

/** 그림 한 칸의 최대 크기. 화면이 짧은 휴대폰에서는 더 줄여 재료가 첫 화면에 보이게 한다 */
const ART_MAX = 230;

function Art({ panel, heat, count }: { panel: ScenePanel; heat: 1 | 2 | 3; count: number }) {
  const { width, height } = useWindowDimensions();
  const [room, setRoom] = useState(0); // 칸의 실제 폭(재기 전에는 화면 폭으로 어림)
  // 정사각형을 숫자로 정한다: maxWidth + aspectRatio 는 높이가 줄지 않아 빈칸이 생기고 재료 그림이 어긋난다
  const w = Math.round(Math.min(ART_MAX, height * 0.25, room || (width - 40) / count - 14));
  return (
    <View style={styles.artRoom} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={{ width: w, height: w }}>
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
  artRoom: { width: "100%", alignItems: "center" },
  label: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 4 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.saffron, alignItems: "center", justifyContent: "center" },
  numText: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: color.cookText },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { minHeight: 40, justifyContent: "center", borderWidth: 2, borderColor: color.cookLine, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
});
