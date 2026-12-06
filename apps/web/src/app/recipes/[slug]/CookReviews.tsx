"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicCook, RecipeDetail } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dateText } from "@/lib/format";
import { uploadFile } from "@/lib/upload";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { ActionError, FilePick, StarInput, UserName, useAction } from "@/components/v3ui";
import { ReportButton } from "@/components/ReportSheet";
import { HeartIcon } from "@/components/Icons";

/**
 * 공개 조리 인증(후기): 사진·영상·별점·한 줄 + 좋아요 + 크리에이터 답글.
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
      setTotal(p.total); setLoading(false);
    }, (e) => { if (alive) { setError(e); setLoading(false); } });
    return () => { alive = false; };
  }, [recipe.id, page, tick]);

  const replace = (c: PublicCook) => setItems((xs) => xs.map((x) => (x.id === c.id ? c : x)));

  return (
    <section id="cooks" className="glass mt-6 scroll-mt-4 rounded-[18px] p-4" aria-labelledby="cooks-title">
      <div className="flex items-end justify-between gap-3">
        <h2 id="cooks-title" className="dish-title text-[20px]">{t("만든 사람들의 인증")} {total > 0 && <span className="text-[14px] font-semibold text-muted">{t("{n}개", { n: total })}</span>}</h2>
        {!writing && <SecondaryButton onClick={() => setWriting(true)}>📷 {t("인증 남기기")}</SecondaryButton>}
      </div>
      {writing && <ReviewForm recipe={recipe} onCancel={() => setWriting(false)} onDone={() => { setWriting(false); setPage(0); setTick((n) => n + 1); onToast(t("인증을 남겼어요. 고마워요!")); }} />}
      <div className="mt-4">
        {loading && !items.length ? <Skeleton className="h-48" />
          : error && !items.length ? <ErrorState compact error={error} onRetry={() => setTick((n) => n + 1)} />
          : !items.length ? <EmptyState emoji="📷" title={t("아직 인증이 없어요")} body={t("만들어 봤다면 첫 인증을 남겨 봐요.")} />
          : (
            <>
              <ul className="grid gap-4">
                {items.map((c) => <CookItem key={c.id} c={c} isCreator={isCreator} onChange={replace} />)}
              </ul>
              {items.length < total && (
                <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className="mt-4 min-h-12 w-full rounded-[18px] glass font-bold disabled:opacity-50">
                  {loading ? t("불러오는 중…") : t("인증 더 보기")}
                </button>
              )}
            </>
          )}
      </div>
    </section>
  );
}

function CookItem({ c, isCreator, onChange }: { c: PublicCook; isCreator: boolean; onChange: (c: PublicCook) => void }) {
  const { user } = useAuth();
  const act = useAction();
  const [reply, setReply] = useState("");
  const [replyOpen, setReplyOpen] = useState(false);

  async function like() {
    if (!user) { void act.run(() => api.cooks.like(c.id)); return; } // 401 → 로그인으로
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
    <li className="overflow-hidden rounded-[18px] glass">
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
        {c.rating ? <p className="mt-1 text-star" aria-label={t("별점 {n}점", { n: c.rating })}>{"★".repeat(c.rating)}<span className="text-white/20">{"★".repeat(5 - c.rating)}</span></p> : null}
        {c.comment && <p className="mt-1 text-[15px]">{c.comment}</p>}
        {c.creatorReply && (
          <div className="mt-3 rounded-[14px] bg-stone px-3 py-2 text-[14px]">
            <p className="font-bold">{t("크리에이터 답글")}</p>
            <p>{c.creatorReply.text}</p>
          </div>
        )}
        <div className="mt-2 flex items-center justify-between">
          <button type="button" onClick={like} aria-pressed={c.likedByMe} aria-label={t("좋아요 {n}개", { n: c.likes })} className="flex min-h-12 items-center gap-1.5 pr-3 text-[14px] font-semibold">
            <HeartIcon size={20} filled={c.likedByMe} /> {c.likes}
          </button>
          <span className="flex items-center">
            {isCreator && !c.creatorReply && <button type="button" onClick={() => setReplyOpen((o) => !o)} className="min-h-12 px-2 text-[14px] font-bold">{t("답글 달기")}</button>}
            <ReportButton targetType="COOK" targetId={c.id} />
          </span>
        </div>
        {replyOpen && (
          <form onSubmit={sendReply} className="mt-2 flex gap-2">
            <label className="flex-1"><span className="sr-only">{t("답글")}</span>
              <input value={reply} maxLength={300} onChange={(e) => setReply(e.target.value)} placeholder={t("고마운 마음을 전해 봐요")} className="h-12 w-full rounded-[14px] border border-line bg-stone px-3 text-[15px] outline-none focus:border-fg" /></label>
            <button type="submit" disabled={act.busy || !reply.trim()} className="h-12 rounded-full bg-sage px-4 font-bold text-on-sage disabled:opacity-50">{t("보내기")}</button>
          </form>
        )}
        <ActionError className="mt-2" error={act.error} />
      </div>
    </li>
  );
}

function ReviewForm({ recipe, onCancel, onDone }: { recipe: RecipeDetail; onCancel: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const act = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [isPublic, setPublic] = useState(true);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  if (!user) {
    return <p className="mt-3 rounded-[18px] bg-stone p-4 text-[15px]"><Link href={`/login?next=${encodeURIComponent(pathname ?? "/")}`} className="font-bold underline">{t("로그인")}</Link>{t("하면 인증을 남길 수 있어요.")}</p>;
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
      await api.cooks.createV3({ recipeId: recipe.id, rating: rating || undefined, comment: comment.trim() || undefined, photoUploadId, videoUploadId, public: isPublic });
      return true;
    });
    if (ok) onDone();
  }

  return (
    <form onSubmit={submit} className="anim-fade mt-4 space-y-4 rounded-[18px] glass p-5">
      <div>
        <p className="mb-2 text-[15px] font-bold">{t("사진이나 짧은 영상")}</p>
        {preview ? (
          <div className="relative w-40 overflow-hidden rounded-[14px]">
            {isVideo ? <video src={preview} muted playsInline className="aspect-square w-full object-cover" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={preview} alt={t("고른 사진")} className="aspect-square w-full object-cover" />}
            <button type="button" onClick={() => { setFile(null); setPreview(null); }} className="absolute right-1 top-1 min-h-12 rounded-full on-photo px-3 text-[13px] font-bold">{t("빼기")}</button>
          </div>
        ) : (
          <FilePick accept="image/jpeg,image/png,image/webp,image/heic,video/mp4" label={`📷 ${t("사진·영상 고르기")}`} onPick={(fs) => { setFile(fs[0]); setPreview(URL.createObjectURL(fs[0])); }} />
        )}
      </div>
      <div><p className="text-[15px] font-bold">{t("별점")}</p><StarInput value={rating} onChange={setRating} /></div>
      <label className="block">
        <span className="mb-1 block text-[15px] font-bold">{t("한 줄 후기")}</span>
        <input value={comment} maxLength={200} onChange={(e) => setComment(e.target.value)} placeholder={t("예: 아이들이 두 그릇씩 먹었어요")} className="h-14 w-full rounded-[14px] border border-line bg-stone px-4 text-[16px] outline-none focus:border-fg" />
      </label>
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span><span className="block text-[15px] font-bold">{t("모두에게 보여 주기")}</span><span className="block text-[13px] text-muted">{t("끄면 내 기록에만 남아요.")}</span></span>
        <input type="checkbox" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} className="h-6 w-6" />
      </label>
      <ActionError error={act.error} />
      <PrimaryButton type="submit" disabled={act.busy} accent={false}>{act.busy ? t("올리는 중…") : t("인증 남기기")}</PrimaryButton>
      <button type="button" onClick={onCancel} className="min-h-12 w-full font-bold text-muted">{t("취소")}</button>
    </form>
  );
}
