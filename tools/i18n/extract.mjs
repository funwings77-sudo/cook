// 코드에서 번역할 글자를 모은다: t("…") · t('…') · t(`…`)(${} 없이) 와 localized({ … }) 안의 문자열 값.
// 결과: packages/shared/src/i18n/keys.json (정렬된 배열). 사용: node tools/i18n/extract.mjs [--check]
//  --check: 언어별 messages/<언어>.ts 에 빠진 열쇠 수를 보여 준다.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dirs = ["apps/web/src", "apps/mobile/src", "apps/console/src", "packages/shared/src"].map((d) => join(root, d));
const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (n === "node_modules" || n === "messages" || n.startsWith(".")) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(tsx?|mjs)$/.test(n) && !n.endsWith(".d.ts")) files.push(p);
  }
};
dirs.forEach((d) => { try { walk(d); } catch { /* 없는 폴더 */ } });

const BS = String.fromCharCode(92); // 역슬래시
const unescape = (s) => {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === BS && i + 1 < s.length) {
      const c = s[++i];
      out += c === "n" ? "\n" : c === "t" ? "\t" : c;
    } else out += s[i];
  }
  return out;
};

// 문자열 하나 읽기: src[i]가 따옴표일 때 끝 위치와 내용
function readString(src, i) {
  const q = src[i];
  let j = i + 1;
  while (j < src.length && src[j] !== q) {
    if (src[j] === BS) j++;
    else if (q !== "`" && src[j] === "\n") return null;
    else if (q === "`" && src[j] === "$" && src[j + 1] === "{") return { end: j, raw: null, template: true };
    j++;
  }
  return { end: j, raw: src.slice(i + 1, j), template: false };
}

const keys = new Set();
const bad = [];
const isWord = (c) => !!c && /[\w$.]/.test(c);
for (const f of files) {
  const src = readFileSync(f, "utf8");
  // t("…") · tk("…") 호출
  for (let i = src.indexOf("t("); i !== -1; i = src.indexOf("t(", i + 2)) {
    const isTk = src[i - 1] === "k" && !isWord(src[i - 2]);
    if (!isTk && isWord(src[i - 1])) continue;
    let j = i + 2;
    while (/\s/.test(src[j] ?? "")) j++;
    if (!`"'\``.includes(src[j] ?? "x")) continue;
    const s = readString(src, j);
    if (!s) continue;
    if (s.template) { bad.push(`${f.slice(root.length + 1)}: t(\`…\${}…\`)`); continue; }
    const k = unescape(s.raw);
    if (/[가-힣]/.test(k)) keys.add(k);
  }
  // localized({ ... }) 블록 안의 "…" 값
  let i = 0;
  while ((i = src.indexOf("localized(", i)) !== -1) {
    if (isWord(src[i - 1])) { i += 10; continue; }
    let depth = 0, j = i + 9;
    for (; j < src.length; j++) {
      if (src[j] === "(") depth++;
      else if (src[j] === ")") { depth--; if (depth === 0) break; }
    }
    const block = src.slice(i, j);
    for (let k = 0; k < block.length; k++) {
      if (block[k] !== '"') continue;
      const s = readString(block, k);
      if (!s) continue;
      const v = unescape(s.raw ?? "");
      // 값만(열쇠 뒤 ':' 다음에 오는 문자열)
      const before = block.slice(0, k).trimEnd();
      if (before.endsWith(":") && /[가-힣]/.test(v)) keys.add(v);
      k = s.end;
    }
    i = j;
  }
}
const sorted = [...keys].sort();
writeFileSync(join(root, "packages/shared/src/i18n/keys.json"), JSON.stringify(sorted, null, 1) + "\n");
console.log(`files ${files.length} · keys ${sorted.length}`);
if (bad.length) console.log(`template t() — 고쳐야 함(${bad.length}):\n  ${bad.slice(0, 40).join("\n  ")}`);

if (process.argv.includes("--check")) {
  const langs = ["en", "ja", "zh", "es", "fr", "it", "de", "pt", "ru", "tr", "th"];
  for (const l of langs) {
    const p = join(root, `packages/shared/src/i18n/messages/${l}.ts`);
    const txt = readFileSync(p, "utf8");
    const have = new Set();
    for (const m of txt.matchAll(/^\s*("(?:[^"\\]|\\.)*")\s*:/gm)) { try { have.add(JSON.parse(m[1])); } catch { /* */ } }
    const missing = sorted.filter((k) => !have.has(k));
    console.log(`${l}: ${have.size} have · ${missing.length} missing`);
  }
}
