import { STEP_ACTION_LABEL, cookAmount, t, type CookCard, type CookFood, type CookItem, type CookLine, type Ingredient, ingredientIcon } from "@sotdam/shared";
import { CheckIcon, Ic } from "@/components/Icons";

/** 요리하기 화면의 준비 · 단계 조각(DESIGN §22). 차례와 글은 packages/shared/cookPlan 이 만든다. */
export type NameOf = (index: number) => string | undefined;

export const cardTitle = (c: CookCard) => (c.kind === "GATHER" ? t("재료 재기") : c.kind === "PREP" ? t("재료 손질") : c.kind === "SEASON" ? (c.mix ? t("양념 만들기") : t("양념 재기"))
  : c.parts > 1 ? t("조리 {n}단계, {part}/{parts}", { n: c.stepIndex + 1, part: c.part + 1, parts: c.parts }) : t("조리 {n}단계", { n: c.stepIndex + 1 }));

/** 하는 차례 */
export function CookLines({ lines, title, className = "" }: { lines: CookLine[]; title?: string; className?: string }) {
  if (!lines.length) return null;
  return (
    <div className={className}>
      {title && <h2 className="mb-2.5 text-[17px] font-semibold leading-[25px] tracking-[-0.5px]">{title}</h2>}
      <ol className="space-y-2.5">
        {lines.map((l, i) => (
          <li key={l.key} className="flex gap-3 text-[16px] font-medium leading-[25px]">
            <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-cook-card text-[14px] font-semibold tabular-nums">{i + 1}</span>
            <span className="min-w-0 pt-px">{t(l.key, l.vars)}</span>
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
      {a.main && <span className={`font-semibold tabular-nums ${big ? "text-[16px]" : "text-[15px]"}`}>{a.main}</span>}
      {a.exact && <span className="ml-1.5 text-[14px] tabular-nums text-cook-muted">{a.exact}</span>}
      {a.how && <span className="block text-[14px] leading-snug text-cook-muted">{t(a.how)}</span>}
    </span>
  );
}

/** 이 단계에 쓰는 재료와 정확한 분량 */
export function CookFoods({ foods, ingredients, ratio, nameOf, className = "" }: { foods: CookFood[]; ingredients: Ingredient[]; ratio: number; nameOf?: NameOf; className?: string }) {
  if (!foods.length) return null;
  return (
    <div className={`rounded-[20px] bg-cook-card px-[18px] py-4 ${className}`}>
      <h2 className="text-[14px] font-medium leading-5 text-cook-muted">{t("이 단계에 쓰는 재료")}</h2>
      <ul className="mt-[9px] space-y-2.5">
        {foods.map((f) => (
          <li key={f.index} className="flex items-center gap-3">
            <span aria-hidden className="icon-tile !bg-white"><Ic name={ingredientIcon(f.name)} size={21} exact /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold leading-[22px]">{nameOf?.(f.index) ?? f.name}</span>
              {f.use === "READY"
                ? <span className="block text-[14px] leading-5 text-cook-muted">{t("앞에서 준비해 둔 것")}</span>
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
  return (
    <div className={`rounded-[20px] bg-cook-card px-[18px] py-4 ${className}`}>
      <h2 className="text-[14px] font-medium leading-5 text-cook-muted">{t("쓰는 도구")}</h2>
      <ul className="mt-[9px] flex flex-wrap gap-1.5">{tools.map((x) => <li key={x} className="inline-flex min-h-[30px] items-center rounded-[10px] bg-white px-[11px] text-[14px]">{t(x)}</li>)}</ul>
    </div>
  );
}

/** "2단계에서 만든 것"이 무엇인지 */
export function CookRefs({ refs, textOf, className = "" }: { refs: CookCard["refs"]; textOf: (step: number) => string | undefined; className?: string }) {
  if (!refs.length) return null;
  return (
    <ul className={`space-y-1.5 ${className}`}>
      {refs.map((x) => (
        <li key={x.step} className="rounded-[18px] border border-cook-line px-4 py-3 text-[15px] leading-[22px]">
          <b className="block text-[14px] font-medium leading-5 text-cook-muted">{t("조리 {n}단계에서 한 일", { n: x.step })}</b>{textOf(x.step) ?? x.text}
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
        <CookTools tools={card.tools} className="mt-[22px]" />
        {groups.map((g) => (
          <section key={g.title} className="mt-[22px]">
            <h2 className="text-[17px] font-semibold leading-[25px] tracking-[-0.5px]">{g.title}</h2>
            <ul className="mt-1 divide-y divide-cook-line border-b border-cook-line">
              {g.list.map((x) => {
                const on = checked.has(x.index);
                return (
                  <li key={x.index}>
                    <button type="button" aria-pressed={on} onClick={() => onCheck(x.index)} className="flex min-h-16 w-full items-center gap-[13px] py-2.5 text-left">
                      <span aria-hidden className="icon-tile"><Ic name={ingredientIcon(x.food.name)} size={21} exact /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-semibold leading-[22px]">{name(x)}</span>
                        <Amount ing={ingredients[x.index]} ratio={ratio} big />
                      </span>
                      <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] border-[1.5px] ${on ? "border-sd-stroke-brand bg-sd-brand-solid" : "border-[#b9b5ac]"}`}>{on && <CheckIcon size={11} />}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p className="mt-3.5 text-[14px] leading-5 text-cook-muted">{t("1컵 200ml, 1큰술 15ml, 1작은술 5ml")}</p>
      </>
    );
  }
  return (
    <>
      {card.mix && <CookLines lines={card.lines} className="mt-5" />}
      <ul className="mt-[22px] space-y-2">
        {card.items.map((x) => (
          <li key={x.index} className="card p-[15px]">
            <div className="flex items-center gap-[13px]">
              <span aria-hidden className="icon-tile"><Ic name={ingredientIcon(x.food.name)} size={21} exact /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold leading-[22px]">{name(x)}</span>
                <Amount ing={ingredients[x.index]} ratio={ratio} big />
              </span>
            </div>
            {x.now.length > 0 && <CookLines lines={x.now} title={t("지금 할 일")} className="mt-3.5 border-t border-cook-line pt-3.5" />}
            {x.later.length > 0 && !(card.mix) && (
              <div className="mt-3">
                <p className="text-[14px] font-medium leading-5 text-cook-muted">{t("요리할 때 할 일")}</p>
                <ul className="mt-1 space-y-1 text-[15px] leading-[22px]">
                  {x.later.map((u, i) => <li key={i}><b className="mr-1.5 tabular-nums">{t("조리 {n}단계", { n: u.step })}</b>{korean ? u.text : t(STEP_ACTION_LABEL[u.action])}</li>)}
                </ul>
              </div>
            )}
            {card.unused.includes(x.index) && <p className="mt-2 text-[14px] leading-5 text-cook-muted">{t("언제 넣는지 원래 조리법에 적혀 있지 않아요.")}</p>}
          </li>
        ))}
      </ul>
      {!card.mix && <CookLines lines={card.lines} title={card.lines.length ? t("이렇게 재요") : undefined} className="mt-5" />}
    </>
  );
}
