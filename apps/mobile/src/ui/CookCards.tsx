import { STEP_ACTION_LABEL, cookAmount, t, type CookCard, type CookFood, type CookItem, type CookLine, type Ingredient } from "@sotdam/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { color, radius } from "./theme";

/** 요리하기 화면의 준비 · 단계 조각(DESIGN §22, 웹 components/CookCards 와 같은 내용). 차례와 글은 packages/shared/cookPlan 이 만든다. */
export type NameOf = (index: number) => string | undefined;

export const cardTitle = (c: CookCard) => (c.kind === "GATHER" ? t("재료 재기") : c.kind === "PREP" ? t("재료 손질") : c.kind === "SEASON" ? (c.mix ? t("양념 만들기") : t("양념 재기"))
  : c.parts > 1 ? t("조리 {n}단계 · {part}/{parts}", { n: c.stepIndex + 1, part: c.part + 1, parts: c.parts }) : t("조리 {n}단계", { n: c.stepIndex + 1 }));

export function CookLines({ lines, title, boxed }: { lines: CookLine[]; title?: string; boxed?: boolean }) {
  if (!lines.length) return null;
  return (
    <View style={[{ gap: 10 }, boxed && styles.box]}>
      {title ? <Text variant="caption" color={color.cookMuted}>{title}</Text> : null}
      {lines.map((l, i) => (
        <View key={l.key} style={styles.line} accessible>
          <View style={styles.num}><Text style={styles.numText}>{i + 1}</Text></View>
          <Text variant="bodyBold" color={color.cookText} style={{ flex: 1 }}>{t(l.key, l.vars)}</Text>
        </View>
      ))}
    </View>
  );
}

function Amount({ ing, ratio }: { ing: Ingredient; ratio: number }) {
  const a = cookAmount(ing, ratio);
  return (
    <>
      {a.main || a.exact ? (
        <Text variant="bodyBold" color={color.cookText}>
          {a.main}{a.exact ? <Text variant="caption" color={color.cookMuted}>{a.main ? "  " : ""}{a.exact}</Text> : null}
        </Text>
      ) : null}
      {a.how ? <Text variant="caption" color={color.cookMuted}>{t(a.how)}</Text> : null}
    </>
  );
}

export function CookFoods({ foods, ingredients, ratio, nameOf }: { foods: CookFood[]; ingredients: Ingredient[]; ratio: number; nameOf?: NameOf }) {
  if (!foods.length) return null;
  return (
    <View style={styles.card}>
      <Text variant="caption" color={color.cookMuted}>{t("이 단계에 쓰는 재료")}</Text>
      {foods.map((f) => (
        <View key={f.index} style={[styles.box, styles.row]} accessible>
          <Text style={styles.emoji}>{f.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text variant="bodyBold" color={color.cookText}>{nameOf?.(f.index) ?? f.name}</Text>
            {f.use === "READY" ? <Text variant="caption" color={color.cookMuted}>{t("앞에서 준비해 둔 것")}</Text> : <Amount ing={ingredients[f.index]} ratio={ratio} />}
            {f.use === "SHARE" ? <Text variant="caption" color={color.cookMuted}>{t("요리 전체에 쓰는 양이에요. 나눠 넣어요.")}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

export function CookTools({ tools }: { tools: string[] }) {
  if (!tools.length) return null;
  return <Text variant="bodyBold" color={color.cookText}><Text variant="bodyBold" color={color.cookMuted}>{t("쓰는 도구")}</Text> {tools.map((x) => t(x)).join(" · ")}</Text>;
}

export function CookRefs({ refs, textOf }: { refs: CookCard["refs"]; textOf: (step: number) => string | undefined }) {
  if (!refs.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {refs.map((x) => (
        <View key={x.step} style={styles.ref} accessible>
          <Text variant="caption" color={color.cookMuted}>{t("조리 {n}단계에서 한 일", { n: x.step })}</Text>
          <Text variant="body" color={color.cookText}>{textOf(x.step) ?? x.text}</Text>
        </View>
      ))}
    </View>
  );
}

export function PlanCard({ card, ingredients, ratio, korean, nameOf, checked, onCheck }: {
  card: CookCard; ingredients: Ingredient[]; ratio: number; korean: boolean; nameOf?: NameOf; checked: Set<number>; onCheck: (i: number) => void;
}) {
  const name = (x: CookItem) => nameOf?.(x.index) ?? ingredients[x.index].name;
  if (card.kind === "GATHER") {
    const groups = [{ title: t("주재료"), list: card.items.filter((x) => !x.seasoning) }, { title: t("양념"), list: card.items.filter((x) => x.seasoning) }].filter((g) => g.list.length);
    return (
      <>
        <CookTools tools={card.tools} />
        {groups.map((g) => (
          <View key={g.title}>
            <Text variant="h2" color={color.cookText} accessibilityRole="header">{g.title}</Text>
            {g.list.map((x) => {
              const on = checked.has(x.index);
              return (
                <Pressable key={x.index} onPress={() => onCheck(x.index)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.pick}>
                  <Text style={styles.emoji}>{x.food.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyBold" color={color.cookText}>{name(x)}</Text>
                    <Amount ing={ingredients[x.index]} ratio={ratio} />
                  </View>
                  <View style={[styles.check, on && { backgroundColor: color.cookText, borderColor: color.cookText }]}>{on ? <Text style={{ color: color.cookBg, fontSize: 16, lineHeight: 22 }}>✓</Text> : null}</View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Text variant="caption" color={color.cookMuted}>{t("1컵 200ml · 1큰술 15ml · 1작은술 5ml")}</Text>
      </>
    );
  }
  return (
    <>
      {card.mix ? <CookLines lines={card.lines} /> : null}
      {card.items.map((x) => (
        <View key={x.index} style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.emoji, { fontSize: 32, lineHeight: 42 }]}>{x.food.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text variant="h2" color={color.cookText}>{name(x)}</Text>
              <Amount ing={ingredients[x.index]} ratio={ratio} />
            </View>
          </View>
          {x.now.length ? <CookLines lines={x.now} title={t("지금 할 일")} boxed /> : null}
          {x.later.length && !card.mix ? (
            <View style={{ gap: 4 }}>
              <Text variant="caption" color={color.cookMuted}>{t("요리할 때 할 일")}</Text>
              {x.later.map((u, i) => (
                <Text key={i} variant="body" color={color.cookText}><Text variant="bodyBold" color={color.cookText}>{t("조리 {n}단계", { n: u.step })}</Text> {korean ? u.text : t(STEP_ACTION_LABEL[u.action])}</Text>
              ))}
            </View>
          ) : null}
          {card.unused.includes(x.index) ? <Text variant="caption" color={color.cookMuted}>{t("언제 넣는지 원래 조리법에 적혀 있지 않아요.")}</Text> : null}
        </View>
      ))}
      {!card.mix ? <CookLines lines={card.lines} title={card.lines.length ? t("이렇게 재요") : undefined} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.cookCard, borderRadius: radius.card, padding: 16, gap: 10 },
  box: { backgroundColor: "#ffffff", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  emoji: { fontSize: 26, lineHeight: 34 },
  line: { flexDirection: "row", gap: 10 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.cookLine, alignItems: "center", justifyContent: "center", marginTop: 1 },
  numText: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: color.cookText },
  ref: { borderWidth: 2, borderColor: color.cookLine, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  pick: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: color.cookLine },
  check: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: color.cookMuted, alignItems: "center", justifyContent: "center" },
});
