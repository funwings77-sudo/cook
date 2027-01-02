"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Employment, Job, JobRole } from "@sotdam/shared";
import { regionLabel, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/hooks";
import { dateText } from "@/lib/format";
import { EMPLOYMENTS, JOB_ROLES, employmentLabel, jobRoleLabel } from "@/lib/labels";
import { Chip, IconCircle, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { CheckIcon, SearchIcon, SendIcon } from "@/components/Icons";

const selectCls = "chip-select";

export function JobsClient() {
  const [text, setText] = useState("");
  const [region, setRegion] = useState("");
  const [role, setRole] = useState<JobRole | "">("");
  const [emp, setEmp] = useState<Employment | null>(null);
  const dq = useDebounced(text.trim(), 300);
  const dr = useDebounced(region.trim(), 300);
  const [items, setItems] = useState<Job[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const key = JSON.stringify({ dq, dr, role, emp });
  useEffect(() => { setPage(0); }, [key]);
  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    api.jobs.list({ q: dq || undefined, region: dr || undefined, role: role || undefined, employment: emp ?? undefined, page }).then((p) => {
      if (!alive) return;
      setItems((xs) => (page === 0 ? p.items : [...xs, ...p.items.filter((n) => !xs.some((x) => x.id === n.id))]));
      setTotal(p.total); setLoading(false);
    }, (e) => { if (alive) { setError(e); setLoading(false); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, tick]);

  return (
    <Screen className="max-w-3xl">
      <PageHead title={t("채용")} soft={t("주방에서 일할")} strong={t("자리를 찾아요")} sub={t("주방·제과·제빵·양조 일자리를 찾아요.")} right={<IconCircle href="/me/applications" label={t("내 지원 내역")}><SendIcon size={19} /></IconCircle>} />
      <label className="flex h-[52px] items-center gap-2.5 rounded-[17px] border border-line bg-white px-4 focus-within:border-sage mt-5">
        <SearchIcon size={20} className="shrink-0" />
        <span className="sr-only">{t("공고 찾기")}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} type="search" placeholder={t("예: 페이스트리, 한식 조리")} className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <label><span className="sr-only">{t("지역")}</span><input value={region} onChange={(e) => setRegion(e.target.value)} placeholder={t("지역 (예: 서울)")} className="h-[42px] w-40 rounded-[14px] border border-line bg-white px-[15px] text-[15px] outline-none placeholder:text-muted focus:border-sage" /></label>
        <select aria-label={t("직무")} className={selectCls} value={role} onChange={(e) => setRole(e.target.value as JobRole | "")}>
          <option value="">{t("모든 직무")}</option>
          {JOB_ROLES.map((r) => <option key={r} value={r}>{jobRoleLabel[r]}</option>)}
        </select>
      </div>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t("고용 형태")}>
        <Chip selected={emp === null} onClick={() => setEmp(null)}>{t("모두")}</Chip>
        {EMPLOYMENTS.map((e) => <Chip key={e} selected={emp === e} onClick={() => setEmp(e)}>{employmentLabel[e]}</Chip>)}
      </div>
      <div className="mt-5">
        {loading && !items.length ? <Skeleton className="h-80" /> : error && !items.length ? <ErrorState error={error} onRetry={() => setTick((n) => n + 1)} />
          : !items.length ? <EmptyState emoji="💼" title={t("맞는 공고가 없어요")} body={t("조건을 줄여 다시 찾아봐요.")} />
          : (
            <>
              <ul className="space-y-3">
                {items.map((j) => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className={`block rounded-[20px] border p-[18px] ${j.featured ? "border-sage" : "border-line"}`}>
                      <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
                        {j.featured && <span className="rounded-[7px] bg-tile-butter px-2 leading-5">{t("추천 공고")}</span>}
                        <span className="rounded-[7px] bg-stone px-2 leading-5">{jobRoleLabel[j.role]}</span>
                        <span className="rounded-[7px] bg-stone px-2 leading-5">{employmentLabel[j.employment]}</span>
                        {j.appliedByMe && <span className="text-[#80590a]"><CheckIcon size={14} className="mr-1.5 inline align-[-1px]" />{t("지원함")}</span>}
                      </p>
                      <p className="mt-2 text-[18px] font-bold leading-snug">{j.title}</p>
                      <p className="text-[14px] text-muted">{j.studio.name}, {regionLabel(j.region)}, {j.salaryText}{j.closesAt ? `, ${t("{date} 마감", { date: dateText(j.closesAt) })}` : ""}</p>
                    </Link>
                  </li>
                ))}
              </ul>
              {items.length < total && <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className="mt-4 min-h-12 w-full rounded-[15px] border border-line bg-white font-bold disabled:opacity-50">{loading ? t("불러오는 중…") : t("더 보기")}</button>}
            </>
          )}
      </div>
    </Screen>
  );
}
