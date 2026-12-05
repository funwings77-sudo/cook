"use client";
import { useState } from "react";
import { categoryLabel } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, PageHeader, TableWrap } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { campaignStatusLabel, campaignStatusTone, dateLabel, placementLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type Row = Awaited<ReturnType<typeof api.master.campaigns>>[number];

export default function CampaignReviewPage() {
  const list = useLoad(() => api.master.campaigns(), []);
  const [tab, setTab] = useState<"PENDING" | "ALL">("PENDING");
  const [target, setTarget] = useState<{ row: Row; approve: boolean }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function review() {
    if (!target) return;
    setBusy(true); setError(undefined);
    try {
      await api.master.reviewCampaign(target.row.id, target.approve);
      list.setData((prev) => (prev ?? []).map((c) => (c.id === target.row.id ? { ...c, status: target.approve ? "ACTIVE" : "REJECTED" } : c)));
      setTarget(undefined);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="광고 심사" desc="과장 표현, 성인 대상 상품(술)의 타깃, 랜딩 연결, 이미지 권리를 확인해요. 승인된 광고도 요리 모드에는 나오지 않아요." />
      <div className="mb-3 flex gap-1.5" role="tablist">
        {(["PENDING", "ALL"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${tab === t ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
            {t === "PENDING" ? `심사 대기 ${list.data ? list.data.filter((c) => c.status === "PENDING").length : ""}` : "전체"}
          </button>
        ))}
      </div>
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="캠페인이 없어요" /></div> : null)}>
          {(d) => {
            const rows = tab === "PENDING" ? d.filter((c) => c.status === "PENDING") : d;
            if (rows.length === 0) return <div className="p-4"><Empty title="심사 대기 중인 캠페인이 없어요" /></div>;
            return (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>광고 소재</th><th>광고주</th><th>위치·과금</th><th>대상</th><th className="num">예산(일/총)</th><th>기간</th><th>랜딩</th><th>상태</th><th className="text-right">심사</th></tr></thead>
                  <tbody>
                    {rows.map((c) => (
                      <tr key={c.id}>
                        <td><div className="flex items-center gap-3">
                          {c.imageUrl ? <img src={c.imageUrl} alt="" className="size-12 rounded-[10px] bg-stone object-cover" /> : <span className="size-12 rounded-[10px] bg-stone" />}
                          <div className="min-w-0"><p className="font-semibold">{c.title}</p><p className="text-[12px] text-muted">{c.name}</p></div>
                        </div></td>
                        <td className="whitespace-nowrap">{c.advertiser}</td>
                        <td className="whitespace-nowrap text-[13px]">{placementLabel[c.placement]}<br /><span className="text-muted">{c.billing}</span></td>
                        <td className="text-[13px]">
                          {c.targetCategory ? categoryLabel[c.targetCategory] : <span className="text-muted">전체</span>}
                          {c.targeting?.ingredientSlugs?.length ? <div className="text-[12px] text-muted">재료 {c.targeting.ingredientSlugs.join(", ")}</div> : null}
                          {c.targeting?.countries?.length ? <div className="text-[12px] text-muted">나라 {c.targeting.countries.join(", ")}</div> : null}
                          {c.targeting?.regions?.length ? <div className="text-[12px] text-muted">지역 {c.targeting.regions.join(", ")}</div> : null}
                        </td>
                        <td className="num text-[13px]">{won(c.dailyBudgetKrw)}<br /><span className="text-muted">{won(c.totalBudgetKrw)}</span></td>
                        <td className="whitespace-nowrap text-[13px] text-muted">{dateLabel(c.startDate)}<br />~ {dateLabel(c.endDate)}</td>
                        <td className="whitespace-nowrap text-[13px]">
                          {c.landingRecipeId && <div>레시피 #{c.landingRecipeId}</div>}
                          {c.landingProductId && <div>상품 #{c.landingProductId}</div>}
                          {!c.landingRecipeId && !c.landingProductId && <span className="text-muted">없음</span>}
                        </td>
                        <td><Badge tone={campaignStatusTone[c.status]}>{campaignStatusLabel[c.status]}</Badge></td>
                        <td className="text-right">
                          {c.status === "PENDING" ? (
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="dark" onClick={() => { setTarget({ row: c, approve: true }); setError(undefined); }}>승인</Button>
                              <Button size="sm" variant="outline" onClick={() => { setTarget({ row: c, approve: false }); setError(undefined); }}>반려</Button>
                            </div>
                          ) : <span className="text-[12px] text-muted">완료</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            );
          }}
        </Async>
      </Card>
      <ConfirmDialog
        open={!!target}
        title={target?.approve ? "이 캠페인을 승인할까요?" : "이 캠페인을 반려할까요?"}
        confirmLabel={target?.approve ? "승인" : "반려"}
        busy={busy}
        error={error}
        onConfirm={review}
        onClose={() => setTarget(undefined)}
      >
        <p><b>{target?.row.advertiser}</b> · {target?.row.title}</p>
        <p className="text-muted">{target?.approve ? "시작일부터 무료 회원 화면에 '광고' 표시와 함께 노출돼요." : "광고주에게 반려 상태로 보여요. (반려 사유 입력은 API가 아직 지원하지 않아요.)"}</p>
      </ConfirmDialog>
    </>
  );
}
