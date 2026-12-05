"use client";
import type { RecipeCard } from "@sotdam/shared";
import { hasAny, useAuth } from "@/lib/auth";
import { cx, Empty, LinkButton } from "./ui";

/** '광고' 표기(표시광고법). 판촉 쿠폰·협찬·광고 자리에서 빼지 않는다. */
export function AdLabel({ className }: { className?: string }) {
  return <span className={cx("inline-flex items-center whitespace-nowrap rounded-full border border-ink/30 bg-white px-2 py-0.5 text-[12px] font-bold text-ink", className)}>광고</span>;
}

/** 탭(48px 높이). */
export function Tabs<T extends string>({ value, onChange, items, label }: {
  value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode }[]; label: string;
}) {
  return (
    <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cx("min-h-12 rounded-full border px-4 text-[14px] font-semibold", value === it.value ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-stone")}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** 크리에이터 역할이 있어야 쓰는 화면(협찬 지원 등). */
export function CreatorOnly({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!hasAny(user, ["CREATOR"])) {
    return (
      <Empty
        title="크리에이터 계정 전용 메뉴예요"
        desc="협찬 공고에 지원하고 협찬 레시피를 제출하는 일은 크리에이터 계정에서 할 수 있어요."
        action={<LinkButton href="/studio" variant="dark" className="min-h-12">대시보드로</LinkButton>}
      />
    );
  }
  return <>{children}</>;
}

/** 내 레시피 고르기(체크박스, 최대 max개). */
export function RecipeChecklist({ recipes, value, onChange, max, name }: {
  recipes: RecipeCard[]; value: number[]; onChange: (ids: number[]) => void; max?: number; name: string;
}) {
  if (recipes.length === 0) return <p className="help">고를 수 있는 레시피가 없어요. 먼저 레시피를 올려 주세요.</p>;
  const full = max !== undefined && value.length >= max;
  return (
    <fieldset className="max-h-64 space-y-1 overflow-y-auto rounded-[14px] border border-line p-2">
      <legend className="sr-only">{name}</legend>
      {recipes.map((r) => {
        const on = value.includes(r.id);
        return (
          <label key={r.id} className={cx("flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] px-2 hover:bg-stone", !on && full && "opacity-50")}>
            <input
              type="checkbox"
              className="size-5 accent-olive"
              checked={on}
              disabled={!on && full}
              onChange={() => onChange(on ? value.filter((x) => x !== r.id) : [...value, r.id])}
            />
            {r.coverUrl ? <img src={r.coverUrl} alt="" className="size-9 rounded-[8px] bg-stone object-cover" /> : <span className="size-9 rounded-[8px] bg-stone" aria-hidden />}
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{r.title || "(제목 없음)"}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** 작은 행동 버튼(표 안, 48px). */
export const rowBtn = "min-h-12 whitespace-nowrap";
