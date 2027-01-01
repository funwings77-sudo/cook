import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTINENT_CODES, continentOf, groupByContinent, parseCountries, wholeContinent } from "../src/continentCodes.ts";

// 2027-01-01 운영 사이트에 레시피가 있는 157개 나라
const LIVE = "KR PL US BR ES FR IT ID JP IR CN DE VN TR HU NL NG IN SE IL GB MX RU DK GR TH LB NO PT UA RO BE AT MA PE TW AZ FI CH CZ CA BG CL EG PH CO DZ ET AR TN CI GT AU MY LT VE IE ZA LY RS RW HK UZ GM JM MD GE SK YE CU LR AL CM PK ZM UG BD AM KZ PR CY GH SY BA EC IQ MT SN PS SR TZ BY CR PF TT UY LK LV MQ TD BO DO KE MM MW NP NZ PY AF AO CD HR KG MK ML RE SD SG AE CF EE HN IS KH LA MN NI SI SO SV TJ ZW JO KW MG MZ OM PA SA TG BT CV GI LU ME MV TM XK BF CG GL GN GP HT IM MC NC".split(" ");

test("나라마다 대륙은 하나 · 레시피가 있는 나라는 모두 여섯 대륙에 들어간다", () => {
  const all = Object.values(CONTINENT_CODES).flatMap((v) => v.split(" "));
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every((c) => /^[A-Z]{2}$/.test(c)));
  assert.equal(LIVE.length, 157);
  assert.deepEqual(LIVE.filter((c) => continentOf(c) === "OTHER"), []);
  const g = groupByContinent(LIVE);
  assert.deepEqual(g.map((x) => x.key), ["ASIA", "EUROPE", "AFRICA", "NORTH_AMERICA", "SOUTH_AMERICA", "OCEANIA"]);
  assert.equal(g.reduce((n, x) => n + x.countries.length, 0), 157);
  assert.equal(g[0].countries[0], "KR"); // 많은 순 그대로
});

test("나라를 모르는 레시피는 기타로", () => {
  assert.deepEqual(groupByContinent(["KR", "ZZ"]).at(-1), { key: "OTHER", countries: ["ZZ"] });
});

test("고른 나라 읽기와 대륙 전체", () => {
  assert.deepEqual(parseCountries("kr, JP,,KR"), ["KR", "JP"]);
  assert.deepEqual(parseCountries(null), []);
  const all = ["KR", "JP", "FR", "AU"];
  assert.equal(wholeContinent(["JP", "KR"], all), "ASIA");
  assert.equal(wholeContinent(["KR", "FR"], all), null);
  assert.equal(wholeContinent(["AU"], all), null); // 나라 하나면 나라 이름으로
});
