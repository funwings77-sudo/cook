"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicCook, RecipeDetail, ReviewPage } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { dateText } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, FilePick, StarInput, UserName, useAction } from "@/components/v3ui";
import { ReportButton } from "@/components/ReportSheet";
import { HeartIcon, StarIcon, StarRow } from "@/components/Icons";
import { ConfirmCard } from "@/components/Cards";

/**
 * 이용후기(공개 조리 인증): 별점·글·사진·영상 + 좋아요 + 크리에이터 답글. 내 후기는 고치고 지울 수 있다.
 * 답글 폼은 '보는 사람이 이 레시피의 크리에이터일 때'만 보인다. 계약에 사용자↔크리에이터 id 연결이 없어서
 * CREATOR 역할 + 표시 이름이 같을 때로 추정하고, 최종 권한은 서버가 확인한다(아니면 403 안내).
 */
export function CookReviews({ recipe, onToast }: { recipe: RecipeDetail; onToast: (msg: string) => void }) {
  const { user } = useAuth();
  const [items, setItems] = useState<PublicCook[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const [writing, setWriting] = useState(false);
  const [sum, setSum] = useState<Pick<ReviewPage, "rating" | "ratingCount" | "mine"> | null>(null);
  const [editing, setEditing] = useState<PublicCook | null>(null);
  const [removing, setRemoving] = useState<PublicCook | null>(null);
  const del = useAction();
  // AI 도우미의 '사진 올리기'(#write-cook)로 오면 인증 쓰기를 열고 그 자리로 옮긴다.
  useEffect(() => {
    const check = () => {
      if (window.location.hash !== "#write-cook") return;
      setWriting(true);
      document.getElementById("cooks")?.scrollIntoView({ block: "start" });
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  const isCreator = !!user && user.id === recipe.creator.id; // creator.id는 작성자 사용자 id

  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    api.recipes.cooks(recipe.id, page).then((p) => {
      if (!alive) return;
      setItems((xs) => (page === 0 ? p.items : [...xs, ...p.items.filter((n) => !xs.some((x) => x.id === n.id))]));
      setTotal(p.total); setSum(p); setLoading(false);
    }, (e) => { if (alive) { setError(e); setLoading(false); } });
    return () => { alive = false; };
  }, [recipe.id, page, tick, user?.id]);

  const refresh = (msg: string) => { setWriting(false); setEditing(null); setRemoving(null); setPage(0); setTick((n) => n + 1); onToast(msg); };
  function edit(c: PublicCook) { setWriting(false); setEditing(c); document.getElementById("cooks")?.scrollIntoView({ block: "start" }); }
  async function remove() {
    if (!removing) return;
    if (await del.run(async () => { await api.cooks.remove(removing.id); return true; })) refresh(t("후기를 지웠어요."));
  }
  const replace = (c: PublicCook) => setItems((xs) => xs.map((x) => (x.id === c.id ? c : x)));

  return (
    <section id="cooks" className="mt-[26px] scroll-mt-4" aria-labelledby="cooks-title">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="cooks-title" className="sd-text-section">{t("이용후기")} {total > 0 && <span className="text-[14px] font-medium text-muted">{t("{n}개", { n: total })}</span>}</h2>
        {!writing && !editing && (sum?.mine
          ? <SecondaryButton onClick={() => edit(sum.mine!)}>{t("내 후기 고치기")}</SecondaryButton>
          : <SecondaryButton onClick={() => (user ? setWriting(true) : askLogin(`${location.pathname}#write-cook`))}>{t("후기 쓰기")}</SecondaryButton>)}
      </div>
      {!!sum?.ratingCount && (
        <p className="mt-1 flex items-center gap-1.5 text-[15px]"><StarIcon size={16} filled className="text-star" /><b className="font-semibold tabular-nums">{sum.rating.toFixed(1)}</b><span>{t("{n}명이 별점을 남겼어요", { n: sum.ratingCount })}</span></p>
      )}
      {editing ? <ReviewForm key={editing.id} recipe={recipe} initial={editing} onCancel={() => setEditing(null)} onDone={() => refresh(t("후기를 고쳤어요."))} />
        : writing && <ReviewForm recipe={recipe} onCancel={() => setWriting(false)} onDone={() => refresh(t("후기를 남겼어요. 고마워요!"))} />}
      <ConfirmCard open={!!removing} title={t("이 후기를 지울까요?")} points={[t("글과 별점, 사진과 영상이 함께 사라져요."), t("지운 뒤에는 되돌릴 수 없어요.")]}
        confirmLabel={t("지우기")} busy={del.busy} onConfirm={remove} onCancel={() => setRemoving(null)} />
      <ActionError className="mt-2" error={del.error} />
      <div className="mt-3">
        {loading && !items.length ? <Skeleton className="h-48" />
          : error && !items.length ? <ErrorState compact error={error} onRetry={() => setTick((n) => n + 1)} />
          : !items.length ? <EmptyState emoji="📷" title={t("아직 후기가 없어요")} body={t("만들어 봤다면 맛은 어땠는지 첫 후기를 남겨 주세요.")} />
          : (
            <>
              <ul className="grid gap-4">
                {items.map((c) => <CookItem key={c.id} c={c} isCreator={isCreator} onChange={replace} onEdit={() => edit(c)} onRemove={() => setRemoving(c)} />)}
              </ul>
              {items.length < total && (
                <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className="mt-4 min-h-12 w-full rounded-[17px] border border-line font-semibold disabled:opacity-50">
                  {loading ? t("불러오는 중…") : t("후기 더 보기")}
                </button>
              )}
            </>
          )}
      </div>
    </section>
  );
}

function CookItem({ c, isCreator, onChange, onEdit, onRemove }: { c: PublicCook; isCreator: boolean; onChange: (c: PublicCook) => void; onEdit: () => void; onRemove: () => void }) {
  const { user } = useAuth();
  const act = useAction();
  const [reply, setReply] = useState("");
  const [replyOpen, setReplyOpen] = useState(false);

  async function like() {
    if (!user) { askLogin(); return; }
    const liked = !c.likedByMe;
    onChange({ ...c, likedByMe: liked, likes: c.likes + (liked ? 1 : -1) });
    const ok = await act.run(async () => { if (liked) await api.cooks.like(c.id); else await api.cooks.unlike(c.id); return true; });
    if (!ok) onChange(c);
  }
  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    const txt = reply.trim();
    if (!txt) return;
    const res = await act.run(() => api.cooks.reply(c.id, txt));
    if (res) { onChange(res); setReply(""); setReplyOpen(false); }
  }

  return (
    <li className="card overflow-hidden">
      {c.videoUrl ? (
        <video src={c.videoUrl} poster={c.photoUrl} controls muted playsInline preload="metadata" className="aspect-square w-full bg-black object-cover" />
      ) : c.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.photoUrl} alt={t("{name}님이 만든 사진", { name: c.user.displayName })} loading="lazy" className="food-photo aspect-square w-full object-cover" />
      ) : null}
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <UserName u={c.user} className="text-[14px]" />
          <span className="text-[13px] text-muted">{dateText(c.createdAt)}</span>
        </div>
        {c.rating ? <p className="mt-1 text-star" aria-label={t("별점 {n}점", { n: c.rating })}><StarRow n={c.rating} /></p> : null}
        {c.comment && <p className="mt-1 whitespace-pre-line break-words text-[15px]">{c.comment}</p>}
        {c.creatorReply && (
          <div className="mt-3 rounded-[18px] bg-stone px-4 py-3 text-[14px] leading-[21px]">
            <p className="font-bold">{t("크리에이터 답글")}</p>
            <p>{c.creatorReply.text}</p>
          </div>
        )}
        <div className="mt-2 flex items-center justify-between">
          <button type="button" onClick={like} aria-pressed={c.likedByMe} aria-label={t("좋아요 {n}개", { n: c.likes })} className="flex min-h-12 items-center gap-1.5 pr-3 text-[14px] font-semibold">
            <HeartIcon size={20} filled={c.likedByMe} className={c.likedByMe ? "text-[#e5482d]" : ""} /> {c.likes}
          </button>
          <span className="flex items-center">
            {isCreator && !c.creatorReply && <button type="button" onClick={() => setReplyOpen((o) => !o)} className="min-h-12 px-2 text-[14px] font-bold">{t("답글 달기")}</button>}
            {c.mine ? (
              <>
                <button type="button" onClick={onEdit} className="min-h-12 px-2 text-[14px] font-bold">{t("고치기")}</button>
                <button type="button" onClick={onRemove} className="min-h-12 px-2 text-[14px] font-bold text-muted">{t("지우기")}</button>
              </>
            ) : <ReportButton targetType="COOK" targetId={c.id} />}
          </span>
        </div>
        {replyOpen && (
          <form onSubmit={sendReply} className="mt-2 flex gap-2">
            <label className="flex-1"><span className="sr-only">{t("답글")}</span>
              <input value={reply} maxLength={300} onChange={(e) => setReply(e.target.value)} placeholder={t("고마운 마음을 전해 봐요")} className="h-12 w-full rounded-[14px] border border-line bg-white px-3 text-[15px] outline-none focus:border-fg" /></label>
            <button type="submit" disabled={act.busy || !reply.trim()} className="h-12 rounded-[14px] bg-sage px-4 font-bold text-on-sage disabled:opacity-50">{t("보내기")}</button>
          </form>
        )}
        <ActionError className="mt-2" error={act.error} />
      </div>
    </li>
  );
}

