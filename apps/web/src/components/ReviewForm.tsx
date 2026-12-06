"use client";

import { useState } from "react";
import type { ProductReview } from "@sotdam/shared";
import { uploadFile } from "@/lib/upload";
import { inputCls } from "./ui";
import { ActionError, FilePick, StarInput, useAction } from "./v3ui";
import { PrimaryButton } from "./ui";
import { TesterBadge } from "./v4ui";
import { dateText } from "@/lib/format";
import { t } from "@sotdam/shared";

/** 상품 리뷰 쓰기(별점 + 글 + 사진 선택). 체험단 리뷰면 '체험단' 표시가 붙는다는 안내를 보여 준다. */
export function ReviewForm({ onSubmit, tester, withPhoto, submitLabel = t("리뷰 올리기") }: {
  onSubmit: (b: { rating: number; text: string; photoUploadId?: string }) => Promise<unknown>;
  tester?: boolean; withPhoto?: boolean; submitLabel?: string;
}) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const up = useAction();
  const act = useAction();
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) { act.setError(new Error(t("별점을 골라 주세요."))); return; }
    if (text.trim().length < 10) { act.setError(new Error(t("10자 이상 적어 주세요."))); return; }
    const r = await act.run(() => onSubmit({ rating, text: text.trim(), photoUploadId: photo?.id }));
    if (r !== undefined) setDone(true);
  }
  if (done) return <p role="status" className="rounded-[14px] bg-stone px-4 py-3 font-semibold">{t("리뷰를 올렸어요. 고마워요!")}</p>;
  return (
    <form onSubmit={submit} className="space-y-3">
      <StarInput value={rating} onChange={setRating} />
      <label className="block">
        <span className="sr-only">{t("리뷰")}</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={4} placeholder={t("써 보니 어땠나요? 좋았던 점, 아쉬운 점을 적어 주세요.")}
          className={`${inputCls} h-auto py-3`} />
      </label>
      {withPhoto && (
        <div className="flex flex-wrap items-center gap-3">
          <FilePick accept="image/*" label={up.busy ? t("올리는 중…") : photo ? t("사진 바꾸기") : t("사진 넣기(선택)")} disabled={up.busy}
            onPick={async ([f]) => { const u = await up.run(() => uploadFile(f, "TESTER_REVIEW")); if (u) setPhoto({ id: u.id, url: u.url }); }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={photo.url} alt={t("올린 사진")} className="h-16 w-16 rounded-[10px] object-cover" />}
          <ActionError error={up.error} />
        </div>
      )}
      {tester && <p className="text-[13px] text-muted">{t("체험단 리뷰에는 ‘체험단’ 표시가 붙어요(상품을 무료로 받았다는 뜻이에요).")}</p>}
      <PrimaryButton type="submit" disabled={act.busy} accent={false}>{act.busy ? t("올리는 중…") : submitLabel}</PrimaryButton>
      <ActionError error={act.error} />
    </form>
  );
}

export function ReviewItem({ r }: { r: ProductReview }) {
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{r.user.displayName}</span>
        {r.tester && <TesterBadge />}
        <span aria-label={t("별점 {n}점", { n: r.rating })} className="text-star">{"★".repeat(r.rating)}<span className="text-white/20">{"★".repeat(Math.max(0, 5 - r.rating))}</span></span>
        <span className="text-[13px] text-muted">{dateText(r.createdAt)}</span>
      </div>
      <p className="mt-1 whitespace-pre-line text-[15px]">{r.text}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {r.photoUrl && <img src={r.photoUrl} alt={t("리뷰 사진")} loading="lazy" className="mt-2 h-28 w-28 rounded-[14px] object-cover" />}
    </li>
  );
}
