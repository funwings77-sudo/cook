import { Fragment } from "react";
import { STEP_ACTION_ICON, STEP_ACTION_LABEL, ingredientIcon, t, type IconKey, type StepScene } from "@sotdam/shared";
import { Ic } from "./Icons";

const sceneLabel = (scene: StepScene) => t("단계 그림: {list}", { list: scene.panels.map((x) => STEP_ACTION_LABEL[x.action]).join(" → ") });

/**
 * 단계 그림(DESIGN §21·§28): 단계 사진이 없을 때 "이 단계에서 할 일"을 옅은 노랑 판 위 선 아이콘으로 보여 준다.
 * 할 일이 하나면 재료 → 할 일, 여러 개면 하는 순서대로(최대 3개). 무엇을 그릴지는 packages/shared/stepScene 이 단계 글에서 고른다.
 */
export function StepScenePanels({ scene, className = "" }: { scene: StepScene; className?: string }) {
  const many = scene.panels.length > 1;
  const food = many ? undefined : (scene.panels[0]?.foods[0] ?? scene.panels[0]?.carry[0]);
  return (
    <span role="img" aria-label={sceneLabel(scene)}
      className={`step-scene flex min-h-[176px] w-full items-center justify-center rounded-[22px] px-3 py-5 text-[16px] font-semibold text-cook-text ${many ? "gap-3 max-[359px]:gap-1.5" : "gap-4"} ${className}`}>
      {many ? scene.panels.map((x, i) => (
        <Fragment key={i}>
          {i > 0 && <Ic name="arrowRight" size={22} exact className="max-[359px]:hidden" />}
          <span aria-hidden className="flex min-w-0 max-w-[120px] flex-col items-center gap-3 text-center leading-[21px]">
            <Ic name={STEP_ACTION_ICON[x.action]} size={scene.panels.length === 3 ? 42 : 52} exact />{STEP_ACTION_LABEL[x.action]}
          </span>
        </Fragment>
      )) : (
        <span aria-hidden className="flex flex-col items-center gap-3 text-center">
          <span className="flex items-center gap-4">
            {food && <><Ic name={ingredientIcon(food.name)} size={42} exact /><Ic name="arrowRight" size={26} exact /></>}
            <Ic name={STEP_ACTION_ICON[scene.panels[0]?.action ?? "PREP"]} size={66} exact />
          </span>
          {scene.panels[0] && STEP_ACTION_LABEL[scene.panels[0].action]}
        </span>
      )}
    </span>
  );
}

/** 조리 순서 카드 왼쪽의 작은 칸: 마지막 할 일 아이콘 + 할 일 이름 */
export function StepSceneTile({ scene }: { scene: StepScene }) {
  const last = scene.panels[scene.panels.length - 1];
  if (!last) return null;
  return (
    <span role="img" aria-label={sceneLabel(scene)}
      className="step-scene flex min-h-24 w-[86px] shrink-0 flex-col items-center justify-center gap-[7px] rounded-[14px] px-1.5 py-2.5 text-center text-[13px] font-semibold leading-[17px] [overflow-wrap:anywhere]">
      <Ic name={STEP_ACTION_ICON[last.action]} size={28} exact />
      <span aria-hidden>{[...new Set(scene.panels.map((x) => STEP_ACTION_LABEL[x.action]))].join(", ")}</span>
    </span>
  );
}

const unit = (u: "h" | "m" | "s", n: number | string) => (u === "h" ? t("{n}시간", { n }) : u === "m" ? t("{n}분", { n }) : t("{n}초", { n }));
export const heatLabel = (h: 1 | 2 | 3) => (h === 1 ? t("약한 불") : h === 2 ? t("중간 불") : t("센 불"));

/** 불 세기 · 온도 · 시간 · 다 된 모습("양파가 투명해질 때까지") — 글에 있는 것만 */
export function StepFacts({ scene, korean, className = "" }: { scene: StepScene; korean: boolean; className?: string }) {
  const items = [
    scene.heat && { icon: "flame", text: heatLabel(scene.heat) },
    scene.temperature && { icon: "thermometer", text: scene.temperature },
    scene.time && { icon: "clock", text: unit(scene.time.unit, scene.time.to ? `${scene.time.from}~${scene.time.to}` : scene.time.from) },
    korean && scene.until && { icon: "eye", text: scene.until },
  ].filter(Boolean) as { icon: IconKey; text: string }[];
  if (!items.length) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label={t("불, 시간")}>
      {items.map((x) => (
        <li key={x.icon} className="flex min-h-[42px] items-center gap-[7px] rounded-[14px] border border-cook-line px-[14px] py-1.5 text-[15px] font-medium">
          <Ic name={x.icon} size={16} exact />{x.text}
        </li>
      ))}
    </ul>
  );
}
