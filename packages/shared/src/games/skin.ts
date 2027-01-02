import type { BoxStyle, TextStyle } from "./core";

/**
 * 놀이 명세(packages/shared/src/games)의 색을 "깔끔한 시안"(DESIGN §28) 색으로 바꿔 그린다. 규칙 · 배치는 그대로다.
 * 짙은 판은 옅은 회색 면, 나무 판은 회색 면, 판 위 흰 글자는 짙은 글자.
 */
const TONE: Record<string, string> = {
  "#1D1715": "#F7F6F4", "#3A302C": "#F7F6F4", "#FAF6EF": "#F7F6F4", "#F4EDE2": "#F7F6F4", "#CFE6EA": "#F7F6F4", "#FFF3D1": "#FFF5D9", "#F5B71E": "#F7BE2B",
  "#E6DCCB": "#ECEAE6", "#B3A187": "#CFCBC2", "#463A35": "#ECEAE6", "#574943": "#DAD7D0",
};
const INK: Record<string, string> = { "#FFFFFF": "#1B1A18", "#1F1810": "#1B1A18", "#402D00": "#1B1A18", "#6B5D4E": "#6E6B65", "#786B5D": "#6E6B65" };
export function skin<T extends BoxStyle | TextStyle>(s: T, button = false): T {
  const o = { ...s } as Record<string, unknown>, up = (v: unknown) => String(v).toUpperCase(), r = Number(o.borderRadius ?? 0);
  if (o.backgroundColor) {
    const c = up(o.backgroundColor);
    if (c === "#8A5A2B") o.backgroundColor = r >= 16 ? "#F7F6F4" : "#C9C5BC";
    else if (c === "#6D4319") o.backgroundColor = r >= 10 ? "#ECEAE6" : "#A19D94";
    else if (button && (c === "#F4EDE2" || c === "#1D1715")) { // 답 고르기 · 보조 단추: 흰 바탕 + 가는 선
      o.backgroundColor = "#FFFFFF";
      if (!o.borderColor || o.borderColor === "transparent") { o.borderColor = "#ECEAE6"; o.borderWidth = 1; }
    } else o.backgroundColor = TONE[c] ?? o.backgroundColor;
  }
  for (const k of Object.keys(o)) if (k.startsWith("border") && k.endsWith("Color")) o[k] = TONE[up(o[k])] ?? o[k];
  if (o.color) o.color = INK[up(o.color)] ?? o.color;
  if (button && r >= 26 && r < 40) o.borderRadius = 17;
  if (o.fontWeight === "700" || o.fontWeight === "800") o.fontWeight = "600";
  return o as T;
}
