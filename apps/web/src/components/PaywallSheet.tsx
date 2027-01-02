"use client";

import Link from "next/link";
import { won, t } from "@sotdam/shared";
import { useAuth } from "@/lib/auth";
import { useCheckout } from "@/lib/checkout";
import { Sheet } from "./Sheet";
import { PrimaryButton } from "./ui";
import { CheckIcon } from "@/components/Icons";

/** 기능을 누르는 순간 한 번만 뜨는 구독 안내 시트. 화면을 가리는 팝업은 쓰지 않는다. */
export function PaywallSheet({ open, onClose, reason, purchase, onPurchased, title = t("더 보려면 구독이 필요해요"), perks }: {
  open: boolean; onClose: () => void; reason: string;
  purchase?: { kind?: "RECIPE" | "CLASS"; targetId?: number; recipeId?: number; priceKrw: number; label?: string };
  onPurchased?: () => void;
  title?: string;
  perks?: string[];
}) {
  const { user } = useAuth();
  const checkout = useCheckout();

  async function buy() {
    if (!purchase) return;
    const targetId = purchase.targetId ?? purchase.recipeId;
    if (!targetId) return;
    await checkout.start({ kind: purchase.kind ?? "RECIPE", targetId }, { loggedIn: !!user, onDone: () => onPurchased?.() });
  }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="text-[15px] leading-[22px] text-muted">{reason}</p>
      <ul className="mt-4 space-y-[7px] rounded-[18px] bg-sd-brand-weak px-4 py-3.5 text-[15px] leading-[22px]">
        {(perks ?? [t("모든 구독 레시피의 전체 단계"), t("가진 재료로 AI 추천 더 많이"), t("광고 없이 보기")]).map((p) => <li key={p}><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{p}</li>)}
      </ul>
      <div className="mt-5 space-y-2">
        <PrimaryButton href="/pricing">{t("요금제 보기")}</PrimaryButton>
        {purchase && (
          <button type="button" onClick={buy} disabled={checkout.busy} className="min-h-[54px] w-full rounded-[17px] border border-line bg-white px-5 text-[16px] font-semibold disabled:opacity-50">
            {checkout.busy ? t("결제를 준비하는 중…") : `${purchase.label ?? t("이 레시피만 사기")}, ${won(purchase.priceKrw)}`}
          </button>
        )}
        {checkout.error && <p role="alert" className="text-center text-[15px]">{checkout.error}</p>}
        <p className="text-center text-[13px] text-muted">{t("결제 전에 한 번 더 확인해요. 구독은 언제든")} <Link href="/me" className="underline">{t("나")}</Link>{t("에서 해지할 수 있어요.")}</p>
      </div>
    </Sheet>
  );
}
