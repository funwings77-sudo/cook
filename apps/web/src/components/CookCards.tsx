import { STEP_ACTION_LABEL, cookAmount, t, type CookCard, type CookFood, type CookItem, type CookLine, type Ingredient } from "@sotdam/shared";

/** 요리하기 화면의 준비 · 단계 조각(DESIGN §22). 차례와 글은 packages/shared/cookPlan 이 만든다. */
export type NameOf = (index: number) => string | undefined;

export const cardTitle = (c: CookCard) => (c.kind === "GATHER" ? t("재료 재기") : c.kind === "PREP" ? t("재료 손질") : c.kind === "SEASON" ? (c.mix ? t("양념 만들기") : t("양념 재기"))
  : c.parts > 1 ? t("조리 {n}단계 · {part}/{parts}", { n: c.stepIndex + 1, part: c.part + 1, parts: c.parts }) : t("조리 {n}단계", { n: c.stepIndex + 1 }));

/** 하는 차례 */
export function CookLines({ lines, title, className = "" }: { lines: CookLine[]; title?: string; className?: string }) {
  if (!lines.length) return null;
  return (
    <div className={className}>
      {title && <p className="mb-2 text-[15px] font-bold text-cook-muted">{title}</p>}
      <ol className="space-y-2.5">
        {lines.map((l, i) => (
          <li key={l.key} className="flex gap-3 text-[18px] font-semibold leading-snug">
            <span aria-hidden className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cook-line text-[14px] font-extrabold tabular-nums">{i + 1}</span>
            <span className="min-w-0">{t(l.key, l.vars)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Amount({ ing, ratio, big }: { ing: Ingredient; ratio: number; big?: boolean }) {
  const a = cookAmount(ing, ratio);
  return (
    <span className="block">
      {a.main && <span className={`font-extrabold tabular-nums ${big ? "text-[18px]" : "text-[16px]"}`}>{a.main}</span>}
      {a.exact && <span className="ml-1.5 text-[15px] font-semibold tabular-nums text-cook-muted">{a.exact}</span>}
      {a.how && <span className="block text-[14px] leading-snug text-cook-muted">{t(a.how)}</span>}
    </span>
  );
}

/** 이 단계에 쓰는 재료와 정확한 분량 */
export function CookFoods({ foods, ingredients, ratio, nameOf, className = "" }: { foods: CookFood[]; ingredients: Ingredient[]; ratio: number; nameOf?: NameOf; className?: string }) {
  if (!foods.length) return null;
  return (
    <div className={`rounded-[22px] bg-cook-card p-4 ${className}`}>
      <p className="text-[15px] font-bold text-cook-muted">{t("이 단계에 쓰는 재료")}</p>
      <ul className="mt-2 space-y-2">
        {foods.map((f) => (
          <li key={f.index} className="flex items-center gap-3 rounded-[14px] bg-white px-3 py-2.5">
            <span aria-hidden className="text-[28px] leading-none">{f.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold leading-snug">{nameOf?.(f.index) ?? f.name}</span>
              {f.use === "READY"
                ? <span className="block text-[15px] text-cook-muted">{t("앞에서 준비해 둔 것")}</span>
                : <Amount ing={ingredients[f.index]} ratio={ratio} />}
              {f.use === "SHARE" && <span className="block text-[14px] text-cook-muted">{t("요리 전체에 쓰는 양이에요. 나눠 넣어요.")}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CookTools({ tools, className = "" }: { tools: string[]; className?: string }) {
  if (!tools.length) return null;
  return <p className={`text-[16px] font-semibold ${className}`}><span className="text-cook-muted">{t("쓰는 도구")}</span> {tools.map((x) => t(x)).join(" · ")}</p>;
}

/** "2단계에서 만든 것"이 무엇인지 */
export function CookRefs({ refs, textOf, className = "" }: { refs: CookCard["refs"]; textOf: (step: number) => string | undefined; className?: string }) {
  if (!refs.length) return null;
  return (
    <ul className={`space-y-1.5 ${className}`}>
      {refs.map((x) => (
        <li key={x.step} className="rounded-[14px] border-2 border-cook-line px-3 py-2 text-[16px] leading-snug">
          <b className="block text-[14px] text-cook-muted">{t("조리 {n}단계에서 한 일", { n: x.step })}</b>{textOf(x.step) ?? x.text}
        </li>
      ))}
    </ul>
  );
}

/** 준비 화면: 재료 재기 · 재료 손질 · 양념 만들기 */
export function PlanCard({ card, ingredients, ratio, korean, nameOf, checked, onCheck }: {
  card: CookCard; ingredients: Ingredient[]; ratio: number; korean: boolean; nameOf?: NameOf; checked: Set<number>; onCheck: (i: number) => void;
}) {
  const name = (x: CookItem) => nameOf?.(x.index) ?? ingredients[x.index].name;
  if (card.kind === "GATHER") {
    const groups = [{ title: t("주재료"), list: card.items.filter((x) => !x.seasoning) }, { title: t("양념"), list: card.items.filter((x) => x.seasoning) }].filter((g) => g.list.length);
    return (
      <>
        <CookTools tools={card.tools} className="mt-3" />
        {groups.map((g) => (
          <section key={g.title} className="mt-6">
            <h2 className="text-[18px] font-extrabold">{g.title}</h2>
            <ul className="mt-2 divide-y-2 divide-cook-line border-y-2 border-cook-line">
              {g.list.map((x) => {
                const on = checked.has(x.index);
                return (
                  <li key={x.index}>
                    <button type="button" aria-pressed={on} onClick={() => onCheck(x.index)} className="flex min-h-16 w-full items-center gap-3 py-2.5 text-left">
                      <span aria-hidden className="text-[30px] leading-none">{x.food.emoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[18px] font-bold leading-snug">{name(x)}</span>
                        <Amount ing={ingredients[x.index]} ratio={ratio} big />
                      </span>
                      <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[17px] font-extrabold ${on ? "border-cook-text bg-cook-text text-cook-bg" : "border-cook-muted"}`}>{on ? "✓" : ""}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p className="mt-4 text-[15px] text-cook-muted">{t("1컵 200ml · 1큰술 15ml · 1작은술 5ml")}</p>
      </>
    );
  }
  return (
    <>
      {card.mix && <CookLines lines={card.lines} className="mt-5" />}
      <ul className="mt-5 space-y-3">
        {card.items.map((x) => (
          <li key={x.index} className="rounded-[22px] bg-cook-card p-4">
            <div className="flex items-center gap-3">
              <span aria-hidden className="text-[34px] leading-none">{x.food.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[20px] font-extrabold leading-snug">{name(x)}</span>
                <Amount ing={ingredients[x.index]} ratio={ratio} big />
              </span>
            </div>
            {x.now.length > 0 && <CookLines lines={x.now} title={t("지금 할 일")} className="mt-3 rounded-[14px] bg-white p-3" />}
            {x.later.length > 0 && !(card.mix) && (
              <div className="mt-3">
                <p className="text-[15px] font-bold text-cook-muted">{t("요리할 때 할 일")}</p>
                <ul className="mt-1 space-y-1 text-[16px] leading-snug">
                  {x.later.map((u, i) => <li key={i}><b className="mr-1.5 tabular-nums">{t("조리 {n}단계", { n: u.step })}</b>{korean ? u.text : t(STEP_ACTION_LABEL[u.action])}</li>)}
                </ul>
              </div>
            )}
            {card.unused.includes(x.index) && <p className="mt-2 text-[15px] text-cook-muted">{t("언제 넣는지 원래 조리법에 적혀 있지 않아요.")}</p>}
          </li>
        ))}
      </ul>
      {!card.mix && <CookLines lines={card.lines} title={card.lines.length ? t("이렇게 재요") : undefined} className="mt-5" />}
    </>
  );
}
