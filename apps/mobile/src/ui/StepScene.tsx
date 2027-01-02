import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { STEP_ACTION_ICON, STEP_ACTION_LABEL, color, ingredientIcon, t, type IconKey, type StepScene } from "@sotdam/shared";
import { Ic } from "./Icon";
import { Text } from "./Text";
import { fonts } from "./theme";

const sceneLabel = (scene: StepScene) => t("단계 그림: {list}", { list: scene.panels.map((x) => STEP_ACTION_LABEL[x.action]).join(" → ") });

/**
 * 단계 그림(DESIGN §21 · §28, 웹 components/StepScene.tsx 와 같은 규칙): 단계 사진이 없을 때 "이 단계에서 할 일"을
 * 옅은 노랑 판 위 선 아이콘으로 보여 준다. 할 일이 하나면 재료 → 할 일, 여러 개면 하는 순서대로(최대 3개).
 */
export function StepScenePanels({ scene }: { scene: StepScene }) {
  const many = scene.panels.length > 1, first = scene.panels[0];
  const food = many ? undefined : (first?.foods[0] ?? first?.carry[0]);
  return (
    <View style={styles.panel} accessible accessibilityRole="image" accessibilityLabel={sceneLabel(scene)}>
      {many ? scene.panels.map((x, i) => (
        <Fragment key={i}>
          {i > 0 ? <Ic name="arrowRight" size={22} /> : null}
          <View style={styles.part}>
            <Ic name={STEP_ACTION_ICON[x.action]} size={scene.panels.length === 3 ? 42 : 52} />
            <Text variant="bodyBold" center style={{ lineHeight: 21 }}>{STEP_ACTION_LABEL[x.action]}</Text>
          </View>
        </Fragment>
      )) : first ? (
        <View style={styles.part}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            {food ? <><Ic name={ingredientIcon(food.name)} size={42} /><Ic name="arrowRight" size={26} /></> : null}
            <Ic name={STEP_ACTION_ICON[first.action]} size={66} />
          </View>
          <Text variant="bodyBold" center>{STEP_ACTION_LABEL[first.action]}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** 조리 순서 카드 왼쪽의 작은 칸: 마지막 할 일 아이콘 + 할 일 이름 */
export function StepSceneTile({ scene }: { scene: StepScene }) {
  const last = scene.panels[scene.panels.length - 1];
  if (!last) return null;
  return (
    <View style={styles.tile} accessible accessibilityRole="image" accessibilityLabel={sceneLabel(scene)}>
      <Ic name={STEP_ACTION_ICON[last.action]} size={28} />
      <Text center style={styles.tileText}>{[...new Set(scene.panels.map((x) => STEP_ACTION_LABEL[x.action]))].join(", ")}</Text>
    </View>
  );
}

const unit = (u: "h" | "m" | "s", n: number | string) => (u === "h" ? t("{n}시간", { n }) : u === "m" ? t("{n}분", { n }) : t("{n}초", { n }));

/** 불 세기 · 온도 · 시간 · 다 된 모습 — 글에 있는 것만 */
export function StepFacts({ scene, korean }: { scene: StepScene; korean: boolean }) {
  const items: { icon: IconKey; text: string }[] = [];
  if (scene.heat) items.push({ icon: "flame", text: scene.heat === 1 ? t("약한 불") : scene.heat === 2 ? t("중간 불") : t("센 불") });
  if (scene.temperature) items.push({ icon: "thermometer", text: scene.temperature });
  if (scene.time) items.push({ icon: "clock", text: unit(scene.time.unit, scene.time.to ? `${scene.time.from}~${scene.time.to}` : scene.time.from) });
  if (korean && scene.until) items.push({ icon: "eye", text: scene.until });
  if (!items.length) return null;
  return (
    <View style={styles.facts}>
      {items.map((x) => (
        <View key={x.icon} style={styles.fact} accessible accessibilityLabel={x.text}>
          <Ic name={x.icon} size={16} />
          <Text variant="body" color={color.cookText} style={{ flexShrink: 1, lineHeight: 20 }}>{x.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { width: "100%", minHeight: 176, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, borderRadius: 22, backgroundColor: "#fff5d9", paddingHorizontal: 12, paddingVertical: 20 },
  part: { flexShrink: 1, maxWidth: 200, alignItems: "center", gap: 12 },
  tile: { width: 86, minHeight: 96, alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 14, backgroundColor: "#fff5d9", paddingHorizontal: 6, paddingVertical: 10 },
  tileText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17, letterSpacing: -0.3 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fact: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: color.cookLine, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 },
});
