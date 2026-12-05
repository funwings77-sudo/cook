"use client";
import { useState } from "react";
import { categoryLabel, countryName, levelLabel, type RecipeCard } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Modal, Notice, PageHeader } from "@/components/ui";
import { api, errorMessage, WEB_URL } from "@/lib/api";
import { accessLabel, allergenLabel, courseLabel, dietLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function ModerationPage() {
  const queue = useLoad(() => api.master.moderation(), []);
  const [verified, setVerified] = useState<Record<number, boolean>>({});
  const [busyId, setBusyId] = useState<number>();
  const [rowError, setRowError] = useState<Record<number, string>>({});
  const [rejecting, setRejecting] = useState<RecipeCard>();
  const [reason, setReason] = useState("");
  const [rejectError, setRejectError] = useState<string>();
  const [done, setDone] = useState<string>();

  const remove = (id: number) => queue.setData((prev) => (prev ?? []).filter((r) => r.id !== id));

  async function approve(r: RecipeCard) {
    setBusyId(r.id); setRowError((e) => ({ ...e, [r.id]: "" }));
    try {
      await api.master.approve(r.id, { verified: !!verified[r.id] });
      remove(r.id);
      setDone(`'${r.title}'을(를) 승인했어요${verified[r.id] ? " (검증됨)" : ""}.`);
    } catch (e) { setRowError((x) => ({ ...x, [r.id]: errorMessage(e) })); }
    finally { setBusyId(undefined); }
  }

  async function reject() {
    if (!rejecting) return;
    if (reason.trim().length < 5) { setRejectError("크리에이터가 고칠 수 있도록 사유를 5자 이상 써 주세요."); return; }
    setBusyId(rejecting.id); setRejectError(undefined);
    try {
      await api.master.reject(rejecting.id, reason.trim());
      remove(rejecting.id);
      setDone(`'${rejecting.title}'을(를) 반려했어요.`);
      setRejecting(undefined); setReason("");
    } catch (e) { setRejectError(errorMessage(e)); }
    finally { setBusyId(undefined); }
  }

  const QUICK = ["단계 문장이 다른 사이트와 같아요", "사진 출처가 확인되지 않아요", "안전 안내(불·칼·날고기)가 빠졌어요", "재료 분량이 맞지 않아요"];

  return (
    <>
      <PageHeader title="검수 큐" desc="독창성(남의 문장·사진 금지), 안전(증류·독성 원료 금지, 위험 단계 안내), 따라 하기 쉬움을 확인해요." actions={<Button variant="outline" onClick={queue.reload}>새로고침</Button>} />
      {done && <div className="mb-3"><Notice tone="ok">{done}</Notice></div>}
      <Async state={queue} rows={6} empty={(d) => (d.length === 0 ? <Empty title="검수 대기 중인 레시피가 없어요" desc="새로 올라오면 여기에 보여요." /> : null)}>
        {(d) => (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {d.map((r) => (
              <li key={r.id}>
                <Card className="flex h-full flex-col" pad={false}>
                  <div className="aspect-[16/9] overflow-hidden rounded-t-[18px] bg-stone">
                    {r.coverUrl && <img src={r.coverUrl} alt={`${r.title} 대표 사진`} className="size-full object-cover" />}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap gap-1">
                      <Badge>{countryName[r.country] ?? r.country}</Badge>
                      <Badge>{categoryLabel[r.category]}</Badge>
                      <Badge>{levelLabel[r.level]}</Badge>
                      <Badge>{r.minutes}분</Badge>
                      <Badge tone={r.access === "FREE" ? "neutral" : "saffron"}>{accessLabel[r.access]}{r.access === "PAID" && r.priceKrw ? ` ${won(r.priceKrw)}` : ""}</Badge>
                      {r.adultOnly && <Badge tone="tomato">성인 전용</Badge>}
                    </div>
                    <h3 className="mt-2 font-serif text-[18px] font-bold leading-snug">{r.title}</h3>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {r.creator.displayName} @{r.creator.handle} · {r.creator.kind === "BUSINESS" ? "사업자" : "개인"} · 재료 {r.totalIngredients}개
                    </p>
                    {(r.allergens?.length || r.diets?.length || r.costPerServingKrw != null || r.course) ? (
                      <div className="mt-2 rounded-[12px] border border-line px-3 py-2 text-[12px] leading-relaxed">
                        <p className="font-semibold text-muted">자동 계산(추정)</p>
                        {r.course && <p>식단 역할: {courseLabel[r.course] ?? r.course}</p>}
                        {r.costPerServingKrw != null && <p>1인분 재료비: 약 {won(r.costPerServingKrw)}</p>}
                        {!!r.allergens?.length && <p>알레르기: {r.allergens.map((a) => allergenLabel[a] ?? a).join(", ")}</p>}
                        {!!r.diets?.length && <p>식단: {r.diets.map((x) => dietLabel[x] ?? x).join(", ")}</p>}
                      </div>
                    ) : null}
                    <a className="mt-1 text-[13px] font-semibold text-olive underline-offset-2 hover:underline" href={`${WEB_URL}/recipes/${r.slug || r.id}`} target="_blank" rel="noreferrer">
                      사용자 화면에서 미리보기 ↗
                    </a>
                    <div className="mt-auto pt-4">
                      <label className="mb-3 flex cursor-pointer items-center gap-2 text-[14px]">
                        <input type="checkbox" className="size-4 accent-olive" checked={!!verified[r.id]} onChange={(e) => setVerified({ ...verified, [r.id]: e.target.checked })} />
                        <span className="font-semibold">검증됨</span>
                        <span className="text-[12px] text-muted">전문가가 직접 확인(구독 점수 ×1.2)</span>
                      </label>
                      {rowError[r.id] && <p className="mb-2 text-[13px] text-ink" role="alert">{rowError[r.id]}</p>}
                      <div className="flex gap-2">
                        <Button variant="dark" className="flex-1" busy={busyId === r.id && !rejecting} disabled={busyId !== undefined} onClick={() => approve(r)}>승인</Button>
                        <Button variant="outline" className="flex-1" disabled={busyId !== undefined} onClick={() => { setRejecting(r); setReason(""); setRejectError(undefined); }}>반려</Button>
                      </div>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </Async>

      <Modal open={!!rejecting} onClose={() => setRejecting(undefined)} title={`반려 · ${rejecting?.title ?? ""}`} footer={<>
        <Button variant="ghost" onClick={() => setRejecting(undefined)}>취소</Button>
        <Button variant="dark" onClick={reject} busy={busyId === rejecting?.id} disabled={!reason.trim()}>반려하기</Button>
      </>}>
        <label htmlFor="reason" className="label">반려 사유 (필수, 크리에이터에게 그대로 보여요)</label>
        <textarea id="reason" className="input min-h-28" value={reason} onChange={(e) => setReason(e.target.value)} required />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <button key={q} type="button" className="rounded-full border border-line bg-stone px-2.5 py-1 text-[12px] hover:bg-white" onClick={() => setReason((r) => (r ? `${r}\n${q}` : q))}>{q}</button>
          ))}
        </div>
        {rejectError && <div className="mt-3"><Notice tone="neutral">{rejectError}</Notice></div>}
      </Modal>
    </>
  );
}
