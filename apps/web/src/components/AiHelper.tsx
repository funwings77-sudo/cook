"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CookableRecipe, IngredientInfo, RecipeDetail } from "@sotdam/shared";
import { hasIntent, nutritionSourceLabel, stripIntentWords, t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind, errorMessage } from "@/lib/errors";
import { minutesText } from "@/lib/format";
import { Sheet } from "./Sheet";
import { Cover } from "./Cover";
import { CameraIcon, SendIcon, SparkleIcon } from "./Icons";

/**
 * AI 도우미 시트. 레시피 상세·요리 모드의 'AI에게 묻기'에서 연다(레시피 맥락이 있을 때). 그 밖에는 /ai 대화 화면.
 * 답은 이미 있는 데이터로 먼저 한다: 재료 사전(보관법·대체 재료), /ai/substitute(키가 없으면 규칙),
 * /pantry/cookable(지금 만들 수 있는 요리). 자유 질문은 낱말로 알아듣고, 모르면 솔직하게 말하고 커뮤니티로 안내한다.
 */
export type HelperTopic = "STORE" | "LEFTOVER" | "REHEAT" | "SUBSTITUTE";
const SUGGESTIONS: { topic: HelperTopic; label: string }[] = [
  { topic: "STORE", label: tk("남은 음식 보관법") },
  { topic: "LEFTOVER", label: tk("남은 재료로 만들 요리") },
  { topic: "REHEAT", label: tk("다시 데우는 법") },
  { topic: "SUBSTITUTE", label: tk("대체 재료") },
];

interface Turn { id: number; q: string; a: ReactNode | null }

export function AiHelperSheet({ open, onClose, recipe, initialTopic }: {
  open: boolean; onClose: () => void; recipe?: RecipeDetail; initialTopic?: HelperTopic | null;
}) {
  const { user } = useAuth();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const seq = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const asked = useRef<HelperTopic | null>(null);

  useEffect(() => { if (!open) { setTurns([]); setText(""); asked.current = null; } }, [open]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [turns]);
  useEffect(() => {
    if (open && initialTopic && asked.current !== initialTopic) { asked.current = initialTopic; askTopic(initialTopic); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTopic]);

  function push(q: string, work: () => Promise<ReactNode>) {
    const id = ++seq.current;
    setTurns((prev) => [...prev, { id, q, a: null }]);
    work().then(
      (a) => setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, a } : x))),
      (e) => setTurns((prev) => prev.map((x) => (x.id === id ? { ...x, a: <p>{errorKind(e) === "offline" ? t("서버에 연결할 수 없어요. 조금 뒤에 다시 물어봐요.") : errorMessage(e)}</p> } : x))),
    );
  }

  const ctx: Ctx = { recipe, loggedIn: !!user, ask: (q, w) => push(q, w) };
  function askTopic(topic: HelperTopic) {
    const label = SUGGESTIONS.find((s) => s.topic === topic)!.label;
    push(t(label), () => answerTopic(topic, ctx));
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    setText("");
    push(q, () => answerFree(q, ctx));
  }

  const nextHref = recipe ? `/recipes/${encodeURIComponent(recipe.slug)}#write-cook` : "/kitchen/cook-now";
  return (
    <Sheet open={open} onClose={onClose} title={recipe ? t("다음 할 일") : t("AI 도우미")}>
      {/* 카드 1: 다음 할 일 */}
      <section className="flex items-center gap-4 rounded-[22px] bg-sd-brand-weak p-[18px]">
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-extrabold">{recipe ? t("완성 사진 남기기") : t("지금 만들 수 있는 요리")}</p>
          <p className="mt-0.5 text-[14px] text-muted">{recipe ? t("다 만들었다면 사진을 남겨 다른 사람에게 보여 줘요.") : t("냉장고 재료로 바로 만들 수 있는 요리를 찾아요.")}</p>
          <Link href={nextHref} onClick={() => { if (recipe) { onClose(); setTimeout(() => window.dispatchEvent(new HashChangeEvent("hashchange")), 50); } else onClose(); }}
            className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-[14px] bg-sage px-5 text-[15px] font-bold text-on-sage">
            {recipe ? <><CameraIcon size={18} /> {t("사진 올리기")}</> : <><SparkleIcon size={18} /> {t("찾아보기")}</>}
          </Link>
        </div>
        <PhotoStack recipe={recipe} />
      </section>

      {/* 카드 2: 무엇이든 물어보기 */}
      <section className="mt-[22px]" aria-labelledby="ask-title">
        <h3 id="ask-title" className="text-[17px] font-extrabold">{t("무엇이든 물어보기")}</h3>
        <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5" role="group" aria-label={t("추천 질문")}>
          {SUGGESTIONS.map((s) => (
            <button key={s.topic} type="button" onClick={() => askTopic(s.topic)}
              className="min-h-12 shrink-0 whitespace-nowrap rounded-[14px] border border-line px-4 text-[14px] font-medium hover:bg-stone">{t(s.label)}</button>
          ))}
        </div>

        {turns.length > 0 && (
          <ol className="mt-4 space-y-3" aria-live="polite">
            {turns.map((turn) => (
              <li key={turn.id} className="space-y-2">
                <p className="ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-[6px] bg-sage px-4 py-2 text-[15px] font-semibold text-on-sage">{turn.q}</p>
                <div className="surface2 max-w-[95%] rounded-[20px] rounded-bl-[6px] px-4 py-3 text-[15px] leading-relaxed">
                  {turn.a ?? <span className="text-muted" role="status">{t("찾아보는 중…")}</span>}
                </div>
              </li>
            ))}
          </ol>
        )}
        <div ref={endRef} />

        <form onSubmit={submit} className="mt-4 flex h-[54px] items-center gap-2 rounded-[17px] border border-line bg-white pl-4 pr-[5px]">
          <label className="flex-1">
            <span className="sr-only">{t("질문 적기")}</span>
            <input value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" maxLength={200}
              placeholder={recipe ? t("예: 버터 대신 뭘 써요?") : t("예: 두부는 어떻게 보관해요?")}
              className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-muted" />
          </label>
          <button type="submit" aria-label={t("보내기")} disabled={!text.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-sage text-on-sage disabled:opacity-50">
            <SendIcon size={20} />
          </button>
        </form>
        <p className="mt-2 text-[13px] text-muted">{t("솥담 재료 사전과 레시피 정보로 먼저 답해요. 건강·안전이 걱정되면 전문가와 상의해요.")}</p>
        <Link href="/ai" onClick={onClose} className="mt-1 inline-flex min-h-12 items-center gap-1 text-[14px] font-semibold"><SparkleIcon size={16} /> {t("솥담 AI와 대화 화면으로")}</Link>
      </section>
    </Sheet>
  );
}

