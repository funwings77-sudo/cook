"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { RecipeCard, RecipeQuery, RecipeQueryV3 } from "@sotdam/shared";
import { hasIntent, minutesIn, stripIntentWords, t, tk } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorKind, errorMessage } from "@/lib/errors";
import { BackCircle } from "@/components/TopBar";
import { Cover } from "@/components/Cover";
import { RateTime, hasPhoto } from "@/components/RecipeCard";
import { answerFree, answerTopic, type Ctx, type HelperTopic } from "@/components/AiHelper";
import { Ic, MoreIcon, SendIcon, SparkleIcon } from "@/components/Icons";

/**
 * 솥담 AI 대화 화면(DESIGN §12.2). 답은 기존 데이터로 먼저 한다:
 * 레시피 검색(낱말로 알아듣기) · 지금 만들 수 있는 요리 · 재료 사전(보관·손질) · 대체 재료(/ai/substitute, 키가 없으면 규칙).
 */
type Suggest = { label: string; topic?: HelperTopic };
const SUGGESTIONS: Suggest[] = [
  { label: tk("든든한 고기 요리") },
  { label: tk("15분 안에 끝나는 요리") },
  { label: tk("남은 재료로 만들 요리"), topic: "LEFTOVER" },
  { label: tk("가벼운 한 끼") },
  { label: tk("남은 음식 보관법"), topic: "STORE" },
  { label: tk("다시 데우는 법"), topic: "REHEAT" },
];

interface Turn { id: number; q: string; a: ReactNode | null }

export function AiChat() {
  const { user } = useAuth();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [menu, setMenu] = useState(false);
  const seq = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [turns]);

  function push(q: string, work: () => Promise<ReactNode>) {
    const id = ++seq.current;
    setTurns((ts) => [...ts, { id, q, a: null }]);
    work().then(
      (a) => setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, a } : x))),
      (e) => setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, a: <Bubble>{errorKind(e) === "offline" ? t("서버에 연결할 수 없어요. 조금 뒤에 다시 물어봐요.") : errorMessage(e)}</Bubble> } : x))),
    );
  }
  const ctx: Ctx = { loggedIn: !!user, ask: (q, w) => push(q, () => w().then((a) => <Bubble>{a}</Bubble>)) };

  function ask(q: string, topic?: HelperTopic) {
    if (topic) push(q, () => answerTopic(topic, ctx).then((a) => <Bubble>{a}</Bubble>));
    else push(q, () => route(q, ctx));
  }
  function pick(s: Suggest) {
    setChosen((c) => (c.includes(s.label) ? c : [...c, s.label]));
    // 추천 질문의 한국어 원문은 낱말 알아듣기(route)에 그대로 쓰고, 말풍선에는 번역된 글자를 보여 준다
    if (s.topic) push(t(s.label), () => answerTopic(s.topic!, ctx).then((a) => <Bubble>{a}</Bubble>));
    else push(t(s.label), () => route(s.label, ctx));
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    setText("");
    ask(q);
  }

  return (
    <main className="anim-fade flex min-h-dvh flex-col px-5 pb-32">
      {/* 머리: 뒤로 · 둥근 ✦ + 솥담 AI + 대화 가능 · ⋯ */}
      <header className="sticky-band sticky top-0 z-30 -mx-5 flex min-h-16 items-center gap-3 px-5 py-2">
        <BackCircle fallback="/" />
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2.5">
          <span aria-hidden className="accent-soft flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"><SparkleIcon size={20} /></span>
          <span className="min-w-0 leading-tight">
            <h1 className="text-[17px] font-extrabold">{t("솥담 AI")}</h1>
            <span className="flex items-center gap-1.5 text-[13px] text-muted"><span aria-hidden className="h-2 w-2 rounded-full bg-[#5cc46f]" /> {t("대화 가능")}</span>
          </span>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu" aria-label={t("더 보기")}
            className="border border-line bg-white flex h-12 w-12 items-center justify-center rounded-[15px]"><MoreIcon size={22} /></button>
          {menu && (
            <div role="menu" className="card anim-fade absolute right-0 top-14 z-40 w-56 overflow-hidden p-1">
              <button type="button" role="menuitem" onClick={() => { setTurns([]); setChosen([]); setMenu(false); }} className="flex min-h-12 w-full items-center rounded-[12px] px-3 text-left text-[15px] font-semibold hover:bg-glass-strong">{t("대화 새로 시작")}</button>
              <Link role="menuitem" href="/kitchen/cook-now" className="flex min-h-12 items-center rounded-[12px] px-3 text-[15px] font-semibold hover:bg-glass-strong">{t("가진 재료로 찾기")}</Link>
              <Link role="menuitem" href="/community" className="flex min-h-12 items-center rounded-[12px] px-3 text-[15px] font-semibold hover:bg-glass-strong">{t("커뮤니티에 물어보기")}</Link>
            </div>
          )}
        </div>
      </header>

      <div className="mt-5 space-y-[22px]" aria-live="polite">
        <Bubble>{t("오늘은 무슨 요리를 해 볼까요? 먹고 싶은 걸 말하거나 아래에서 골라 봐요.")}</Bubble>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("추천 질문")}>
          {SUGGESTIONS.map((s) => {
            const on = chosen.includes(s.label);
            return (
              <button key={s.label} type="button" onClick={() => pick(s)} aria-pressed={on}
                className={`min-h-[62px] rounded-[17px] border px-3.5 py-2.5 text-left text-[15px] leading-[21px] tracking-[-0.4px] transition-colors ${on ? "border-sage bg-sd-brand-weak" : "border-line bg-white hover:border-sage"}`}>
                {t(s.label)}
              </button>
            );
          })}
        </div>

        {turns.map((tn) => (
          <div key={tn.id} className="space-y-3">
            <p className="ml-auto w-fit max-w-[80%] rounded-[20px] rounded-br-[6px] bg-sage px-4 py-2.5 text-[15px] font-semibold text-on-sage">{tn.q}</p>
            {tn.a ?? <Bubble><span className="text-muted" role="status">{t("찾아보는 중…")}</span></Bubble>}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* 입력 알약 + 주황 보내기 */}
      <div className="in-col fixed bottom-0 z-30 bg-gradient-to-t from-[var(--sky-bottom)] via-[var(--sky-bottom)] to-transparent px-5 pb-4 pt-6" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
        <form onSubmit={submit} className="flex h-14 items-center rounded-[18px] border border-line bg-white pl-[18px] pr-1.5 focus-within:border-sage">
          <label className="flex h-full min-w-0 flex-1 items-center">
            <span className="sr-only">{t("질문 적기")}</span>
            <input value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" maxLength={200} placeholder={t("AI에게 물어보세요")}
              className="h-12 w-full bg-transparent text-[16px] outline-none placeholder:text-muted" />
          </label>
          <button type="submit" aria-label={t("보내기")} disabled={!text.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] bg-sage text-on-sage">
            <Ic name="arrowRight" size={22} exact />
          </button>
        </form>
        <p className="mx-1 mt-2.5 text-[13px] leading-[19px] text-muted">{t("솥담 레시피·재료 사전으로 먼저 답해요. 건강·안전이 걱정되면 전문가와 상의해요.")}</p>
      </div>
    </main>
  );
}

