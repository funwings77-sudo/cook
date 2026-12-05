"use client";
import { api } from "@/lib/api";
import { won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Button, Field } from "./ui";

export const TIER_HELP = "앱스토어(애플·구글)는 정해진 가격 단계만 팔 수 있어요. 그래서 웹과 앱 가격을 같게 맞추려고 단계 중에서만 고를 수 있어요.";

/**
 * 단품 레시피·클래스 가격 고르기. studio.storeProducts().priceTiers 안에서만 고른다.
 * 가격 단계를 못 불러오면(서버 준비 전 404 등) 숫자 입력으로 대신하고, 저장 시 서버가 다시 확인한다.
 */
export function PriceTierSelect({ value, onChange, label = "가격(원, 부가세 포함)", error, className }: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  error?: string;
  className?: string;
}) {
  const tiers = useLoad(() => api.studio.storeProducts(), []);
  const list = tiers.data?.priceTiers ?? [];
  const current = Number(value);
  const offTier = value !== "" && list.length > 0 && !list.includes(current);

  if (tiers.loading && !tiers.data) {
    return (
      <Field label={label} className={className} help="가격 단계를 불러오는 중이에요.">
        <select className="input" disabled><option>불러오는 중…</option></select>
      </Field>
    );
  }

  if (tiers.error || list.length === 0) {
    return (
      <Field
        label={label}
        className={className}
        error={error}
        help={<>가격 단계를 불러오지 못했어요. 저장할 때 서버가 단계에 맞는지 확인해요. <Button type="button" size="sm" variant="ghost" onClick={tiers.reload}>다시 불러오기</Button></>}
      >
        <input className="input" type="number" min={0} step={100} value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
    );
  }

  return (
    <Field label={label} className={className} error={error ?? (offTier ? `${won(current)}은 가격 단계에 없어요. 아래에서 다시 골라 주세요.` : undefined)} help={TIER_HELP}>
      <select className="input" value={offTier ? "" : value} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>가격을 골라 주세요</option>
        {list.map((p) => <option key={p} value={String(p)}>{won(p)}</option>)}
      </select>
    </Field>
  );
}
