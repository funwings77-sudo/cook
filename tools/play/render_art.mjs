// 놀이 그림(packages/shared/src/games/art.ts 의 SVG)을 앱용 PNG 로 만든다.
// 크롬을 `--headless=new --remote-debugging-port=9333` 으로 띄운 뒤: node tools/play/render_art.mjs 9333
import { mkdirSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
registerHooks({ resolve: (s, c, n) => { try { return n(s, c); } catch (e) { if (s.startsWith(".")) return n(`${s}.ts`, c); throw e; } } });
const { GAME_ART } = await import("../../packages/shared/src/games/art.ts");
const port = process.argv[2] ?? "9333", OUT = "apps/mobile/assets/play";
mkdirSync(OUT, { recursive: true });
const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result ?? m); };
const cmd = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await cmd("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
const rows = [];
for (const [i, [name, { box, svg }]] of Object.entries(GAME_ART).entries()) {
  const [, , w, h] = box.split(" ").map(Number), k = w <= 48 ? 5 : w <= 120 ? 4 : 3, W = w * k, H = h * k;
  await cmd("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await cmd("Runtime.evaluate", { expression: `document.documentElement.innerHTML=${JSON.stringify(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${W}" height="${H}" viewBox="${box}">${svg}</svg></body>`)}` });
  const { data } = await cmd("Page.captureScreenshot", { format: "webp", quality: 92, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
  writeFileSync(`${OUT}/a${i}.webp`, Buffer.from(data, "base64"));
  rows.push(`  "${name}": require("../../../assets/play/a${i}.webp"),`);
}
writeFileSync("apps/mobile/src/features/play/art.ts", `/* eslint-disable @typescript-eslint/no-require-imports */\n// tools/play/render_art.mjs 가 만든 파일 — 손으로 고치지 않는다\nexport const GAME_PNG: Record<string, number> = {\n${rows.join("\n")}\n};\n`);
await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`);
console.log(`그림 ${rows.length}`); process.exit(0);
