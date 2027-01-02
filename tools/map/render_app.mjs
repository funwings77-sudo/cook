// 앱 지도 그림 만들기(퍼블릭 도메인 Natural Earth → apps/web/public/map/world.json → 그림 조각).
// 크롬을 `--headless=new --remote-debugging-port=9333` 으로 띄운 뒤: node tools/map/render_app.mjs 9333
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const port = process.argv[2] ?? "9333", OUT = "apps/mobile/assets/map", U = 4, D = 10;
mkdirSync(OUT, { recursive: true });
const shapes = JSON.parse(readFileSync("apps/web/public/map/world.json", "utf8"));
const src = readFileSync("packages/shared/src/worldmap.ts", "utf8");
const pins = [...src.matchAll(/^ {2}([A-Z]+): \{ color: "(#\w+)", emoji: "[^"]+", path: "([^"]+)"/gm)];
// 조각 [왼쪽, 위, 너비, 높이] — 이음매가 보이지 않게 오른쪽 · 아래로 1만큼 겹친다
const tiles = [];
for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) tiles.push([`w${r}${c}`, c * 250, r * 235, 251, 236, U]);
tiles.push(["d_europe", 432, 48, 158, 112, D], ["d_east", 770, 120, 125, 100, D], ["d_south", 730, 200, 150, 110, D], ["d_carib", 225, 175, 115, 75, D]);
const tab = (await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json());
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result ?? m); };
const cmd = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const draw = async (html, w, h, file, format, quality) => {
  await cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await cmd("Runtime.evaluate", { expression: `document.documentElement.innerHTML=${JSON.stringify(`<body style="margin:0;background:transparent">${html}</body>`)}` });
  await cmd("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const { data } = await cmd("Page.captureScreenshot", { format, quality, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  writeFileSync(`${OUT}/${file}`, Buffer.from(data, "base64"));
};
const land = Object.values(shapes).map((d) => `<path d="${d}"/>`).join("");
for (const [n, x, y, w, h, u] of tiles) await draw(`<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${w * u}" height="${h * u}" viewBox="${x} ${y} ${w} ${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0c4a57"/><g fill="#ffcf82" stroke="#0c4a57" stroke-width="${u === U ? 0.4 : 0.18}" stroke-linejoin="round">${land}</g></svg>`, w * u, h * u, `${n}.webp`, "webp", 86);
for (const [, k, color, path] of pins) await draw(`<svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="96" height="96" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="${color}" stroke="#fff" stroke-width="2"/><path d="${path}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`, 96, 96, `pin_${k}.png`, "png");
await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`);
console.log(`조각 ${tiles.length} · 핀 ${pins.length}`); process.exit(0);