/** 도우미 말풍선(왼쪽, 면 색) */
function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-end gap-2.5">
      <span aria-hidden className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] bg-sd-brand-weak"><SparkleIcon size={18} /></span>
      <div className="min-w-0 flex-1 rounded-[20px] rounded-bl-[6px] bg-stone px-[17px] py-[15px] text-[16px] leading-[25px]">{children}</div>
    </div>
  );
}

// ───────── 답 고르기 ─────────
const CARE = /대신|대체|없으면|없을 ?때|데우|데워|전자레인지|식었|남은|남았|냉장고|보관|손질|씻|다듬|만들 수 있/;
const FILLER = /(든든한|든든하게|맛있는|간단한|간단하게|쉬운|빠른|빨리|오늘|저녁|점심|아침|메뉴|요리|레시피|음식|추천|해\s?줘|알려\s?줘|해\s?주세요|먹고\s?싶어|먹고\s?싶은|만들고\s?싶어|뭐|좀|하나|같은|끝나는|안에|분|가벼운|한\s?끼|다이어트|저칼로리|[0-9]+)/g;

async function route(q: string, ctx: Ctx): Promise<ReactNode> {
  const care = CARE.test(q) || (["substitute", "reheat", "leftover", "store", "prep"] as const).some((i) => hasIntent(q, i));
  if (care) return answerFree(q, ctx).then((a) => <Bubble>{a}</Bubble>);
  const query: RecipeQuery & RecipeQueryV3 = { size: 6, sort: "POPULAR" };
  const min = minutesIn(q);
  if (min) query.maxMinutes = min;
  else if (/빠른|빨리|간단|금방/.test(q) || hasIntent(q, "quick")) query.maxMinutes = 20;
  if (/가벼운|다이어트|저칼로리|가볍게/.test(q) || hasIntent(q, "light")) query.sort = "KCAL_ASC";
  const word = stripIntentWords(q.replace(FILLER, " ").replace(/[?？!.,~]/g, " ").replace(/\s+/g, " ").trim());
  if (word) query.q = word;
  let items: RecipeCard[] = [];
  try {
    items = (await api.recipes.search(query)).items;
    if (!items.length && word) items = await api.recipes.suggest(word, 3);
  } catch (e) {
    if (errorKind(e) === "offline") throw e;
  }
  if (!items.length) return answerFree(q, ctx).then((a) => <Bubble>{a}</Bubble>);
  const list = [...items.filter(hasPhoto), ...items.filter((r) => !hasPhoto(r))].slice(0, 3);
  const more = new URLSearchParams();
  if (query.q) more.set("q", query.q);
  if (query.maxMinutes) { more.set("mode", "time"); more.set("maxMinutes", String(query.maxMinutes)); }
  if (query.sort === "KCAL_ASC") more.set("sort", "KCAL_ASC");
  return (
    <div className="space-y-2">
      <Bubble>{word ? t("‘{word}’에 맞는 레시피를 골라 봤어요.", { word }) : t("말씀하신 조건에 맞는 레시피를 골라 봤어요.")}</Bubble>
      <ul className="space-y-2 pl-12">
        {list.map((r) => (
          <li key={r.id}>
            <Link href={`/recipes/${encodeURIComponent(r.slug)}`} className="card flex items-center gap-3 p-2.5">
              <span className="h-16 w-16 shrink-0 overflow-hidden rounded-[15px]"><Cover src={r.coverUrl} alt="" category={r.category} iconSize={22} dish={r} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{r.title}</span>
                <RateTime rating={r.rating} minutes={r.minutes} className="mt-0.5" />
                {r.sponsor && <span className="mt-0.5 block text-[13px] font-bold text-muted">{t("광고, 협찬")}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="pl-12 text-[13px] text-muted">
        {t("AI 없이 솥담 레시피에서 찾았어요")}, <Link href={`/search${more.size ? `?${more}` : ""}`} className="font-semibold text-muted underline">{t("더 보기")}</Link>
      </p>
    </div>
  );
}
