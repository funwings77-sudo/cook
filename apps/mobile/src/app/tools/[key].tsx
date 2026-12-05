import { useMemo, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  abvFromGravity, bakersFormula, brinePercent, bulkFermentHours, changeHydration, HOUSEHOLD_ML, hydrationEasy, hydrometerCorrection,
  multiStageBrew, nutrientSchedule, potentialAbv, saltForBrine, scaleFormula, starterFeed, sugarBreak, sugarDropRatio, sugarForAbv, toGrams,
  waterTempForDDT,
} from "@sotdam/shared";
import { TOOLS, type ToolKey } from "@/features/tools";
import { DoughPreset, MashPh, Priming, StyleTable, Sulfite, Water } from "@/features/ToolsV4";
import { useIsAdult } from "@/lib/session";
import { IconButton, SecondaryButton } from "@/ui/Button";
import { Checklist } from "@/ui/Checklist";
import { Chip } from "@/ui/Chip";
import { Field, NumField, num } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Screen } from "@/ui/Screen";
import { EmptyState } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** 계산기 한 개. 공식은 모두 @sotdam/shared calc(웹과 같은 공식). */
export default function Tool() {
  const { key } = useLocalSearchParams<{ key: ToolKey }>();
  const adult = useIsAdult();
  const t = TOOLS.find((x) => x.key === key);
  if (!t) return <Screen back title="도구"><EmptyState title="없는 도구예요" /></Screen>;
  if (t.adult && !adult) {
    return (
      <Screen back title="도구" headline={{ soft: "계산 도구", strong: t.title }}>
        <EmptyState icon="wine-outline" title="성인만 쓸 수 있는 계산기예요" action={<SecondaryButton label="성인 확인하기" onPress={() => router.push("/adult-verify")} />} />
      </Screen>
    );
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen back title="도구" headline={{ soft: "계산 도구", strong: t.title }} subtitle={t.sub}>
        <Calc k={t.key} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Calc({ k }: { k: ToolKey }) {
  switch (k) {
    case "bakers":
      return <Bakers />;
    case "scale":
      return <Scale />;
    case "hydration":
      return <Hydration />;
    case "ddt":
      return <Ddt />;
    case "bulk":
      return <Bulk />;
    case "starter":
      return <Starter />;
    case "brine":
      return <Brine />;
    case "units":
      return <Units />;
    case "abv":
      return <Abv />;
    case "hydrometer":
      return <Hydrometer />;
    case "sugar":
      return <Sugar />;
    case "break":
      return <Break />;
    case "nutrient":
      return <Nutrient />;
    case "makgeolli":
      return <Makgeolli />;
    case "dough":
      return <DoughPreset />;
    case "styles":
      return <StyleTable />;
    case "water":
      return <Water />;
    case "mashph":
      return <MashPh />;
    case "sulfite":
      return <Sulfite />;
    case "priming":
      return <Priming />;
  }
}

// ───────── 공용 ─────────
function Two({ children }: { children: ReactNode }) {
  return <View style={styles.two}>{children}</View>;
}
function Col({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}
function Est() {
  const p = usePalette();
  return (
    <Text variant="caption" color={p.muted}>
      계산값은 추정이에요. 실제 상태를 보고 판단해 주세요.
    </Text>
  );
}
function Err({ text }: { text: string }) {
  const p = usePalette();
  return (
    <Text variant="body" color={p.muted} accessibilityRole="alert">
      {text}
    </Text>
  );
}
const safe = <T,>(f: () => T): T | Error => {
  try {
    return f();
  } catch (e) {
    return e instanceof Error ? e : new Error("계산할 수 없어요");
  }
};

type Row = { name: string; grams: string };
const DEFAULT_DOUGH: Row[] = [
  { name: "강력분", grams: "500" },
  { name: "물", grams: "350" },
  { name: "소금", grams: "10" },
  { name: "스타터", grams: "100" },
];
function Items({ rows, setRows }: { rows: Row[]; setRows: (r: Row[]) => void }) {
  return (
    <View style={{ gap: 8 }}>
      {rows.map((r, i) => (
        <View key={i} style={styles.itemRow}>
          <View style={{ flex: 1.4 }}>
            <Field value={r.name} onChangeText={(t) => setRows(rows.map((x, k) => (k === i ? { ...x, name: t } : x)))} placeholder="재료" accessibilityLabel={`${i + 1}번째 재료`} />
          </View>
          <View style={{ flex: 1 }}>
            <Field value={r.grams} onChangeText={(t) => setRows(rows.map((x, k) => (k === i ? { ...x, grams: t.replace(/[^0-9.]/g, "") } : x)))} placeholder="g" keyboardType="decimal-pad" accessibilityLabel={`${i + 1}번째 재료 그램`} />
          </View>
          <IconButton icon="close" label={`${i + 1}번째 재료 빼기`} onPress={() => setRows(rows.filter((_, k) => k !== i))} />
        </View>
      ))}
      <SecondaryButton label="재료 더하기" icon="add" onPress={() => setRows([...rows, { name: "", grams: "" }])} />
    </View>
  );
}
const toItems = (rows: Row[]) => rows.filter((r) => r.name.trim() && num(r.grams)).map((r) => ({ name: r.name.trim(), grams: num(r.grams)! }));
function ItemsResult({ title, summary, items }: { title: string; summary?: string; items: { name: string; grams: number; pct?: number }[] }) {
  const p = usePalette();
  return (
    <ResultCard title={title} summary={summary}>
      {items.map((x) => (
        <View key={x.name} style={styles.kv}>
          <Text variant="body" style={{ flex: 1 }}>
            {x.name}
          </Text>
          <Text variant="bodyBold">{x.grams}g</Text>
          {x.pct !== undefined ? (
            <Text variant="caption" color={p.muted} style={{ width: 64, textAlign: "right" }}>
              {x.pct}%
            </Text>
          ) : null}
        </View>
      ))}
    </ResultCard>
  );
}

// ───────── 빵 ─────────
function Bakers() {
  const [rows, setRows] = useState<Row[]>(DEFAULT_DOUGH);
  const f = useMemo(() => bakersFormula(toItems(rows)), [rows]);
  return (
    <>
      <Items rows={rows} setRows={setRows} />
      {f ? (
        <ItemsResult title={`수화율 ${f.hydrationPct}%`} summary={`밀가루 ${f.flourG}g = 100% · 반죽 ${f.totalG}g · ${hydrationEasy(f.hydrationPct)}`} items={f.lines} />
      ) : (
        <Err text="밀가루(강력분·중력분·통밀 등)를 한 줄 이상 넣어 주세요." />
      )}
      <Est />
    </>
  );
}
function Scale() {
  const [rows, setRows] = useState<Row[]>(DEFAULT_DOUGH);
  const [by, setBy] = useState<"dough" | "flour">("dough");
  const [target, setTarget] = useState("1000");
  const items = toItems(rows);
  const out = num(target) ? scaleFormula(items, by === "dough" ? { doughG: num(target) } : { flourG: num(target) }) : null;
  return (
    <>
      <Items rows={rows} setRows={setRows} />
      <View style={styles.wrap}>
        <Chip label="반죽 총량으로" selected={by === "dough"} onPress={() => setBy("dough")} />
        <Chip label="밀가루 양으로" selected={by === "flour"} onPress={() => setBy("flour")} />
      </View>
      <NumField label={by === "dough" ? "원하는 반죽 총량(g)" : "원하는 밀가루 양(g)"} value={target} onChange={setTarget} />
      {out && items.length ? <ItemsResult title="바꾼 양" items={out} /> : null}
    </>
  );
}
function Hydration() {
  const [rows, setRows] = useState<Row[]>(DEFAULT_DOUGH);
  const [pct, setPct] = useState("75");
  const items = toItems(rows);
  const before = bakersFormula(items);
  const after = num(pct) !== undefined ? changeHydration(items, num(pct)!) : items;
  const f2 = bakersFormula(after);
  return (
    <>
      <Items rows={rows} setRows={setRows} />
      <NumField label="새 수화율(%)" value={pct} onChange={setPct} hint={before ? `지금 수화율 ${before.hydrationPct}%` : undefined} />
      {f2 ? <ItemsResult title={`수화율 ${f2.hydrationPct}%`} summary={hydrationEasy(f2.hydrationPct)} items={after} /> : <Err text="밀가루와 물을 넣어 주세요." />}
    </>
  );
}
function Ddt() {
  const [ddt, setDdt] = useState("24");
  const [room, setRoom] = useState("22");
  const [flour, setFlour] = useState("21");
  const [mixer, setMixer] = useState(false);
  const [pre, setPre] = useState("");
  const v = num(ddt) !== undefined && num(room) !== undefined && num(flour) !== undefined ? waterTempForDDT(num(ddt)!, num(room)!, num(flour)!, mixer ? 11 : 2, num(pre)) : null;
  return (
    <>
      <NumField label="원하는 반죽 온도(℃)" value={ddt} onChange={setDdt} />
      <Two>
        <Col>
          <NumField label="실내 온도(℃)" value={room} onChange={setRoom} />
        </Col>
        <Col>
          <NumField label="밀가루 온도(℃)" value={flour} onChange={setFlour} />
        </Col>
      </Two>
      <NumField label="스타터 온도(℃, 안 써도 돼요)" value={pre} onChange={setPre} />
      <View style={styles.wrap}>
        <Chip label="손반죽" selected={!mixer} onPress={() => setMixer(false)} />
        <Chip label="반죽기" selected={mixer} onPress={() => setMixer(true)} />
      </View>
      {v !== null ? <ResultCard title={`물 온도 ${v}℃`} summary={v < 2 ? "얼음물을 섞어 맞춰요." : v > 45 ? "너무 뜨거워요. 반죽 온도를 낮춰 볼까요?" : "이 온도의 물을 넣으면 원하는 반죽 온도에 가까워요."} /> : null}
      <Est />
    </>
  );
}
function Bulk() {
  const [temp, setTemp] = useState("24");
  const [starter, setStarter] = useState("20");
  const r = num(temp) !== undefined ? bulkFermentHours(num(temp)!, num(starter) ?? 20) : null;
  return (
    <>
      <Two>
        <Col>
          <NumField label="반죽 온도(℃)" value={temp} onChange={setTemp} />
        </Col>
        <Col>
          <NumField label="스타터 비율(%)" value={starter} onChange={setStarter} />
        </Col>
      </Two>
      {r ? <ResultCard title={`약 ${r.hours}시간`} summary={`${r.low}~${r.high}시간 사이. 부피가 50~75% 늘고 표면에 기포가 보이면 끝이에요.`} /> : null}
      <Est />
    </>
  );
}
function Starter() {
  const [keep, setKeep] = useState("50");
  const [ratio, setRatio] = useState<[number, number, number]>([1, 1, 1]);
  const r = starterFeed(num(keep) ?? 0, ratio);
  return (
    <>
      <NumField label="남길 스타터(g)" value={keep} onChange={setKeep} />
      <View style={styles.wrap}>
        {([[1, 1, 1], [1, 2, 2], [1, 5, 5]] as [number, number, number][]).map((x) => (
          <Chip key={x.join()} label={x.join(" : ")} selected={ratio.join() === x.join()} onPress={() => setRatio(x)} />
        ))}
      </View>
      <ResultCard title={`가루 ${r.flourG}g · 물 ${r.waterG}g`} summary={`스타터 ${r.starterG}g에 섞어요. 비율이 클수록 천천히 올라와요.`} />
    </>
  );
}

// ───────── 발효 ─────────
function Brine() {
  const [salt, setSalt] = useState("100");
  const [water, setWater] = useState("1000");
  const [pct, setPct] = useState("10");
  const s = num(salt), w = num(water);
  return (
    <>
      <Two>
        <Col>
          <NumField label="소금(g)" value={salt} onChange={setSalt} />
        </Col>
        <Col>
          <NumField label="물(g)" value={water} onChange={setWater} />
        </Col>
      </Two>
      {s !== undefined && w ? <ResultCard title={`농도 ${brinePercent(s, w)}%`} summary="배추 절임은 보통 10~15%, 물김치는 2~3%예요." /> : null}
      <NumField label="원하는 농도(%)" value={pct} onChange={setPct} />
      {w && num(pct) !== undefined && num(pct)! < 100 ? <ResultCard title={`소금 ${saltForBrine(w, num(pct)!)}g`} summary={`물 ${w}g에 넣으면 ${pct}%예요.`} /> : null}
    </>
  );
}
const UNITS = Object.keys(HOUSEHOLD_ML);
function Units() {
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("컵");
  const [density, setDensity] = useState("1");
  const g = num(amount) !== undefined ? toGrams(num(amount)!, unit, undefined, num(density) ?? 1) : null;
  return (
    <>
      <NumField label="양" value={amount} onChange={setAmount} />
      <View style={styles.wrap}>
        {UNITS.map((u) => (
          <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} />
        ))}
      </View>
      <View style={styles.wrap}>
        {[
          ["물·우유", "1"],
          ["밀가루", "0.55"],
          ["설탕", "0.85"],
          ["기름", "0.92"],
          ["꿀", "1.4"],
        ].map(([l, d]) => (
          <Chip key={l} label={l} selected={density === d} onPress={() => setDensity(d)} />
        ))}
      </View>
      {g !== null ? <ResultCard title={`약 ${g}g`} summary={`한국 기준 1컵 200ml · 큰술 15ml · 작은술 5ml (${HOUSEHOLD_ML[unit]}ml × 밀도 ${density})`} /> : null}
      <Est />
    </>
  );
}

// ───────── 술(성인) ─────────
function Abv() {
  const [og, setOg] = useState("1.080");
  const [fg, setFg] = useState("1.010");
  const r = num(og) && num(fg) ? safe(() => abvFromGravity(num(og)!, num(fg)!)) : null;
  return (
    <>
      <Two>
        <Col>
          <NumField label="처음 비중(OG)" value={og} onChange={setOg} />
        </Col>
        <Col>
          <NumField label="지금 비중(FG)" value={fg} onChange={setFg} />
        </Col>
      </Two>
      {r instanceof Error ? (
        <Err text={r.message} />
      ) : r !== null ? (
        <ResultCard title={`약 ${r}%`} summary={`단맛이 ${Math.round(sugarDropRatio(num(og)!, num(fg)!) * 100)}%쯤 줄었어요.`} />
      ) : null}
      <Est />
    </>
  );
}
function Hydrometer() {
  const [sg, setSg] = useState("1.050");
  const [c, setC] = useState("28");
  const [cal, setCal] = useState("20");
  const r = num(sg) && num(c) !== undefined ? hydrometerCorrection(num(sg)!, num(c)!, num(cal) ?? 20) : null;
  return (
    <>
      <NumField label="잰 비중" value={sg} onChange={setSg} />
      <Two>
        <Col>
          <NumField label="술 온도(℃)" value={c} onChange={setC} />
        </Col>
        <Col>
          <NumField label="비중계 기준(℃)" value={cal} onChange={setCal} />
        </Col>
      </Two>
      {r ? <ResultCard title={`바로잡은 비중 ${r.toFixed(4)}`} summary="비중계는 기준 온도에서 정확해요. 온도가 다르면 이 값으로 기록해요." /> : null}
    </>
  );
}
function Sugar() {
  const [sugar, setSugar] = useState("1000");
  const [vol, setVol] = useState("5");
  const [target, setTarget] = useState("12");
  const [exist, setExist] = useState("");
  const v = num(vol);
  return (
    <>
      <Two>
        <Col>
          <NumField label="넣는 당(g)" value={sugar} onChange={setSugar} />
        </Col>
        <Col>
          <NumField label="전체 양(L)" value={vol} onChange={setVol} />
        </Col>
      </Two>
      {v && num(sugar) !== undefined ? <ResultCard title={`잠재 도수 약 ${potentialAbv(num(sugar)!, v)}%`} summary="당이 모두 발효됐을 때의 도수예요." /> : null}
      <Two>
        <Col>
          <NumField label="목표 도수(%)" value={target} onChange={setTarget} />
        </Col>
        <Col>
          <NumField label="재료에 든 당(g)" value={exist} onChange={setExist} />
        </Col>
      </Two>
      {v && num(target) !== undefined ? <ResultCard title={`당 ${sugarForAbv(num(target)!, v, num(exist) ?? 0)}g 더 넣어요`} summary={`${vol}L로 ${target}%를 만들 때`} /> : null}
      <Est />
    </>
  );
}
function Break() {
  const [og, setOg] = useState("1.100");
  const [cur, setCur] = useState("1.070");
  const [fg, setFg] = useState("1.000");
  const r = num(og) && num(cur) ? sugarBreak(num(og)!, num(cur)!, num(fg) ?? 1) : null;
  return (
    <>
      <Two>
        <Col>
          <NumField label="처음 비중" value={og} onChange={setOg} />
        </Col>
        <Col>
          <NumField label="지금 비중" value={cur} onChange={setCur} />
        </Col>
      </Two>
      <NumField label="기대 최종 비중" value={fg} onChange={setFg} />
      {r ? <ResultCard title={r.reached ? "1/3 지점을 지났어요" : "아직이에요"} summary={`1/3 지점은 비중 ${r.breakAt}예요.${r.reached ? " 영양제를 나눠 넣었다면 이제 그만 넣어요." : ""}`} /> : null}
    </>
  );
}
function Nutrient() {
  const [og, setOg] = useState("1.100");
  const [vol, setVol] = useState("5");
  const [need, setNeed] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const r = num(og) && num(vol) ? nutrientSchedule(num(og)!, num(vol)!, need) : null;
  return (
    <>
      <Two>
        <Col>
          <NumField label="처음 비중" value={og} onChange={setOg} />
        </Col>
        <Col>
          <NumField label="양(L)" value={vol} onChange={setVol} />
        </Col>
      </Two>
      <View style={styles.wrap}>
        {(
          [
            ["LOW", "적게"],
            ["MEDIUM", "보통"],
            ["HIGH", "많이"],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} label={`효모 요구 ${l}`} selected={need === k} onPress={() => setNeed(k)} />
        ))}
      </View>
      {r ? (
        <ResultCard title={`모두 ${r.totalG}g, 4번 나눠요`} summary="제품 설명서의 최대 용량을 넘지 않게 해요.">
          <Checklist items={r.additions.map((a, i) => ({ key: String(i), title: `${a.grams}g`, sub: a.at, state: "upcoming" as const }))} />
        </ResultCard>
      ) : null}
      <Est />
    </>
  );
}
function Makgeolli() {
  const p = usePalette();
  const [rice, setRice] = useState("2000");
  const [stages, setStages] = useState<1 | 2 | 3>(1);
  const [nuruk, setNuruk] = useState("10");
  const [water, setWater] = useState("120");
  const r = num(rice) ? multiStageBrew(num(rice)!, stages, num(nuruk) ?? 10, num(water) ?? 120) : null;
  return (
    <>
      <View style={[styles.notice, glass(p)]}>
        <Text variant="caption" color={p.muted}>
          집에서 마실 술만 다뤄요. 증류는 다루지 않고, 팔려면 주류 제조면허가 필요해요.
        </Text>
      </View>
      <NumField label="쌀 전체(g)" value={rice} onChange={setRice} />
      <View style={styles.wrap}>
        <Chip label="단양주" selected={stages === 1} onPress={() => setStages(1)} />
        <Chip label="이양주" selected={stages === 2} onPress={() => setStages(2)} />
        <Chip label="삼양주" selected={stages === 3} onPress={() => setStages(3)} />
      </View>
      <Two>
        <Col>
          <NumField label="누룩(쌀의 %)" value={nuruk} onChange={setNuruk} />
        </Col>
        <Col>
          <NumField label="물(쌀의 %)" value={water} onChange={setWater} />
        </Col>
      </Two>
      {r ? (
        <ResultCard title={`물 모두 ${r.totalWaterG}g · ${r.strainDay}일째 거르기`}>
          <Checklist
            items={r.steps.map((s, i) => ({
              key: String(i),
              title: `${s.name}: 쌀 ${s.riceG}g · 물 ${s.waterG}g${s.nurukG ? ` · 누룩 ${s.nurukG}g` : ""}`,
              sub: s.day === 0 ? "첫날" : `${s.day}일째`,
              state: "upcoming" as const,
            }))}
          />
        </ResultCard>
      ) : null}
      <Est />
    </>
  );
}

const styles = StyleSheet.create({
  two: { flexDirection: "row", gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  kv: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  notice: { borderWidth: 1, borderRadius: radius.small, padding: 12 },
});
