import { STEP_ACTION_LABEL, cookAmount, t, ingredientIcon, type CookCard, type CookFood, type CookItem, type CookLine, type Ingredient } from "@sotdam/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { color, fonts } from "./theme";
import { Ic } from "@/ui/Icon";

/** 요리하기 화면의 준비 · 단계 조각(DESIGN §22, 웹 components/CookCards 와 같은 내용). 차례와 글은 packages/shared/cookPlan 이 만든다. */
export type NameOf = (index: number) => string | undefined;

export const cardTitle = (c: CookCard) => (c.kind === "GATHER" ? t("재료 재기") : c.kind === "PREP" ? t("재료 손질") : c.kind === "SEASON" ? (c.mix ? t("양념 만들기") : t("양념 재기"))
  : c.parts > 1 ? t("조리 {n}단계, {part}/{parts}", { n: c.stepIndex + 1, part: c.part + 1, parts: c.parts }) : t("조리 {n}단계", { n: c.stepIndex + 1 }));

export function CookLines({ lines, title, boxed }: { lines: CookLine[]; title?: string; boxed?: boolean }) {
  if (!lines.length) return null;
  return (
    <View style={[{ gap: 10 }, boxed && styles.box]}>
      {title ? <Text variant="topTitle">{title}</Text> : null}
      {lines.map((l, i) => (
        <View key={l.key} style={styles.line} accessible>
          <View style={styles.num}><Text style={styles.numText}>{i + 1}</Text></View>
          <Text variant="body" color={color.cookText} style={{ flex: 1, fontSize: 16, lineHeight: 25, paddingTop: 1 }}>{t(l.key, l.vars)}</Text>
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
        <View key={f.index} style={styles.row} accessible>
          <View style={[styles.icon, { backgroundColor: "#ffffff" }]}><Ic name={ingredientIcon(f.name)} size={21} /></View>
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
  return (
    <View style={styles.card}>
      <Text variant="caption" color={color.cookMuted}>{t("쓰는 도구")}</Text>
      <View style={styles.tools}>{tools.map((x) => <View key={x} style={styles.toolTag}><Text variant="caption">{t(x)}</Text></View>)}</View>
    </View>
  );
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
            <Text variant="topTitle" accessibilityRole="header">{g.title}</Text>
            {g.list.map((x) => {
              const on = checked.has(x.index);
              return (
                <Pressable key={x.index} onPress={() => onCheck(x.index)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.pick}>
                  <View style={styles.icon}><Ic name={ingredientIcon(x.food.name)} size={21} /></View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyBold" color={color.cookText}>{name(x)}</Text>
                    <Amount ing={ingredients[x.index]} ratio={ratio} />
                  </View>
                  <View style={[styles.check, on && { backgroundColor: "#f7be2b", borderColor: "#f7be2b" }]}>{on ? <Ic name="check" size={12} /> : null}</View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <Text variant="caption" color={color.cookMuted}>{t("1컵 200ml, 1큰술 15ml, 1작은술 5ml")}</Text>
      </>
    );
  }
  return (
    <>
      {card.mix ? <CookLines lines={card.lines} /> : null}
      {card.items.map((x) => (
        <View key={x.index} style={styles.itemCard}>
          <View style={styles.row}>
            <View style={styles.icon}><Ic name={ingredientIcon(x.food.name)} size={21} /></View>
            <View style={{ flex: 1 }}>
              <Text variant="bodyBold">{name(x)}</Text>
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
  card: { backgroundColor: color.cookCard, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 16, gap: 10 },
  itemCard: { borderWidth: 1, borderColor: color.cookLine, borderRadius: 20, padding: 15, gap: 14 },
  box: { borderTopWidth: 1, borderTopColor: color.cookLine, paddingTop: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 13 },
  icon: { width: 46, height: 46, borderRadius: 14, backgroundColor: color.cookCard, alignItems: "center", justifyContent: "center" },
  line: { flexDirection: "row", gap: 12 },
  num: { width: 28, height: 28, borderRadius: 9, backgroundColor: color.cookCard, alignItems: "center", justifyContent: "center" },
  numText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  toolTag: { minHeight: 30, justifyContent: "center", borderRadius: 10, backgroundColor: "#ffffff", paddingHorizontal: 11 },
  ref: { borderWidth: 1, borderColor: color.cookLine, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12 },
  pick: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.cookLine },
  check: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: "#b9b5ac", alignItems: "center", justifyContent: "center" },
});
