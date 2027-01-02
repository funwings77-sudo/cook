/** 오늘 뭐 먹지? · 사다리 타기의 후보 고르기(설계안 4.1 '문제 만드는 법') */
import type { Ctx, GameDish } from "./core";

/** 대진표에 넣을 want 개. 시간 → 나라 → 종류 → 주재료 차례로 조건을 푼다(알레르기는 서버가 이미 뺐고 절대 풀지 않는다) */
export function pickMenu(c: Ctx, want: number): GameDish[] {
  const all = c.sh(c.pool).map((d) => ({ d, w: d.weight ?? 0 })).sort((a, b) => b.w - a.w).map((x) => x.d);
  for (let free = 0; free <= 4; free++) {
    const out: GameDish[] = [], n = (f: (d: GameDish) => boolean) => out.filter(f).length;
    for (const d of all) {
      if (out.length >= want) break;
      if (!c.env.weekend && free < 1 && d.minutes > 40) continue;
      if (free < 2 && n((x) => x.country === d.country) >= 4) continue;
      if (free < 3 && d.kind && n((x) => x.kind === d.kind) >= 3) continue;
      if (free < 4 && d.hero && n((x) => x.hero === d.hero) >= 1) continue;
      out.push(d);
    }
    if (out.length >= want || free === 4) return out;
  }
  return [];
}
/** 첫 대결은 되도록 다른 종류끼리, 같은 종류 둘은 4강 전에 만나지 않게 늘어놓는다 */
export function bracket(list: GameDish[]): GameDish[] {
  const left = [...list], out: GameDish[] = [];
  while (left.length) {
    const a = left.shift()!;
    const j = left.findIndex((x) => x.kind !== a.kind);
    out.push(a);
    if (left.length) out.push(...left.splice(Math.max(0, j), 1));
  }
  return out;
}
