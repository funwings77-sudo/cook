// 농진청 레시피 사진 원본(tools/import/extra/rda_img_raw/NNNN.jpg) → WebP(가로 720px, 품질 72)
// node tools/import/webp_rda_photos.mjs   (sharp 는 apps/web 의 것을 빌려 쓴다)
import { createRequire } from "node:module";
import { readdirSync, mkdirSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const sharp = createRequire(join(root, "apps", "web", "package.json"))("sharp");
const RAW = join(here, "extra", "rda_img_raw");
const OUT = join(root, "apps", "api", "src", "main", "resources", "static", "seed", "public", "rda");
mkdirSync(OUT, { recursive: true });

let made = 0, kept = 0, bad = 0, bytes = 0;
for (const f of readdirSync(RAW).filter((x) => /^\d{4}\.jpg$/.test(x)).sort()) {
  const dst = join(OUT, f.replace(".jpg", ".webp"));
  if (existsSync(dst) && statSync(dst).mtimeMs >= statSync(join(RAW, f)).mtimeMs) { kept++; bytes += statSync(dst).size; continue; }
  try {
    await sharp(join(RAW, f)).rotate().resize({ width: 720, withoutEnlargement: true }).webp({ quality: 72 }).toFile(dst);
    made++; bytes += statSync(dst).size;
  } catch (e) {
    bad++; console.log("bad", f, String(e).slice(0, 80));
  }
}
console.log(`webp made ${made} · kept ${kept} · bad ${bad} · total ${(bytes / 1024 / 1024).toFixed(1)}MB`);
