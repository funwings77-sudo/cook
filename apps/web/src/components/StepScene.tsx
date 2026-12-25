import { STEP_ACTION_LABEL, sceneSpots, sceneSvg, t, type StepScene } from "@sotdam/shared";

/**
 * 단계 그림(DESIGN §21): 단계 사진이 없을 때 완성 사진 대신 "이 단계에서 할 일"을 칸 그림으로 보여 준다.
 * 칸은 하는 순서대로 왼쪽 → 오른쪽(최대 3칸). 그림은 packages/shared/stepScene 이 단계 글에서 고른다.
 */
export function StepScenePanels({ scene, className = "" }: { scene: StepScene; className?: string }) {
  const many = scene.panels.length > 1;
  return (
    <span role="img" aria-label={t("단계 그림: {list}", { list: scene.panels.map((x) => STEP_ACTION_LABEL[x.action]).join(" → ") })}
      className={`flex w-full gap-1.5 ${className}`}>
      {scene.panels.map((x, i) => (
        <span key={i} aria-hidden className="step-scene flex min-w-0 flex-1 flex-col items-center rounded-[18px] px-1 pb-3 pt-2">
          <span className="scene-art relative block aspect-square w-full" style={{ maxWidth: many ? 220 : 230 }}>
            <span className="block h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: sceneSvg(x.art, scene.heat ?? 2) }} />
            {sceneSpots(x).map((s, k) => (
              <span key={k} className="absolute select-none leading-none" style={{ left: `${s.x}%`, top: `${s.y}%`, fontSize: `${s.size * 0.8}cqw`, transform: "translate(-50%,-50%)" }}>{s.emoji}</span>
            ))}
          </span>
          <span className={`mt-1 flex items-center justify-center gap-1.5 text-center font-extrabold leading-tight text-cook-text ${scene.panels.length === 3 ? "text-[15px]" : "text-[18px]"}`}>
            {many && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sd-brand-solid text-[14px] tabular-nums text-sd-fg-on-brand">{i + 1}</span>}
            {STEP_ACTION_LABEL[x.action]}
          </span>
        </span>
      ))}
    </span>
  );
}

const unit = (u: "h" | "m" | "s", n: number | string) => (u === "h" ? t("{n}시간", { n }) : u === "m" ? t("{n}분", { n }) : t("{n}초", { n }));
export const heatLabel = (h: 1 | 2 | 3) => (h === 1 ? t("약한 불") : h === 2 ? t("중간 불") : t("센 불"));

/** 불 세기 · 온도 · 시간 · 다 된 모습("양파가 투명해질 때까지") — 글에 있는 것만 */
export function StepFacts({ scene, korean, className = "" }: { scene: StepScene; korean: boolean; className?: string }) {
  const items = [
    scene.heat && { icon: "🔥".repeat(scene.heat), text: heatLabel(scene.heat) },
    scene.temperature && { icon: "🌡️", text: scene.temperature },
    scene.time && { icon: "⏱️", text: unit(scene.time.unit, scene.time.to ? `${scene.time.from}~${scene.time.to}` : scene.time.from) },
    korean && scene.until && { icon: "👀", text: scene.until },
  ].filter(Boolean) as { icon: string; text: string }[];
  if (!items.length) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label={t("불 · 시간")}>
      {items.map((x) => (
        <li key={x.icon} className="flex min-h-10 items-center gap-1.5 rounded-[14px] border-2 border-cook-line px-3 py-1 text-[17px] font-bold">
          <span aria-hidden>{x.icon}</span>{x.text}
        </li>
      ))}
    </ul>
  );
}