/** 겹친 사진 3장: 레시피 사진 + 다른 사람 인증 사진 */
function PhotoStack({ recipe }: { recipe?: RecipeDetail }) {
  const [photos, setPhotos] = useState<string[]>([]);
  useEffect(() => {
    if (!recipe) { setPhotos([]); return; }
    let alive = true;
    const base = recipe.coverUrl ? [recipe.coverUrl] : [];
    setPhotos(base);
    api.recipes.cooks(recipe.id, 0).then((p) => {
      if (alive) setPhotos([...base, ...p.items.map((c) => c.photoUrl).filter((u): u is string => !!u)].slice(0, 3));
    }, () => undefined);
    return () => { alive = false; };
  }, [recipe]);
  const list = photos.length ? photos : [null, null, null];
  return (
    <div aria-hidden className="relative h-[84px] w-[92px] shrink-0">
      {list.slice(0, 3).map((u, i) => (
        <span key={i} className="absolute top-0 block h-[72px] w-[56px] overflow-hidden rounded-[14px] ring-2 ring-[var(--paper)]"
          style={{ left: i * 18, top: i === 1 ? 0 : 10, transform: `rotate(${(i - 1) * 7}deg)`, zIndex: i === 1 ? 2 : 1 }}>
          <Cover src={u} alt="" category={recipe?.category ?? "COOKING"} iconSize={20} />
        </span>
      ))}
    </div>
  );
}

// ───────── 답 만들기 ─────────
export interface Ctx { recipe?: RecipeDetail; loggedIn: boolean; ask: (q: string, work: () => Promise<ReactNode>) => void }

