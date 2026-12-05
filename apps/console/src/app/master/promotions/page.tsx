"use client";
import { useState } from "react";
import type { Promotion, PromotionStatus } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, PageHeader, TableWrap } from "@/components/ui";
import { AdLabel, rowBtn, Tabs } from "@/components/v4";
import { api, errorMessage } from "@/lib/api";
import { dateLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { promoStatusLabel, promoStatusTone } from "@/lib/v4";

type Filter = "PENDING" | "ALL";

export default function PromotionReviewPage() {
  const [tab, setTab] = useState<Filter>("PENDING");
  const list = useLoad(() => api.master.promotions(tab === "PENDING" ? "PENDING" : undefined), [tab]);
  const [target, setTarget] = useState<{ p: Promotion; approve: boolean }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function review() {
    if (!target) return;
    setBusy(true); setError(undefined);
    try {
      const r = await api.master.reviewPromotion(target.p.id, target.approve);
      const status: PromotionStatus = r?.status ?? (target.approve ? "ACTIVE" : "REJECTED");
      list.setData((prev) => (prev ?? []).map((x) => (x.id === target.p.id ? { ...x, status } : x)).filter((x) => tab === "ALL" || x.status === "PENDING"));
      setTarget(undefined);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="판촉 심사" desc="사업자가 낸 할인 쿠폰을 확인해요. 할인액이 실제 가격과 맞는지, 쿠폰 이름에 과장 표현이 없는지, 성인 대상 상품(술)인지 확인해 주세요. 쿠폰은 항상 '광고' 표시와 함께 보여요." />
      <Tabs label="상태" value={tab} onChange={setTab} items={[{ value: "PENDING", label: "심사 대기" }, { value: "ALL", label: "전체" }]} />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title={tab === "PENDING" ? "심사 대기 중인 쿠폰이 없어요" : "쿠폰이 없어요"} /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>쿠폰</th><th>사업자</th><th className="num">상품 가격</th><th className="num">할인</th><th className="num">남은 수량</th><th>기간</th><th>상태</th><th className="text-right">심사</th></tr></thead>
                <tbody>
                  {d.map((p) => (
                    <tr key={p.id}>
                      <td><div className="flex items-center gap-3">
                        {p.product.imageUrl ? <img src={p.product.imageUrl} alt="" className="size-10 rounded-[10px] bg-stone object-cover" /> : <span className="size-10 rounded-[10px] bg-stone" aria-hidden />}
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-semibold"><AdLabel />{p.title}</p>
                          <p className="text-[12px] text-muted">{p.product.title}{p.product.adultOnly ? " · 성인만" : ""}</p>
                        </div>
                      </div></td>
                      <td className="whitespace-nowrap">{p.brand.displayName}</td>
                      <td className="num">{won(p.product.priceKrw)}</td>
                      <td className="num whitespace-nowrap">{won(p.discountKrw)}{p.minQty > 1 && <><br /><span className="text-[12px] text-muted">{p.minQty}개 이상</span></>}</td>
                      <td className="num">{num(p.remaining)}</td>
                      <td className="whitespace-nowrap text-[13px] text-muted">{dateLabel(p.startsAt)}<br />~ {dateLabel(p.endsAt)}</td>
                      <td><Badge tone={promoStatusTone[p.status]}>{promoStatusLabel[p.status]}</Badge></td>
                      <td className="text-right">
                        {p.status === "PENDING" ? (
                          <div className="flex justify-end gap-1">
                            <Button className={rowBtn} variant="dark" onClick={() => { setTarget({ p, approve: true }); setError(undefined); }}>승인</Button>
                            <Button className={rowBtn} variant="outline" onClick={() => { setTarget({ p, approve: false }); setError(undefined); }}>반려</Button>
                          </div>
                        ) : <span className="text-[12px] text-muted">완료</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Async>
      </Card>
      <ConfirmDialog
        open={!!target}
        title={target?.approve ? "이 쿠폰을 승인할까요?" : "이 쿠폰을 반려할까요?"}
        confirmLabel={target?.approve ? "승인" : "반려"}
        busy={busy}
        error={error}
        onConfirm={review}
        onClose={() => setTarget(undefined)}
        effects={target?.approve
          ? ["시작일부터 상품·레시피 화면에 '광고' 표시와 함께 보여요.", "쓰인 주문 금액의 5%가 사업자 정산에서 성과 수수료로 빠져요."]
          : ["사업자에게 반려 상태로 보여요."]}
      >
        <p><b>{target?.p.brand.displayName}</b> · {target?.p.title}</p>
      </ConfirmDialog>
    </>
  );
}
