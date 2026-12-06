// 번역 조각(JSON: { "한국어": "번역" })을 packages/shared/src/i18n/messages/<언어>.ts 에 합친다.
// 사용: node tools/i18n/merge.mjs <언어> <조각.json> [<조각.json> …]
//  - 기존 번역은 남기고 새 조각으로 덮어쓴다. keys.json 에 없는 열쇠는 버린다.
//  - 자리표시({n} 등)가 원문과 다르면 그 줄은 버리고 알린다(한국어로 보이게 됨).
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const [lang, ...parts] = process.argv.slice(2);
if (!lang || !parts.length) { console.error("usage: merge.mjs <lang> <part.json>..."); process.exit(1); }
const keys = new Set(JSON.parse(readFileSync(join(root, "packages/shared/src/i18n/keys.json"), "utf8")));
const file = join(root, `packages/shared/src/i18n/messages/${lang}.ts`);

const have = {};
for (const m of readFileSync(file, "utf8").matchAll(/^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*"),?\s*$/gm)) {
  try { have[JSON.parse(m[1])] = JSON.parse(m[2]); } catch { /* */ }
}
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
let added = 0, badPh = 0, unknown = 0;
for (const p of parts) {
  const obj = JSON.parse(readFileSync(p, "utf8"));
  for (const [k, v] of Object.entries(obj)) {
    if (!keys.has(k)) { unknown++; continue; }
    if (typeof v !== "string" || !v.trim()) continue;
    if (holes(k) !== holes(v)) { badPh++; console.log(`  placeholder mismatch: ${JSON.stringify(k)} -> ${JSON.stringify(v)}`); continue; }
    have[k] = v; added++;
  }
}
const lines = Object.keys(have).filter((k) => keys.has(k)).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(have[k])},`);
writeFileSync(file, `// 화면 글자 번역(${lang}). 열쇠 = 한국어 원문. tools/i18n/merge.mjs 가 만든다(손으로 고쳐도 됨)\nconst m: Record<string, string> = {\n${lines.join("\n")}\n};\nexport default m;\n`);
console.log(`${lang}: merged ${added} · total ${lines.length}/${keys.size} · placeholder mismatch ${badPh} · unknown ${unknown}`);