function ReviewForm({ recipe, initial, onCancel, onDone }: { recipe: RecipeDetail; initial?: PublicCook; onCancel: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const act = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  // 고칠 때: 전에 올린 사진 · 영상(빼거나 새로 고르면 바뀐다)
  const [kept, setKept] = useState(initial?.videoUrl ?? initial?.photoUrl ?? null);
  const keptVideo = !!kept && kept === initial?.videoUrl;
  const [isPublic, setPublic] = useState(true);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  if (!user) {
    return <p className="mt-3 rounded-[20px] bg-stone p-4 text-[15px]"><Link href={`/login?next=${encodeURIComponent(pathname ?? "/")}`} className="font-bold underline">{t("로그인")}</Link>{t("하면 후기를 쓸 수 있어요.")}</p>;
  }
  const isVideo = !!file && file.type.startsWith("video/");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await act.run(async () => {
      let photoUploadId: string | undefined, videoUploadId: string | undefined;
      if (file) {
        const up = await uploadFile(file, isVideo ? "COOK_VIDEO" : "COOK_PHOTO");
        if (isVideo) videoUploadId = up.id; else photoUploadId = up.id;
      }
      const b = { rating: rating || undefined, comment: comment.trim() || undefined, photoUploadId, videoUploadId, public: isPublic };
      if (initial) await api.cooks.update(initial.id, { ...b, removeMedia: !kept });
      else await api.cooks.createV3({ recipeId: recipe.id, ...b });
      return true;
    });
    if (ok) onDone();
  }

  const empty = !rating && !comment.trim() && !file && !kept;

  return (
    <form onSubmit={submit} className="card anim-fade mt-3 space-y-4 p-[18px]">
      <div><p className="text-[15px] font-bold">{t("별점")}</p><StarInput value={rating} onChange={setRating} /></div>
      <label className="block">
        <span className="mb-1 block text-[15px] font-bold">{t("후기")}</span>
        <textarea value={comment} maxLength={500} rows={4} onChange={(e) => setComment(e.target.value)} placeholder={t("맛은 어땠는지, 바꿔 본 재료나 알려 주고 싶은 점을 적어 주세요.")} className="block w-full rounded-[16px] border border-line bg-white px-4 py-3 text-[16px] outline-none focus:border-fg" />
        <span className="mt-1 block text-right text-[13px] tabular-nums text-muted">{comment.length} / 500</span>
      </label>
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("사진이나 짧은 영상")} <span className="text-[13px] font-normal text-muted">{t("(안 해도 돼요)")}</span></p>
        {kept && !preview ? (
          <div className="relative w-40 overflow-hidden rounded-[14px]">
            {keptVideo ? <video src={kept} muted playsInline className="aspect-square w-full object-cover" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={kept} alt={t("전에 올린 사진")} className="aspect-square w-full object-cover" />}
            <button type="button" onClick={() => setKept(null)} className="absolute right-1 top-1 min-h-12 rounded-[14px] on-photo px-3 text-[13px] font-bold">{t("빼기")}</button>
          </div>
        ) : preview ? (
          <div className="relative w-40 overflow-hidden rounded-[14px]">
            {isVideo ? <video src={preview} muted playsInline className="aspect-square w-full object-cover" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={preview} alt={t("고른 사진")} className="aspect-square w-full object-cover" />}
            <button type="button" onClick={() => { setFile(null); setPreview(null); }} className="absolute right-1 top-1 min-h-12 rounded-[14px] on-photo px-3 text-[13px] font-bold">{t("빼기")}</button>
          </div>
        ) : (
          <FilePick accept="image/jpeg,image/png,image/webp,image/heic,video/mp4" icon="📷" label={t("사진·영상 고르기")} onPick={(fs) => { setFile(fs[0]); setPreview(URL.createObjectURL(fs[0])); }} />
        )}
      </div>
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span><span className="block text-[15px] font-bold">{t("모두에게 보여 주기")}</span><span className="block text-[13px] text-muted">{t("끄면 내 기록에만 남아요.")}</span></span>
        <input type="checkbox" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} className="h-6 w-6 accent-[#f7be2b]" />
      </label>
      <ActionError error={act.error} />
      <PrimaryButton type="submit" disabled={act.busy || empty} accent={false}>{act.busy ? t("올리는 중…") : initial ? t("고친 후기 저장하기") : t("후기 남기기")}</PrimaryButton>
      <button type="button" onClick={onCancel} className="min-h-12 w-full font-bold text-muted">{t("취소")}</button>
    </form>
  );
}
