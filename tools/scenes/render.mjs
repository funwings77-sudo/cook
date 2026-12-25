// 단계 그림(packages/shared/src/stepScene.ts)을 앱에 넣을 이미지로 만든다 — 앱에는 SVG 를 그리는 네이티브 패키지가 없다.
// 사용: node --experimental-strip-types tools/scenes/render.mjs   (apps/web 의 sharp 를 빌려 쓴다)
// 결과: apps/mobile/assets/scenes/*.webp · apps/mobile/src/ui/sceneImages.ts. 그림을 고치면 다시 돌린다.
import "./resolve-ts.mjs";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sharp = createRequire(join(root, "apps", "web", "package.json"))("sharp");
const { SCENE_ARTS, HEATED_ARTS, sceneSvg } = await import("../../packages/shared/src/stepScene.ts");
const out = join(root, "apps", "mobile", "assets", "scenes");
mkdirSync(out, { recursive: true });
const rows = [];
let bytes = 0;
for (const art of SCENE_ARTS) for (const heat of HEATED_ARTS.includes(art) ? [1, 2, 3] : [0]) {
  const name = heat ? `${art}-${heat}` : art;
  const buf = await sharp(Buffer.from(sceneSvg(art, heat || 2)), { density: 200 }).resize(480, 480).webp({ quality: 88, effort: 6 }).toBuffer();
  writeFileSync(join(out, name + ".webp"), buf);
  bytes += buf.length;
  rows.push(`  "${name}": require("../../assets/scenes/${name}.webp"),`);
}
writeFileSync(join(root, "apps", "mobile", "src", "ui", "sceneImages.ts"),
  `// tools/scenes/render.mjs 가 만든다(손으로 고치지 않는다)\n/* eslint-disable @typescript-eslint/no-require-imports */\nexport const sceneImages: Record<string, number> = {\n${rows.join("\n")}\n};\n`);
console.log(`${rows.length} images · ${Math.round(bytes / 1024)} KB`);
