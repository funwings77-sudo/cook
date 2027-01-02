"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Board, RecipeCard, Thread } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { useAsync, useDebounced } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { BOARDS, boardLabel } from "@/lib/labels";
import { Chip, PrimaryButton, Screen, buttonCls, inputCls } from "@/components/ui";
import { Sheet } from "@/components/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, FilePick, PageHead, UserName, useAction } from "@/components/v3ui";
import { CheckIcon, Ic, SearchIcon, XIcon } from "@/components/Icons";
import { CookPhotos } from "@/components/play/CookPhotos";

export function CommunityClient() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const [board, setBoard] = useState<Board | null>((sp.get("board") as Board) || null);
  const [text, setText] = useState(sp.get("q") ?? "");
  const [expert, setExpert] = useState(sp.get("expert") === "1");
  const [mine, setMine] = useState(sp.get("mine") === "1");
  const [askOpen, setAskOpen] = useState(sp.get("ask") === "1");
  const askRecipeId = sp.get("recipeId") ? Number(sp.get("recipeId")) : undefined;
  const dq = useDebounced(text.trim(), 300);
  const [items, setItems] = useState<Thread[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify({ board, dq, expert, mine: mine && !!user });

  useEffect(() => { setPage(0); }, [key]);
  useEffect(() => {
    const p = new URLSearchParams();
    if (board) p.set("board", board);
    if (dq) p.set("q", dq);
    if (expert) p.set("expert", "1");
    if (mine) p.set("mine", "1");
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [board, dq, expert, mine, router, pathname]);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true); setError(null);
    api.community.threads({ board: board ?? undefined, q: dq || undefined, expert: expert || undefined, mine: (mine && !!user) || undefined, page }).then((p) => {
      if (!alive) return;
      setItems((xs) => (page === 0 ? p.items : [...xs, ...p.items.filter((n) => !xs.some((x) => x.id === n.id))]));
      setTotal(p.total); setLoading(false);
    }, (e) => { if (alive) { setError(e); setLoading(false); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, ready, tick]);

  const photos = useAsync(() => api.puzzles.photos(6), [user?.id], ready).data ?? [];
  const plain = !board && !dq && !expert && !mine;

  function openAsk() {
    if (!user) { askLogin("/community?ask=1"); return; }
    setAskOpen(true);
  }

  return (
    <Screen className="max-w-3xl">
      <PageHead title={t("커뮤니티")} soft={t("막히면 묻고,")} strong={t("아는 건 나눠요")} sub={t("막히는 곳을 물어보고, 아는 걸 나눠요.")}
        action={<button type="button" onClick={openAsk} className="sd-press flex h-[54px] w-full items-center justify-center gap-2 rounded-[17px] bg-sage text-[16px] font-semibold text-on-sage"><Ic name="pencil" size={19} exact />{t("질문하기")}</button>} />
      <label className="flex h-[52px] items-center gap-2.5 rounded-[17px] border border-line bg-white px-4 focus-within:border-sage mt-5">
        <SearchIcon size={20} className="shrink-0" />
        <span className="sr-only">{t("질문 찾기")}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} type="search" placeholder={t("예: 반죽이 안 부풀어요")} className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
      </label>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t("게시판")}>
        <Chip selected={board === null} onClick={() => setBoard(null)}>{t("전체")}</Chip>
        {BOARDS.map((b) => <Chip key={b} selected={board === b} onClick={() => setBoard(b)}>{boardLabel[b]}</Chip>)}
      </div>
      <button type="button" role="switch" aria-checked={expert} onClick={() => setExpert((v) => !v)} className="mt-3 flex min-h-12 w-full items-center justify-between gap-3 text-left text-[15px]">
        {t("전문가 상담만")}
        <span aria-hidden className={`relative h-[30px] w-[50px] shrink-0 rounded-[15px] transition-colors ${expert ? "bg-sage" : "bg-[#d6d3cc]"}`}><span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white transition-all ${expert ? "left-[23px]" : "left-[3px]"}`} /></span>
      </button>
      <div className="flex flex-wrap gap-2">
        {user && <Chip selected={mine} onClick={() => setMine((v) => !v)}>{t("내 글")}</Chip>}
      </div>

      <div className="mt-6">
        {loading && !items.length ? <Skeleton className="h-80" /> : error && !items.length ? <ErrorState error={error} onRetry={() => setTick((n) => n + 1)} />
          : !items.length && plain ? (
            <EmptyState emoji="🍲" title={t("오늘의 한 솥을 풀고 이야기해요")} body={t("문제를 풀면 아래에 한 줄을 남길 수 있어요.")}
              action={<Link href="/play/pot" className={buttonCls("brandSolid", "medium")}>{t("문제 풀러 가기")}</Link>} />
          ) : !items.length ? <EmptyState emoji="💬" title={mine ? t("아직 쓴 글이 없어요") : t("맞는 질문이 없어요")} body={t("궁금한 걸 처음으로 물어봐요.")} />
          : (
            <>
              <ul className="divide-y divide-line border-b border-line">
                {items.map((th) => <ThreadRow key={th.id} t={th} />)}
              </ul>
              {items.length < total && (
                <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className="mt-4 min-h-12 w-full rounded-[15px] border border-line bg-white font-bold disabled:opacity-50">{loading ? t("불러오는 중…") : t("더 보기")}</button>
              )}
            </>
          )}
      </div>
      {plain && photos.length > 0 && (
        <section aria-labelledby="cook-photos" className="mt-[26px]">
          <h2 id="cook-photos" className="text-[19px] font-extrabold">{t("방금 완성한 요리")}</h2>
          <div className="mt-3"><CookPhotos items={photos} /></div>
        </section>
      )}
      <AskSheet open={askOpen} onClose={() => setAskOpen(false)} initialRecipeId={askRecipeId} defaultBoard={board ?? "COOKING"}
        onDone={(th) => { setAskOpen(false); router.push(`/community/${th.id}`); }} />
    </Screen>
  );
}

function ThreadRow({ t: th }: { t: Thread }) {
  return (
    <li>
      <Link href={`/community/${th.id}`} className="flex gap-3 py-4">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
            <span className="rounded-[7px] bg-stone px-2 leading-5">{boardLabel[th.board]}</span>
            {th.expertRequested && <span className="rounded-[7px] bg-sd-brand-weak px-2 leading-5 text-[#80590a]">{t("전문가 상담")}</span>}
            {th.acceptedAnswerId && <span className="text-[#80590a]"><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{t("채택됨")}</span>}
          </span>
          <span className="mt-1 block font-bold leading-snug">{th.title}</span>
          <span className="line-clamp-1 block text-[14px] text-muted">{th.body}</span>
          <span className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <UserName u={th.author} /> {dateText(th.createdAt)}, {t("답변 {n}", { n: th.answerCount })}{th.recipe ? `, ${th.recipe.title}` : ""}
          </span>
        </span>
        {th.photoUrls[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={th.photoUrls[0]} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-[14px] object-cover" />
        )}
      </Link>
    </li>
  );
}

function AskSheet({ open, onClose, onDone, initialRecipeId, defaultBoard }: { open: boolean; onClose: () => void; onDone: (t: Thread) => void; initialRecipeId?: number; defaultBoard: Board }) {
  const [board, setBoard] = useState<Board>(defaultBoard);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [expert, setExpert] = useState(false);
  const [recipe, setRecipe] = useState<Pick<RecipeCard, "id" | "title"> | null>(null);
  const [rq, setRq] = useState("");
  const drq = useDebounced(rq.trim(), 300);
  const found = useAsync(() => api.recipes.search({ q: drq, size: 5 }), [drq], open && drq.length > 0);
  const initial = useAsync(() => api.recipes.get(initialRecipeId!), [initialRecipeId], open && !!initialRecipeId);
  const act = useAction();
  useEffect(() => { if (initial.data) setRecipe({ id: initial.data.id, title: initial.data.title }); }, [initial.data]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const th = await act.run(async () => {
      const ids: string[] = [];
      for (const f of files) ids.push((await uploadFile(f, "COMMUNITY")).id);
      return api.community.ask({ board, title: title.trim(), body: body.trim(), recipeId: recipe?.id, photoUploadIds: ids.length ? ids : undefined, expertRequested: expert || undefined });
    });
    if (th) { setTitle(""); setBody(""); setFiles([]); setExpert(false); onDone(th); }
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("질문하기")}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("게시판")}>
          {BOARDS.map((b) => <Chip key={b} selected={board === b} onClick={() => setBoard(b)}>{boardLabel[b]}</Chip>)}
        </div>
        <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("제목")}</span>
          <input className={inputCls} required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("한 줄로 궁금한 점")} /></label>
        <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("내용")}</span>
          <textarea required rows={5} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("무엇을 했고, 어떻게 됐는지 적으면 답이 빨라요")}
            className="w-full rounded-[16px] border border-line bg-white p-4 text-[16px] outline-none focus:border-sage" /></label>
        <div>
          <p className="mb-1 text-[15px] font-bold">{t("관련 레시피(선택)")}</p>
          {recipe ? (
            <p className="flex items-center gap-2 text-[15px]"><span className="rounded-[9px] bg-stone px-3 py-1 font-semibold">{recipe.title}</span>
              <button type="button" onClick={() => setRecipe(null)} aria-label={t("레시피 빼기")} className="flex h-12 w-12 items-center justify-center"><XIcon size={16} /></button></p>
          ) : (
            <>
              <input className={inputCls} type="search" value={rq} onChange={(e) => setRq(e.target.value)} placeholder={t("레시피 이름")} aria-label={t("관련 레시피 찾기")} />
              {drq && found.data && (
                <ul className="mt-1 divide-y divide-line card">
                  {found.data.items.map((r) => <li key={r.id}><button type="button" onClick={() => { setRecipe(r); setRq(""); }} className="min-h-12 w-full px-3 text-left text-[15px]">{r.title}</button></li>)}
                  {!found.data.items.length && <li className="px-3 py-2 text-[14px] text-muted">{t("맞는 레시피가 없어요")}</li>}
                </ul>
              )}
            </>
          )}
        </div>
        <div>
          <p className="mb-1 text-[15px] font-bold">{t("사진(4장까지)")}</p>
          <div className="flex flex-wrap items-center gap-2">
            {files.map((f, i) => (
              <span key={i} className="relative h-16 w-16 overflow-hidden rounded-[10px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={URL.createObjectURL(f)} alt={t("사진 {n}", { n: i + 1 })} className="h-full w-full object-cover" />
                <button type="button" onClick={() => setFiles(files.filter((_, n) => n !== i))} aria-label={t("사진 {n} 빼기", { n: i + 1 })} className="absolute inset-0 flex items-start justify-end bg-black/0 p-0.5"><span className="rounded-[14px] bg-black/60 p-1 text-white"><XIcon size={12} /></span></button>
              </span>
            ))}
            {files.length < 4 && <FilePick multiple accept="image/jpeg,image/png,image/webp,image/heic" icon="📷" label={t("사진")} onPick={(fs) => setFiles([...files, ...fs].slice(0, 4))} />}
          </div>
        </div>
        <label className="flex min-h-12 items-start justify-between gap-3 rounded-[18px] border border-line p-4">
          <span><span className="block font-bold">{t("전문가에게 묻기")}</span><span className="block text-[13px] text-muted">{t("구독 회원은 검수 크리에이터가 48시간 안에 답해요.")}</span></span>
          <input type="checkbox" checked={expert} onChange={(e) => setExpert(e.target.checked)} className="mt-1 h-6 w-6" />
        </label>
        <ActionError error={act.error} planReason={t("전문가에게 묻기는 구독 회원만 쓸 수 있어요. 글은 그대로 남아 있으니, 끄고 일반 질문으로 올릴 수도 있어요.")} />
        <PrimaryButton type="submit" disabled={act.busy || !title.trim() || !body.trim()}>{act.busy ? t("올리는 중…") : t("질문 올리기")}</PrimaryButton>
      </form>
    </Sheet>
  );
}
