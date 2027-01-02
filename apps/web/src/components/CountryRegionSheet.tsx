"use client";

import { useEffect, useState } from "react";
import { continentLabel, continentOf, groupByContinent, intlLocale, regionLabel, t, withNoRegion, type Continent } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { country } from "@/lib/format";
import { Chip, PrimaryButton, SecondaryButton } from "./ui";
import { ErrorState } from "./states";
import { Sheet } from "./Sheet";

/**
 * 찾기 '나라로' 거르기 시트: 여섯 대륙 → 누른 대륙의 나라(여러 개, 대륙을 섞어도 됨) → 나라가 하나면 그 안의 지역(여러 곳).
 * 시트 안에서 고른 것은 '적용하기'를 눌러야 결과에 들어간다(닫으면 그대로).
 */
export function CountryRegionSheet({ open, onClose, countries, counts, total, picked, regions, onApply }: {
  open: boolean;
  onClose: () => void;
  countries: string[];
  counts: Map<string, number>;
  total: number | null;
  picked: string[];
  regions: string[];
  onApply: (countries: string[], regions: string[]) => void;
}) {
  const [draft, setDraft] = useState<string[]>(picked);
  const [openKey, setOpenKey] = useState<Continent | "OTHER" | null>(null);
  const [draftRegions, setDraftRegions] = useState<string[]>(regions);
  // 열 때마다 지금 고른 것에서 시작
  useEffect(() => { if (open) { setDraft(picked); setDraftRegions(regions); setOpenKey(picked.length ? continentOf(picked[0]) : null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const one = draft.length === 1 ? draft[0] : null; // 지역은 나라가 하나일 때만 고른다
  const regionList = useAsync(() => api.recipes.regions(one ?? undefined), [one], open && !!one, `regions:${one}`);
  const regionRows = withNoRegion(regionList.data ?? [], one ? counts.get(one) : null);
  const num = (n: number) => n.toLocaleString(intlLocale());
  // 적용하면 보일 레시피 수(나라 · 지역 기준 — 다른 거르기는 따로 줄어든다)
  const regionTotal = draftRegions.reduce((n, r) => n + (regionRows.find((x) => x.region === r)?.count ?? 0), 0);
  const sum = (cs: string[]) => (counts.size ? cs.reduce((n, c) => n + (counts.get(c) ?? 0), 0) : null);
  const applyCount = !draft.length ? total : draftRegions.length ? (regionList.data ? regionTotal : null) : sum(draft);
  const groups = groupByContinent(countries);
  const shown = groups.find((g) => g.key === openKey);
  const allShown = !!shown?.countries.length && shown.countries.every((c) => draft.includes(c));

  function pick(cs: string[]) {
    setDraft(cs);
    setDraftRegions([]);
  }
  function toggleRegion(r: string) {
    setDraftRegions((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]));
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("나라·지역 고르기")}>
      <section aria-labelledby="crs-continent">
        <div className="flex items-center justify-between gap-3">
          <h3 id="crs-continent" className="text-[16px] font-semibold leading-6 tracking-[-0.4px]">{t("대륙을 누르면 나라가 나와요")}</h3>
          <Chip soft selected={!draft.length} onClick={() => pick([])}>
            {t("전체")}{total != null && <span className="text-[13px] opacity-70">{num(total)}</span>}
          </Chip>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {groups.map((g) => {
            const on = g.key === openKey, n = g.countries.filter((c) => draft.includes(c)).length, count = sum(g.countries);
            return (
              <button key={g.key} type="button" aria-expanded={on} aria-controls="crs-countries" onClick={() => setOpenKey(on ? null : g.key)}
                className={`relative flex min-h-[72px] flex-col items-center justify-center gap-0.5 rounded-[17px] border px-1 py-2 text-center text-[15px] font-semibold ${on ? "border-sd-stroke-brand bg-sd-brand-weak" : "border-line bg-white"}`}>
                {continentLabel[g.key]}
                {count != null && <span className="text-[13px] font-medium tabular-nums text-muted">{num(count)}</span>}
                {n > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-6 min-w-6 items-center justify-center rounded-[8px] bg-sd-brand-solid px-1.5 text-[13px] font-semibold tabular-nums text-sd-fg-on-brand">
                    <span aria-hidden>{n}</span><span className="sr-only">{t("나라 {n}곳 골랐어요", { n })}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div id="crs-countries">
        {shown && (
          <section aria-labelledby="crs-country" className="mt-5">
            <h3 id="crs-country" className="text-[16px] font-semibold leading-6 tracking-[-0.4px]">{t("나라는 여러 개 고를 수 있어요")}</h3>
            {!shown.countries.length ? <p className="mt-2 text-[15px] text-muted">{t("아직 레시피가 없어요")}</p> : (
              <div className="mt-1 flex flex-wrap gap-x-2">
                {shown.countries.length > 1 && (
                  <Chip soft selected={allShown} onClick={() => pick(allShown ? draft.filter((c) => !shown.countries.includes(c)) : [...new Set([...draft, ...shown.countries])])}>
                    {t("{name} 전체", { name: continentLabel[shown.key] })}
                  </Chip>
                )}
                {shown.countries.map((c) => (
                  <Chip soft key={c} selected={draft.includes(c)} onClick={() => pick(draft.includes(c) ? draft.filter((x) => x !== c) : [...draft, c])}>
                    {country(c)}{counts.has(c) && <span className="text-[13px] opacity-70">{num(counts.get(c)!)}</span>}
                  </Chip>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {draft.length > 1 && <p className="mt-5 text-[14px] text-muted">{t("지역은 나라를 하나만 골랐을 때 고를 수 있어요")}</p>}

      {one && (
        <section aria-labelledby="crs-region" className="mt-6 border-t border-sd-stroke pt-5">
          <h3 id="crs-region" className="text-[16px] font-semibold leading-6 tracking-[-0.4px]">{country(one)}, {t("지역은 여러 곳 고를 수 있어요")}</h3>
          {regionList.loading ? <p className="mt-2 text-[15px] text-muted">{t("지역을 불러오는 중이에요…")}</p>
            : regionList.error ? <ErrorState compact error={regionList.error} onRetry={regionList.reload} />
            : !regionList.data?.length ? <p className="mt-2 text-[15px] text-muted">{t("이 나라는 아직 지역별로 나눈 레시피가 없어요.")}</p>
            : (
              <div className="mt-1 flex flex-wrap gap-x-2">
                <Chip soft selected={draftRegions.length === 0} onClick={() => setDraftRegions([])}>{t("모든 지역")}{counts.has(one) && <span className="text-[13px] opacity-70">{num(counts.get(one)!)}</span>}</Chip>
                {regionRows.map((r) => (
                  <Chip soft key={r.region} selected={draftRegions.includes(r.region)} onClick={() => toggleRegion(r.region)}>
                    {regionLabel(r.region)} <span className="text-[13px] opacity-70">{num(r.count)}</span>
                  </Chip>
                ))}
              </div>
            )}
        </section>
      )}

      <div className="sticky -bottom-10 -mx-6 mt-6 flex gap-3 border-t border-sd-stroke bg-paper px-6 pb-2 pt-4">
        <SecondaryButton onClick={() => { pick([]); setOpenKey(null); }} className="flex-1">{t("처음부터")}</SecondaryButton>
        <PrimaryButton onClick={() => { onApply(draft, one ? draftRegions : []); onClose(); }} className="flex-[2]">
          {t("적용하기")}{applyCount != null && <span className="ml-1.5 tabular-nums opacity-80">{num(applyCount)}</span>}
        </PrimaryButton>
      </div>
    </Sheet>
  );
}
