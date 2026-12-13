"use client";

import { useEffect, useState } from "react";
import { intlLocale, regionLabel, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { country, flag } from "@/lib/format";
import { Chip, PrimaryButton, SecondaryButton } from "./ui";
import { ErrorState } from "./states";
import { Sheet } from "./Sheet";

/**
 * 찾기 '나라로' 거르기 시트: 나라는 하나만, 지역은 여러 곳.
 * 시트 안에서 고른 것은 '적용하기'를 눌러야 결과에 들어간다(닫으면 그대로).
 */
export function CountryRegionSheet({ open, onClose, countries, counts, total, ctry, regions, onApply }: {
  open: boolean;
  onClose: () => void;
  countries: string[];
  counts: Map<string, number>;
  total: number | null;
  ctry: string | null;
  regions: string[];
  onApply: (ctry: string | null, regions: string[]) => void;
}) {
  const [draftCtry, setDraftCtry] = useState<string | null>(ctry);
  const [draftRegions, setDraftRegions] = useState<string[]>(regions);
  // 열 때마다 지금 고른 것에서 시작
  useEffect(() => { if (open) { setDraftCtry(ctry); setDraftRegions(regions); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const regionList = useAsync(() => api.recipes.regions(draftCtry ?? undefined), [draftCtry], open && !!draftCtry, `regions:${draftCtry}`);
  const num = (n: number) => n.toLocaleString(intlLocale());
  // 적용하면 보일 레시피 수(나라 · 지역 기준 — 다른 거르기는 따로 줄어든다)
  const regionTotal = draftRegions.reduce((n, r) => n + (regionList.data?.find((x) => x.region === r)?.count ?? 0), 0);
  const applyCount = !draftCtry ? total : draftRegions.length ? (regionList.data ? regionTotal : null) : (counts.get(draftCtry) ?? null);

  function pickCountry(c: string | null) {
    setDraftCtry(c);
    setDraftRegions([]);
  }
  function toggleRegion(r: string) {
    setDraftRegions((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]));
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("나라·지역 고르기")}>
      <section aria-labelledby="crs-country">
        <h3 id="crs-country" className="eyebrow">{t("나라는 하나만 골라요")}</h3>
        <div className="mt-1 flex flex-wrap gap-x-2" role="radiogroup" aria-labelledby="crs-country">
          <Chip selected={!draftCtry} onClick={() => pickCountry(null)}>
            {t("전체")}{total != null && <span className="text-[13px] opacity-70">{num(total)}</span>}
          </Chip>
          {countries.map((c) => (
            <Chip key={c} selected={draftCtry === c} onClick={() => pickCountry(c)}>
              <span aria-hidden>{flag(c)}</span>{country(c)}{counts.has(c) && <span className="text-[13px] opacity-70">{num(counts.get(c)!)}</span>}
            </Chip>
          ))}
        </div>
      </section>

      {draftCtry && (
        <section aria-labelledby="crs-region" className="mt-6 border-t border-sd-stroke pt-5">
          <h3 id="crs-region" className="eyebrow">{t("지역은 여러 곳 고를 수 있어요")}</h3>
          {regionList.loading ? <p className="mt-2 text-[15px] text-muted">{t("지역을 불러오는 중이에요…")}</p>
            : regionList.error ? <ErrorState compact error={regionList.error} onRetry={regionList.reload} />
            : !regionList.data?.length ? <p className="mt-2 text-[15px] text-muted">{t("이 나라는 아직 지역별로 나눈 레시피가 없어요.")}</p>
            : (
              <div className="mt-1 flex flex-wrap gap-x-2">
                <Chip selected={draftRegions.length === 0} onClick={() => setDraftRegions([])}>{t("모든 지역")}</Chip>
                {regionList.data.map((r) => (
                  <Chip key={r.region} selected={draftRegions.includes(r.region)} onClick={() => toggleRegion(r.region)}>
                    {regionLabel(r.region)} <span className="text-[13px] opacity-70">{num(r.count)}</span>
                  </Chip>
                ))}
              </div>
            )}
        </section>
      )}

      <div className="sticky -bottom-10 -mx-6 mt-6 flex gap-3 border-t border-sd-stroke bg-paper px-6 pb-2 pt-4">
        <SecondaryButton onClick={() => pickCountry(null)} className="flex-1">{t("처음부터")}</SecondaryButton>
        <PrimaryButton onClick={() => { onApply(draftCtry, draftCtry ? draftRegions : []); onClose(); }} className="flex-[2]">
          {t("적용하기")}{applyCount != null && <span className="ml-1.5 tabular-nums opacity-80">{num(applyCount)}</span>}
        </PrimaryButton>
      </div>
    </Sheet>
  );
}
