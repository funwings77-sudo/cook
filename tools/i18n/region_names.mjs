// 나라 이름표 만들기: 안드로이드 앱(Hermes)에는 Intl.DisplayNames 가 없어 약자(PL)만 보인다 → 표를 앱에 싣는다.
// node tools/i18n/region_names.mjs → apps/mobile/src/lib/regionNames.json  (웹은 브라우저의 이름을 그대로 쓴다)
import { readFileSync, writeFileSync } from "node:fs";
const src = readFileSync("packages/shared/src/i18n.ts", "utf8");
const langs = [...src.matchAll(/\{ code: "(\w+)", name: "[^"]+", intl: "([\w-]+)"/g)].map((m) => [m[1], m[2]]);
const out = {};
for (const [code, intl] of langs) {
  const long = new Intl.DisplayNames([intl], { type: "region", fallback: "none" }), short = new Intl.DisplayNames([intl], { type: "region", style: "short", fallback: "none" });
  const row = (out[code] = {});
  for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
    const k = String.fromCharCode(a, b);
    if (/^(AA|Q[M-Z]|X[A-JL-Z]|ZZ|EU|EZ|UN)$/.test(k)) continue;
    const v = (["HK", "MO", "PS"].includes(k) ? short : long).of(k);
    if (v) row[k] = v;
  }
}
writeFileSync("apps/mobile/src/lib/regionNames.json", JSON.stringify(out) + "\n");
console.log(langs.length, Object.keys(out.ko).length, out.ko.PL, out.ja.PL, out.hi?.PL);