const GENERAL_LEFTOVER = [
  tk("다 먹지 못한 음식은 조금 식힌 뒤 2시간 안에 냉장고에 넣어요."),
  tk("뚜껑 있는 그릇에 한 번 먹을 만큼 나눠 담으면 데울 때 편하고 덜 상해요."),
  tk("냉장은 2~3일 안에 먹고, 더 오래 두려면 냉동해요(한 달 안)."),
  tk("냄새·색·끈적임이 이상하면 아까워도 버려요."),
];

async function dictFor(recipe: RecipeDetail, max = 3): Promise<IngredientInfo[]> {
  const order = (r?: string) => (r === "MAIN" ? 0 : r === "SUB" ? 1 : 2);
  const slugs = [...recipe.ingredients].filter((i) => i.ingredientSlug && i.role !== "SEASONING")
    .sort((a, b) => order(a.role) - order(b.role)).map((i) => i.ingredientSlug!) ;
  const uniq = [...new Set(slugs)].slice(0, max);
  const res = await Promise.allSettled(uniq.map((s) => api.ingredients.get(s)));
  return res.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

function Bullets({ items }: { items: string[] }) {
  return <ul className="space-y-1">{items.map((item, i) => <li key={i} className="flex gap-2"><span aria-hidden className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-fg" /><span className="flex-1">{item}</span></li>)}</ul>;
}
function Source({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-[13px] text-muted">{children}</p>;
}

export async function answerTopic(topic: HelperTopic, ctx: Ctx): Promise<ReactNode> {
  const r = ctx.recipe;
  if (topic === "STORE") {
    const infos = r ? await dictFor(r) : [];
    return (
      <div>
        <p className="font-bold">{r ? t("{title}, 이렇게 보관해요", { title: r.title }) : t("남은 음식은 이렇게 보관해요")}</p>
        <div className="mt-1"><Bullets items={GENERAL_LEFTOVER.map((x) => t(x))} /></div>
        {infos.filter((i) => i.storage.length).map((i) => (
          <div key={i.slug} className="mt-3">
            <p className="font-bold"><Link href={`/ingredients/${encodeURIComponent(i.slug)}`} className="underline underline-offset-4">{i.name}</Link> {t("남았다면")}</p>
            <Bullets items={i.storage.slice(0, 2)} />
          </div>
        ))}
        <Source>{t("재료 사전 보관법과 식품 안전 기본 수칙으로 답했어요.")}</Source>
      </div>
    );
  }
  if (topic === "REHEAT") return <ReheatAnswer recipe={r} />;
  if (topic === "LEFTOVER") return leftoverAnswer(ctx);
  // SUBSTITUTE
  if (r) {
    const names = [...new Set(r.ingredients.map((i) => i.name))].slice(0, 12);
    return (
      <div>
        <p className="font-bold">{t("어떤 재료가 없어요?")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {names.map((n) => (
            <button key={n} type="button" onClick={() => ctx.ask(t("{name} 대신 뭘 써요?", { name: n }), () => substituteAnswer(n, ctx))}
              className="min-h-12 rounded-[14px] border border-line px-4 text-[14px] font-semibold hover:border-sage">{n}</button>
          ))}
        </div>
      </div>
    );
  }
  return <p>{t("없는 재료 이름을 적어 봐요. 예:")} <b>{t("“버터 대신”")}</b></p>;
}

function ReheatAnswer({ recipe: r }: { recipe?: RecipeDetail }) {
  const hay = r ? `${r.title} ${r.ingredients.map((i) => i.name).join(" ")}` : "";
  const tips: string[] = [];
  if (/국|탕|찌개|전골|스튜|수프|카레|죽/.test(hay)) tips.push(t("냄비에 옮겨 약한 불에서 저어 가며 한 번 끓어오를 때까지 데워요. 졸았으면 물을 조금 더해요."));
  if (/밥|덮밥|볶음밥|리조또/.test(hay)) tips.push(t("밥은 물을 한 숟가락 뿌리고 뚜껑을 덮어 전자레인지에 1~2분 데우면 촉촉해요."));
  if (/튀김|전|부침|돈가스|치킨|가스/.test(hay)) tips.push(t("튀김·전은 전자레인지보다 에어프라이어나 마른 팬에 데워야 바삭해요(180℃ 3~5분)."));
  if (/면|국수|파스타|우동|라면/.test(hay)) tips.push(t("면은 소스와 따로 데우고, 끓는 물에 10초만 넣었다 빼면 덜 퍼져요."));
  if (/빵|케이크|쿠키|타르트/.test(hay)) tips.push(t("빵은 오븐이나 토스터에 2~3분 데우면 겉이 다시 바삭해져요."));
  if (/볶음|구이|불고기|조림/.test(hay)) tips.push(t("볶음·구이는 팬에 물을 조금 두르고 중간 불에서 뒤적여 데워요."));
  if (!tips.length) tips.push(t("전자레인지에 넣을 때는 랩을 살짝 덮고 중간에 한 번 섞어 고르게 데워요."));
  tips.push(t("가운데까지 김이 날 만큼(75℃ 이상) 충분히 데우고, 한 번 데운 음식은 다시 데우지 않아요."));
  return (
    <div>
      <p className="font-bold">{r ? t("{title} 다시 데우기", { title: r.title }) : t("다시 데우는 법")}</p>
      <div className="mt-1"><Bullets items={tips} /></div>
      <Source>{t("요리 종류에 맞춘 기본 요령이에요.")}</Source>
    </div>
  );
}

async function leftoverAnswer(ctx: Ctx): Promise<ReactNode> {
  if (!ctx.loggedIn) {
    return (
      <div>
        <p>{t("가진 재료를 고르면 지금 바로 만들 수 있는 요리를 찾아 줘요.")}</p>
        <Link href="/kitchen/cook-now" className="mt-2 inline-flex min-h-12 items-center rounded-[14px] bg-sage px-5 font-bold text-on-sage">{t("재료 고르러 가기")}</Link>
      </div>
    );
  }
  const res = await api.pantry.cookable({ limit: 3 });
  const list: CookableRecipe[] = [...res.ready, ...res.almost].slice(0, 3);
  if (!list.length) {
    return (
      <div>
        <p>{t("냉장고에 적어 둔 재료로는 아직 맞는 요리가 없어요. 재료를 더 적어 봐요.")}</p>
        <Link href="/kitchen/cook-now" className="mt-2 inline-flex min-h-12 items-center rounded-[14px] bg-sage px-5 font-bold text-on-sage">{t("재료 적으러 가기")}</Link>
      </div>
    );
  }
  return (
    <div>
      <p className="font-bold">{t("지금 재료로 이런 걸 만들 수 있어요")}</p>
      <ul className="mt-2 space-y-2">
        {list.map((c) => (
          <li key={c.recipe.id}>
            <Link href={`/recipes/${encodeURIComponent(c.recipe.slug)}`} className="flex min-h-14 items-center gap-3">
              <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[14px]"><Cover src={c.recipe.coverUrl} alt="" category={c.recipe.category} iconSize={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="dish-title block truncate text-[16px]">{c.recipe.title}</span>
                <span className="block truncate text-[13px] text-muted">{c.tier === "READY" ? t("바로 만들 수 있어요") : t("{n}개만 사면 돼요", { n: c.counts.missing })}, {minutesText(c.recipe.minutes)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/kitchen/cook-now" className="mt-2 inline-flex min-h-12 items-center font-bold underline underline-offset-4">{t("더 자세히 보기")}</Link>
    </div>
  );
}

async function substituteAnswer(name: string, ctx: Ctx): Promise<ReactNode> {
  let options: { name: string; slug?: string; ratio: string; note: string }[] = [];
  let engine: "AI" | "RULES" | "DICT" = "DICT";
  if (ctx.recipe) {
    try {
      const r = await api.ai.substitute(ctx.recipe.id, name);
      options = r.options; engine = r.engine;
    } catch (e) {
      if (errorKind(e) === "offline") throw e;
    }
  }
  if (!options.length) {
    const found = await api.ingredients.search(name, 3).catch(() => [] as IngredientInfo[]);
    const hit = found.find((i) => i.name === name) ?? found[0];
    if (hit) { options = hit.substitutes; engine = "DICT"; }
  }
  if (!options.length) return <p>{t("‘{name}’ 대신 쓸 재료를 찾지 못했어요. 커뮤니티에 물어보면 다른 사람이 알려 줄 거예요.", { name })} <Link href="/community" className="font-bold underline">{t("커뮤니티")}</Link></p>;
  return (
    <div>
      <p className="font-bold">{t("‘{name}’ 대신 이렇게 써요", { name })}</p>
      <ul className="mt-1 space-y-2">
        {options.slice(0, 4).map((o, i) => (
          <li key={i}>
            <p className="font-semibold">{o.slug ? <Link href={`/ingredients/${encodeURIComponent(o.slug)}`} className="underline underline-offset-4">{o.name}</Link> : o.name}
              {o.ratio && <span className="ml-2 text-[13px] text-muted">{o.ratio}</span>}</p>
            {o.note && <p className="text-[14px] text-muted">{o.note}</p>}
          </li>
        ))}
      </ul>
      <Source>{engine === "AI" ? t("AI가 제안했어요. 맛과 식감이 조금 달라질 수 있어요.") : t("지금은 AI 대신 솥담 재료 사전으로 답했어요. 맛과 식감이 조금 달라질 수 있어요.")}</Source>
    </div>
  );
}

/** 자유 질문: 낱말로 무엇을 묻는지 알아듣는다. */
export async function answerFree(q: string, ctx: Ctx): Promise<ReactNode> {
  const sub = q.match(/([가-힣A-Za-z ]{1,12}?)\s*(?:대신|대체|없으면|없을 ?때)/);
  if (sub && sub[1].trim()) return substituteAnswer(sub[1].trim(), ctx);
  // 다른 언어: "butter substitute" · "instead of butter" → 주제 낱말을 빼고 남은 말을 재료 이름으로
  const subOther = hasIntent(q, "substitute") ? stripIntentWords(q) : "";
  if (subOther) return substituteAnswer(subOther, ctx);
  if (/대체|대신/.test(q) || hasIntent(q, "substitute")) return answerTopic("SUBSTITUTE", ctx);
  if (/데우|데워|전자레인지|식었/.test(q) || hasIntent(q, "reheat")) return answerTopic("REHEAT", ctx);
  if (/남은 ?재료|냉장고|뭐 ?만들|무엇을 ?만들|만들 수 있/.test(q) || hasIntent(q, "leftover")) return answerTopic("LEFTOVER", ctx);

  // 재료 이름이 들어 있으면 재료 사전으로(보관·손질)
  const word = stripIntentWords(q).replace(/[?？!.,]/g, " ").split(/\s+/).map((w) => w.replace(/(은|는|이|가|을|를|도|만|의|로|으로|에|에서)$/, "")).find((w) => w.length >= 1 && !/보관|어떻게|해요|하나요|방법|손질|오래|얼마나|두면|돼요|되나요/.test(w));
  if (word) {
    const found = await api.ingredients.search(word, 3).catch(() => [] as IngredientInfo[]);
    const hit = found.find((i) => i.name === word) ?? found[0];
    if (hit) {
      const wantsPrep = /손질|씻|다듬|썰/.test(q) || hasIntent(q, "prep");
      const lines = wantsPrep ? hit.prep : hit.storage.length ? hit.storage : hit.prep;
      return (
        <div>
          <p className="font-bold"><Link href={`/ingredients/${encodeURIComponent(hit.slug)}`} className="underline underline-offset-4">{hit.name}</Link> {wantsPrep || !hit.storage.length ? t("손질법") : t("보관법")}</p>
          <div className="mt-1"><Bullets items={lines.slice(0, 4)} /></div>
          <Source>{t("솥담 재료 사전")}, {nutritionSourceLabel(hit.source)}</Source>
        </div>
      );
    }
  }
  if (/보관|남은|남았/.test(q) || hasIntent(q, "store")) return answerTopic("STORE", ctx);
  return (
    <div>
      <p>{t("아직 이 질문에는 바로 답하기 어려워요. 보관법·다시 데우기·대체 재료·남은 재료 요리는 위 추천 질문으로 물어봐 주세요.")}</p>
      <Link href="/community" className="mt-2 inline-flex min-h-12 items-center font-bold underline underline-offset-4">{t("커뮤니티에 물어보기")}</Link>
    </div>
  );
}
