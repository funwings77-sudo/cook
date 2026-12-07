// 사진을 가로 480px 이하 webp 로 바꾼다(apps/web 의 sharp 를 빌려 쓴다 — 먼저 apps/web 에서 npm ci).
// node tools/import/to_webp.mjs <원본 폴더> <출력 폴더>   (표준 입력: 원본 파일 이름 한 줄에 하나)
// 출력이 원본보다 새것이면 건너뛴다. 결과: "converted N · unchanged M · failed K"
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "..", "..", "apps", "web", "package.json"));
const sharp = require("sharp");
const [, , rawDir, outDir] = process.argv;
const names = fs.readFileSync(0, "utf8").split(/\r?\n/).filter(Boolean);
let converted = 0, unchanged = 0;
const failed = [];
for (const n of names) {
  const src = path.join(rawDir, n), dst = path.join(outDir, n + ".webp");
  if (fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) { unchanged++; continue; }
  try {
    const buf = await sharp(src).rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 70, effort: 6 }).toBuffer();
    fs.writeFileSync(dst, buf);
    converted++;
  } catch (e) {
    failed.push(n + ": " + String(e.message).slice(0, 60));
  }
}
console.log(`converted ${converted} · unchanged ${unchanged} · failed ${failed.length}`, failed.slice(0, 10).join(" | "));
