import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { doughPreset, FERMENT_STYLES, localized, mashPh, primingSugar, sulfiteDose, t, tk, waterAdjust, type BatchKind, type Minerals } from "@sotdam/shared";
import { batchKindLabel } from "@/lib/labels";
import { useIsAdult } from "@/lib/session";
import { ALCOHOL_BATCH_KINDS } from "@/lib/v4labels";
import { TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { NumField, num } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

/** v4 계산기: 공식은 @sotdam/shared calc(웹과 같은 공식). 결과는 모두 추정. */

function Est() {
  const p = usePalette();
  return (
    <Text variant="caption" color={p.muted}>
      {t("계산값은 추정이에요. 실제 상태를 보고 판단해 주세요.")}
    </Text>
  );
}
function Formula({ children }: { children: ReactNode }) {
  const p = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <TextButton label={open ? t("공식 닫기") : t("자세히 보기 (공식)")} onPress={() => setOpen(!open)} />
      {open ? <View style={[styles.notice, glass(p)]}>{children}</View> : null}
    </View>
  );
}
function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.kv}>
      <Text variant="body" style={{ flex: 1 }}>
        {k}
      </Text>
      <Text variant="bodyBold">{v}</Text>
    </View>
  );
}
function Two({ children }: { children: ReactNode }) {
  return <View style={styles.two}>{children}</View>;
}
function Col({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}

// ───────── 반죽 프리셋 ─────────
const DOUGHS = [
  ["PIZZA", tk("피자")],
  ["BAGEL", tk("베이글")],
  ["BAGUETTE", tk("바게트")],
  ["SHOKUPAN", tk("우유 식빵")],
] as const;
export function DoughPreset() {
  const p = usePalette();
  const [kind, setKind] = useState<(typeof DOUGHS)[number][0]>("PIZZA");
  const [flour, setFlour] = useState("500");
  const f = num(flour);
  const rows = f && f > 0 ? doughPreset(kind, f) : [];
  const total = rows.reduce((n, r) => n + r.grams, 0);
  return (
    <>
      <View style={styles.wrap}>
        {DOUGHS.map(([k, l]) => (
          <Chip key={k} label={t(l)} selected={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>
      <NumField label={t("밀가루(g)")} value={flour} onChange={setFlour} />
      {rows.length ? (
        <ResultCard title={t("반죽 전체 약 {g}g", { g: Math.round(total) })} summary={t("가정용 오븐 기준의 일반적인 배합이에요.")}>
          {rows.map((r) => (
            <Line key={r.name} k={t(r.name)} v={`${r.grams}g`} />
          ))}
        </ResultCard>
      ) : null}
      <Formula>
        <Text variant="caption" color={p.muted}>
          {t("베이커스 퍼센트: 밀가루를 100으로 두고 각 재료 비율 × 밀가루 무게 ÷ 100. 밀가루마다 물 흡수가 달라 물은 조금씩 조절해요.")}
        </Text>
      </Formula>
      <Est />
    </>
  );
}

// ───────── 물 미네랄 조정 ─────────
const ION: [keyof Minerals, string][] = [
  ["ca", tk("칼슘")],
  ["mg", tk("마그네슘")],
  ["na", tk("나트륨")],
  ["so4", tk("황산염")],
  ["cl", tk("염화물")],
  ["hco3", tk("탄산수소염")],
];
const SALT_LABEL = localized({ gypsum: "석고(황산칼슘)", calciumChloride: "염화칼슘", epsom: "황산마그네슘", tableSalt: "소금(염화나트륨)", bakingSoda: "베이킹소다" } as const);
type MinForm = Record<keyof Minerals, string>;
const parseMin = (m: MinForm): Minerals | null => {
  const out = {} as Minerals;
  for (const [k] of ION) {
    const v = num(m[k]);
    if (v === undefined || v < 0) return null;
    out[k] = v;
  }
  return out;
};
export function Water() {
  const p = usePalette();
  const [src, setSrc] = useState<MinForm>({ ca: "20", mg: "5", na: "10", so4: "15", cl: "15", hco3: "50" });
  const [tgt, setTgt] = useState<MinForm>({ ca: "80", mg: "10", na: "20", so4: "120", cl: "60", hco3: "50" });
  const [vol, setVol] = useState("20");
  const s = parseMin(src), tg = parseMin(tgt), v = num(vol);
  const res = s && tg && v && v > 0 ? waterAdjust(s, tg, v) : null;
  const grid = (title: string, m: MinForm, set: (m: MinForm) => void) => (
    <View style={[styles.notice, { borderColor: p.line, gap: 8 }]}>
      <Text variant="bodyBold">{title}</Text>
      {[0, 2, 4].map((i) => (
        <Two key={i}>
          {ION.slice(i, i + 2).map(([k, l]) => (
            <Col key={k}>
              <NumField label={t(l)} value={m[k]} onChange={(x) => set({ ...m, [k]: x })} />
            </Col>
          ))}
        </Two>
      ))}
    </View>
  );
  return (
    <>
      <Text variant="body" color={p.muted}>
        {t("넣기만 할 수 있고 뺄 수는 없어요. 수돗물 성분은 지역 수도사업소가 공개하는 수질 정보를 보면 돼요.")}
      </Text>
      {grid(t("지금 물(ppm)"), src, setSrc)}
      {grid(t("원하는 물(ppm)"), tgt, setTgt)}
      <NumField label={t("물 양(L)")} value={vol} onChange={setVol} />
      {res ? (
        <ResultCard title={t("넣을 것 ({v}L 기준)", { v })} summary={t("넣은 뒤 예상(ppm): {list}", { list: ION.map(([k, l]) => `${t(l)} ${res.result[k]}`).join(" · ") })}>
          {(Object.keys(SALT_LABEL) as (keyof typeof SALT_LABEL)[]).map((k) => (
            <Line key={k} k={SALT_LABEL[k]} v={`${res.saltsG[k]}g`} />
          ))}
        </ResultCard>
      ) : null}
      <Formula>
        <Text variant="caption" color={p.muted}>
          {t("각 염을 물 1L에 1g 녹였을 때 늘어나는 이온 양(분자량 비율)으로 셈해요. 순서: 베이킹소다 → 황산마그네슘 → 소금 → 석고·염화칼슘, 칼슘이 모자라면 황산염·염화물 비율에 맞춰 채워요.")}
        </Text>
      </Formula>
      <Est />
    </>
  );
}

// ───────── 당화 pH 추정 ─────────
export function MashPh() {
  const p = usePalette();
  const [alk, setAlk] = useState("50");
  const [ebc, setEbc] = useState("10");
  const [kg, setKg] = useState("5");
  const [l, setL] = useState("15");
  const a = num(alk), e = num(ebc), k = num(kg), w = num(l);
  const ph = a !== undefined && e !== undefined && k && w ? mashPh(a, e, k, w) : null;
  return (
    <>
      <Two>
        <Col>
          <NumField label={t("물 알칼리도(ppm)")} value={alk} onChange={setAlk} />
        </Col>
        <Col>
          <NumField label={t("몰트 평균 색(EBC)")} value={ebc} onChange={setEbc} />
        </Col>
      </Two>
      <Two>
        <Col>
          <NumField label={t("몰트(kg)")} value={kg} onChange={setKg} />
        </Col>
        <Col>
          <NumField label={t("당화 물(L)")} value={l} onChange={setL} />
        </Col>
      </Two>
      {ph !== null ? (
        <ResultCard
          title={t("당화 pH 약 {ph} (추정)", { ph: ph.toFixed(2) })}
          summary={ph < 5.2 ? t("조금 낮아 보여요. 진한 몰트를 줄이거나 알칼리도를 올려 봐요.") : ph > 5.6 ? t("조금 높아 보여요. 알칼리도가 낮은 물을 섞어 봐요.") : t("알맞은 범위로 보여요.")}
        />
      ) : null}
      <Formula>
        <Text variant="caption" color={p.muted}>
          {t("pH ≈ 5.75 − 0.0065 × 몰트 평균 색(EBC) + 0.003 × 알칼리도(ppm) × (물 L ÷ 몰트 kg ÷ 3). 단순한 근사라 4.5~6.5 사이로 잘라 보여 줘요. 보통 5.2~5.6이 알맞다고 봐요.")}
        </Text>
      </Formula>
      <Text variant="caption" color={p.muted}>
        {t("실제 값은 pH 측정지나 측정기로 확인해요.")}
      </Text>
    </>
  );
}

// ───────── 아황산 투입량 ─────────
export function Sulfite() {
  const p = usePalette();
  const [vol, setVol] = useState("20");
  const [ppm, setPpm] = useState("30");
  const v = num(vol), x = num(ppm);
  const res = v && x !== undefined ? sulfiteDose(v, x) : null;
  return (
    <>
      <Two>
        <Col>
          <NumField label={t("술 양(L)")} value={vol} onChange={setVol} />
        </Col>
        <Col>
          <NumField label={t("목표 유리 SO₂(ppm)")} value={ppm} onChange={setPpm} />
        </Col>
      </Two>
      {res ? <ResultCard title={t("메타중아황산칼륨 {g}g", { g: res.kmetaG })} summary={t("아주 적은 양이라 0.01g 저울을 써요.")} /> : null}
      <Text variant="caption" color={p.muted}>
        {t("아황산은 알레르기를 일으킬 수 있어요(식약처 알레르기 표시 대상). 나눠 줄 때는 알려 주세요.")}
      </Text>
      <Formula>
        <Text variant="caption" color={p.muted}>
          {t("g = 술 양(L) × 목표 유리 SO₂(ppm) ÷ 1000 ÷ 0.576. 메타중아황산칼륨 무게의 57.6%가 SO₂예요. 산도(pH)가 높을수록 더 많이 필요해요.")}
        </Text>
      </Formula>
      <Est />
    </>
  );
}

// ───────── 병입 탄산 설탕 ─────────
export function Priming() {
  const p = usePalette();
  const [vol, setVol] = useState("19");
  const [temp, setTemp] = useState("20");
  const [co2, setCo2] = useState("2.4");
  const v = num(vol), tc = num(temp), c = num(co2);
  const res = v && tc !== undefined && c ? primingSugar(v, tc, c) : null;
  return (
    <>
      <NumField label={t("술 양(L)")} value={vol} onChange={setVol} />
      <Two>
        <Col>
          <NumField label={t("술 온도(℃)")} value={temp} onChange={setTemp} />
        </Col>
        <Col>
          <NumField label={t("목표 탄산(부피)")} value={co2} onChange={setCo2} />
        </Col>
      </Two>
      {res ? <ResultCard title={t("백설탕 {g}g", { g: res.sugarG })} summary={t("끓여 식힌 물에 녹여 고르게 섞어요. 두꺼운 병을 써요.")} /> : null}
      {c !== undefined && c > 3.5 ? (
        <View style={[styles.notice, { borderColor: p.tomato }]} accessibilityRole="alert">
          <Text variant="bodyBold">{t("3.5부피가 넘으면 일반 병이 터질 수 있어요. 압력에 견디는 병을 써요.")}</Text>
        </View>
      ) : null}
      <Formula>
        <Text variant="caption" color={p.muted}>
          {t("이미 녹아 있는 CO₂(부피) ≈ 3.0378 − 0.050062·℉ + 0.00026555·℉². 설탕(g) ≈ (목표 − 남은 CO₂) × 술 양(L) × 3.84. 보통 에일 1.5~2.0, 일반 맥주 2.2~2.7, 밀맥주·사이더 2.8~3.3부피예요.")}
        </Text>
      </Formula>
      <Est />
    </>
  );
}

// ───────── 스타일표(솥담 자체 기준) ─────────
export function StyleTable() {
  const p = usePalette();
  const adult = useIsAdult();
  const allowed = FERMENT_STYLES.filter((s) => adult || !ALCOHOL_BATCH_KINDS.includes(s.kind));
  const kinds = [...new Set(allowed.map((s) => s.kind))];
  const [kind, setKind] = useState<BatchKind | null>(null);
  const rows = allowed.filter((s) => !kind || s.kind === kind);
  const g = (r: [number, number]) => (r[1] === 0 ? "—" : `${r[0].toFixed(3)}–${r[1].toFixed(3)}`);
  return (
    <>
      <Text variant="body" color={p.muted}>
        {t("솥담이 직접 정리한 대략의 범위예요(추정). 어떤 심사 기관·단체의 기준도 아니에요. 발효 병 화면에서 스타일을 고르면 내 기록과 비교해 줘요.")}
      </Text>
      <View style={styles.wrap}>
        <Chip label={t("모두")} selected={kind === null} onPress={() => setKind(null)} />
        {kinds.map((k) => (
          <Chip key={k} label={batchKindLabel[k]} selected={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>
      <View style={{ gap: 10 }}>
        {rows.map((s) => (
          <View key={s.code} style={[styles.notice, { borderColor: p.line, gap: 4 }]}>
            <Text variant="bodyBold">{t(s.name)}</Text>
            <Text variant="caption" color={p.muted}>
              {batchKindLabel[s.kind]} · {t(s.description)}
            </Text>
            {s.og[1] !== 0 ? (
              <>
                <Line k={t("처음 비중")} v={g(s.og)} />
                <Line k={t("마지막 비중")} v={g(s.fg)} />
                <Line k={t("도수")} v={s.abv[1] === 0 ? "—" : `${s.abv[0]}–${s.abv[1]}%`} />
              </>
            ) : null}
          </View>
        ))}
      </View>
      {!adult ? (
        <Text variant="caption" color={p.muted}>
          {t("술 스타일은 성인 확인을 한 사람에게만 보여요.")}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  two: { flexDirection: "row", gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kv: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  notice: { borderWidth: 1, borderRadius: radius.small, padding: 12 },
});
