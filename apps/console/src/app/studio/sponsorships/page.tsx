"use client";
import { useState } from "react";
import { categoryLabel, type Category, type SponsorApplication, type SponsorBrief } from "@sotdam/shared";
import { Async, Badge, Button, Card, Empty, Field, Modal, Notice, PageHeader, Pager, ResultCard, TableWrap } from "@/components/ui";
import { AdLabel, CreatorOnly, RecipeChecklist, rowBtn, Tabs } from "@/components/v4";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { dateLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { SPONSOR_CREATOR_SHARE, sponsorshipStatusLabel, sponsorshipStatusTone } from "@/lib/v4";

const share = (fee: number) => Math.round(fee * SPONSOR_CREATOR_SHARE);

export default function SponsorshipsPage() {
  return <CreatorOnly><Sponsorships /></CreatorOnly>;
}

function Sponsorships() {
  const [tab, setTab] = useState<"MARKET" | "MINE">("MARKET");
  return (
    <>
      <PageHeader
        title="협찬"
        desc={`브랜드가 올린 협찬 공고에 지원하고, 수락되면 레시피를 제출해요. 협찬비의 ${Math.round(SPONSOR_CREATOR_SHARE * 100)}%가 크리에이터 몫이고, 협찬 레시피에는 항상 '광고' 표시가 붙어요.`}
      />
      <Tabs label="협찬 화면" value={tab} onChange={setTab} items={[{ value: "MARKET", label: "공고 찾기" }, { value: "MINE", label: "내 협찬" }]} />
      {tab === "MARKET" ? <Market /> : <Mine />}
    </>
  );
}

function Market() {
  const [category, setCategory] = useState<Category | "">("");
  const [page, setPage] = useState(0);
  const market = useLoad(() => api.studio.briefMarket({ category: category || undefined, page }), [category, page]);
  const recipes = useLoad(() => api.studio.recipes(), []);
  const [applying, setApplying] = useState<SponsorBrief>();
  const [pitch, setPitch] = useState("");
  const [samples, setSamples] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fe, setFe] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string>();

  async function apply() {
    if (!applying) return;
    setError(undefined); setFe({});
    if (!pitch.trim()) { setError("제안을 써 주세요."); return; }
    setBusy(true);
    try {
      await api.studio.applyBrief(applying.id, { pitch: pitch.trim(), sampleRecipeIds: samples });
      market.reload();
      setDone(`'${applying.title}'에 지원했어요. 결과는 알림으로 알려 드려요.`);
      setApplying(undefined);
    } catch (e) { setError(errorMessage(e)); setFe(fieldErrors(e)); }
    finally { setBusy(false); }
  }

  const published = (recipes.data ?? []).filter((r) => r.status === "PUBLISHED");

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Field label="분류" className="w-48">
          <select className="input" value={category} onChange={(e) => { setCategory(e.target.value as Category | ""); setPage(0); }}>
            <option value="">전체</option>
            {(Object.keys(categoryLabel) as Category[]).map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
          </select>
        </Field>
      </div>
      {done && <div className="mb-3"><Notice tone="ok">{done}</Notice></div>}
      <Async state={market} empty={(d) => (d.items.length === 0 ? <Empty title="지금 모집 중인 협찬 공고가 없어요" desc="새 공고가 올라오면 여기에 보여요." /> : null)}>
        {(d) => (
          <>
            <div className="grid gap-3 lg:grid-cols-2">
              {d.items.map((b) => (
                <ResultCard
                  key={b.id}
                  title={<span className="inline-flex items-center gap-1.5"><AdLabel />{b.title}</span>}
                  summary={`${b.brand.displayName} · 지원 마감 ${dateLabel(b.applyBy)} · 제출 기한 ${dateLabel(b.deliverBy)}`}
                  badge={b.appliedByMe ? <Badge tone="sage">지원함</Badge> : <Badge tone="olive">{num(b.slots - b.acceptedCount)}자리 남음</Badge>}
                  actions={!b.appliedByMe && (
                    <Button className={rowBtn} variant="dark" onClick={() => { setApplying(b); setPitch(""); setSamples([]); setError(undefined); setDone(undefined); }}>지원하기</Button>
                  )}
                >
                  <p className="text-[14px]">협찬비 <b>{won(b.feeKrw)}</b> · 내 몫 <b className="text-olive">{won(share(b.feeKrw))}</b> <span className="text-muted">(85%)</span></p>
                  <p className="mt-1 line-clamp-3 whitespace-pre-line text-[13px] text-muted">{b.description}</p>
                  {b.product && <p className="mt-1 text-[13px]">상품: {b.product.title}</p>}
                  {b.requirements.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[13px]">{b.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  )}
                </ResultCard>
              ))}
            </div>
            <Pager page={d.page} size={d.size} total={d.total} onPage={setPage} />
          </>
        )}
      </Async>

      <Modal wide open={!!applying} onClose={() => setApplying(undefined)} title="협찬 지원" footer={<>
        <Button variant="ghost" className="min-h-12" onClick={() => setApplying(undefined)}>취소</Button>
        <Button variant="dark" size="lg" onClick={apply} busy={busy}>지원하기</Button>
      </>}>
        {applying && (
          <div className="space-y-4">
            <p className="text-[14px]"><b>{applying.title}</b> · {applying.brand.displayName} · 수락되면 내 몫 <b>{won(share(applying.feeKrw))}</b></p>
            <Field label="제안" error={fe.pitch} help="어떤 레시피를 어떻게 만들지, 왜 내가 잘 맞는지 짧게 써 주세요.">
              <textarea className="input min-h-28" maxLength={1000} value={pitch} onChange={(e) => setPitch(e.target.value)} />
            </Field>
            <Field label={`대표 레시피(선택, 3개까지 · ${samples.length}/3)`} help={recipes.error ? "레시피 목록을 불러오지 못했어요." : "공개된 내 레시피 중에서 골라요."}>
              <RecipeChecklist name="대표 레시피" recipes={published} value={samples} onChange={setSamples} max={3} />
            </Field>
            {error && <Notice tone="neutral">{error}</Notice>}
          </div>
        )}
      </Modal>
    </>
  );
}

function Mine() {
  const list = useLoad(() => api.studio.mySponsorships(), []);
  const recipes = useLoad(() => api.studio.recipes(), []);
  const [delivering, setDelivering] = useState<SponsorApplication>();
  const [recipeId, setRecipeId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const usable = (recipes.data ?? []).filter((r) => r.status !== "PRIVATE" && r.status !== "HIDDEN");

  async function deliver() {
    if (!delivering) return;
    setError(undefined);
    if (!recipeId) { setError("제출할 레시피를 골라 주세요."); return; }
    setBusy(true);
    try {
      const a = await api.studio.deliver(delivering.id, Number(recipeId));
      list.setData((prev) => (prev ?? []).map((x) => (x.id === a.id ? a : x)));
      setDelivering(undefined);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 지원한 협찬이 없어요" desc="'공고 찾기'에서 마음에 드는 공고에 지원해 보세요." /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>공고</th><th>상태</th><th className="num">내 몫(85%)</th><th>제출 기한</th><th>제출 레시피</th><th className="text-right">할 일</th></tr></thead>
                <tbody>
                  {d.map((a) => (
                    <tr key={a.id}>
                      <td><p className="flex items-center gap-1.5 font-semibold"><AdLabel />{a.brief.title}</p><p className="text-[12px] text-muted">{a.brief.brand.displayName}</p></td>
                      <td><Badge tone={sponsorshipStatusTone[a.status]}>{sponsorshipStatusLabel[a.status]}</Badge></td>
                      <td className="num">{won(share(a.brief.feeKrw))}<br /><span className="text-[12px] text-muted">협찬비 {won(a.brief.feeKrw)}</span></td>
                      <td className="whitespace-nowrap text-[13px]">{dateLabel(a.brief.deliverBy)}</td>
                      <td className="text-[13px]">{a.deliveredRecipe ? a.deliveredRecipe.title : <span className="text-muted">–</span>}</td>
                      <td className="text-right">
                        {a.status === "ACCEPTED"
                          ? <Button className={rowBtn} variant="dark" onClick={() => { setDelivering(a); setRecipeId(""); setError(undefined); }}>레시피 제출</Button>
                          : a.status === "ACCEPTED_UNPAID" ? <span className="text-[12px] text-muted">브랜드 결제 대기</span>
                          : a.status === "DELIVERED" ? <span className="text-[12px] text-muted">검수 통과하면 정산</span>
                          : <span className="text-[12px] text-muted">–</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>

      <Modal open={!!delivering} onClose={() => setDelivering(undefined)} title="협찬 레시피 제출" footer={<>
        <Button variant="ghost" className="min-h-12" onClick={() => setDelivering(undefined)}>취소</Button>
        <Button variant="dark" size="lg" onClick={deliver} busy={busy}>제출</Button>
      </>}>
        {delivering && (
          <div className="space-y-3">
            <p className="text-[14px]"><b>{delivering.brief.title}</b> · {delivering.brief.brand.displayName}</p>
            {delivering.brief.requirements.length > 0 && (
              <div className="rounded-[14px] border border-line p-3 text-[13px]">
                <p className="font-bold">요구 사항</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">{delivering.brief.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>
              </div>
            )}
            <Field label="내 레시피" help={recipes.error ? "레시피 목록을 불러오지 못했어요." : "검수를 통과하면 완료되고, 다음 정산에 협찬비의 85%가 들어가요."}>
              <select className="input" value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
                <option value="">레시피를 골라 주세요</option>
                {usable.map((r) => <option key={r.id} value={r.id}>{r.title || "(제목 없음)"}</option>)}
              </select>
            </Field>
            <Notice tone="info">제출한 레시피에는 &apos;광고 · {delivering.brief.brand.displayName} 협찬&apos; 표시가 붙어요.</Notice>
            {error && <Notice tone="neutral">{error}</Notice>}
          </div>
        )}
      </Modal>
    </>
  );
}
