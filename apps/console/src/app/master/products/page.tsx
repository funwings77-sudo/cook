"use client";
import { useState } from "react";
import type { Product } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, PageHeader, TableWrap } from "@/components/ui";
import { rowBtn } from "@/components/v4";
import { api, errorMessage } from "@/lib/api";
import { allergenLabel, num, productCategoryLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

export default function ProductReviewPage() {
  const list = useLoad(() => api.master.pendingProducts(), []);
  const [target, setTarget] = useState<{ p: Product; approve: boolean }>();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function review() {
    if (!target) return;
    setError(undefined);
    if (!target.approve && !note.trim()) { setError("반려 사유를 적어 주세요. 판매자에게 그대로 전달돼요."); return; }
    setBusy(true);
    try {
      await api.master.reviewProduct(target.p.id, { approve: target.approve, note: note.trim() || undefined });
      list.setData((prev) => (prev ?? []).filter((x) => x.id !== target.p.id));
      setTarget(undefined);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="입점 심사" desc="새로 올라온 상품을 확인해요. 승인하면 마켓에 보이고, 반려하면 사유와 함께 판매자에게 알려요. 상품 정보(원재료·알레르기·성인 판매), 과장 표현, 사진을 확인해 주세요." />
      <Card pad={false}>
        <Async state={list} empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="심사 대기 중인 상품이 없어요" /></div> : null)}>
          {(d) => (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>상품</th><th>판매자</th><th>카테고리</th><th className="num">가격</th><th>정보</th><th>판매 대상</th><th className="text-right">심사</th></tr></thead>
                <tbody>
                  {d.map((p) => (
                    <tr key={p.id}>
                      <td><div className="flex items-center gap-3">
                        {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-12 rounded-[10px] bg-stone object-cover" /> : <span className="size-12 rounded-[10px] bg-stone" aria-hidden />}
                        <div className="min-w-0"><p className="font-semibold">{p.title}</p><p className="text-[12px] text-muted">#{p.id}{p.barcode ? ` · 바코드 ${p.barcode}` : ""}</p></div>
                      </div></td>
                      <td className="whitespace-nowrap">{p.seller.displayName}</td>
                      <td className="whitespace-nowrap">{productCategoryLabel[p.category]}</td>
                      <td className="num">{won(p.priceKrw)}</td>
                      <td className="max-w-[260px] text-[12px] text-muted">
                        {p.netGrams ? `${num(p.netGrams)}g` : "내용량 없음"}
                        {p.allergens?.length ? ` · 알레르기 ${p.allergens.map((a) => allergenLabel[a] ?? a).join(", ")}` : ""}
                        {p.ingredientsText ? <><br />원재료: {p.ingredientsText}</> : null}
                      </td>
                      <td>{p.adultOnly ? <Badge tone="tomato">성인만</Badge> : <span className="text-muted">전체</span>}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button className={rowBtn} variant="dark" onClick={() => { setTarget({ p, approve: true }); setNote(""); setError(undefined); }}>승인</Button>
                          <Button className={rowBtn} variant="outline" onClick={() => { setTarget({ p, approve: false }); setNote(""); setError(undefined); }}>반려</Button>
                        </div>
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
        title={target?.approve ? "이 상품을 승인할까요?" : "이 상품을 반려할까요?"}
        confirmLabel={target?.approve ? "승인" : "반려"}
        busy={busy}
        error={error}
        onConfirm={review}
        onClose={() => setTarget(undefined)}
        effects={target?.approve ? ["바로 마켓과 레시피 재료 담기에 보여요.", "판매자에게 승인 알림이 가요."] : ["마켓에 보이지 않아요.", "판매자에게 사유와 함께 알림이 가요."]}
      >
        <p><b>{target?.p.title}</b> · {target?.p.seller.displayName}</p>
        <Field label={target?.approve ? "메모(선택)" : "반려 사유(필수)"} help={target?.approve ? undefined : "무엇을 고치면 되는지 적어 주세요."}>
          <textarea className="input min-h-20" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </>
  );
}
