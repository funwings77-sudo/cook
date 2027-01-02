"use client";

import Link from "next/link";
import { useState } from "react";
import type { BatchKind, BrewRecipe, BrewRecipeQuery } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync, useDebounced } from "@/lib/hooks";
import { ALCOHOL_BATCH_KINDS, BATCH_KINDS, batchKindLabel } from "@/lib/labels";
import { Chip, Note, Screen, SecondaryButton } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";
import { Glyph, SearchIcon } from "@/components/Icons";

export function BrewRecipeRow({ r, adult }: { r: BrewRecipe; adult: boolean }) {
  return (
    <Link href={`/brew-recipes/${r.id}`} className="card block p-4">
      <p className="text-[13px] font-semibold text-muted">{batchKindLabel[r.kind]}{r.style ? `, ${r.style}` : ""}{r.volumeL ? `, ${r.volumeL}L` : ""}</p>
      <h3 className="mt-0.5 text-[18px] font-bold leading-snug">{r.name}</h3>
      <p className="mt-1 line-clamp-2 text-[14px] text-muted">{r.summary}</p>
      <p className="mt-2 flex flex-wrap gap-x-3 text-[13px] text-muted">
        <span>{r.author.displayName}</span>
        <span><Glyph e="♥" size={17} className="mr-1.5" />{r.likes}</span>
        <span>{t("복사 {n}", { n: r.clones })}</span>
        {r.abv !== undefined && adult && <span>{t("도수 {abv}% (추정)", { abv: r.abv })}</span>}
      </p>
    </Link>
  );
}

export function BrewRecipesClient() {
  const { user, ready } = useAuth();
  const adult = !!user?.adultVerified;
  const kinds = BATCH_KINDS.filter((k) => adult || !ALCOHOL_BATCH_KINDS.includes(k));
  const [tab, setTab] = useState<"ALL" | "MINE">("ALL");
  const [q, setQ] = useState("");
  const dq = useDebounced(q.trim(), 300);
  const [kind, setKind] = useState<BatchKind | "">("");
  const [sort, setSort] = useState<NonNullable<BrewRecipeQuery["sort"]>>("POPULAR");
  const [page, setPage] = useState(0);
  const list = useAsync(() => api.brewRecipes.list({ q: dq || undefined, kind: kind || undefined, sort, page }), [dq, kind, sort, page, user?.id], ready && tab === "ALL");
  const mine = useAsync(() => api.brewRecipes.mine(), [user?.id], ready && !!user && tab === "MINE");
  const items = (list.data?.items ?? []).filter((r) => adult || !ALCOHOL_BATCH_KINDS.includes(r.kind));

  return (
    <Screen>
      <PageHead title={t("양조 레시피")} soft={t("다른 사람이 빚은")} strong={t("양조 레시피")} sub={t("다른 사람이 공유한 레시피를 찾고, 내 배치로 복사해 바로 시작해요.")} />
      <div className="mt-5 flex gap-2">
        <Chip selected={tab === "ALL"} onClick={() => setTab("ALL")}>{t("모두")}</Chip>
        {user && <Chip selected={tab === "MINE"} onClick={() => setTab("MINE")}>{t("내가 공유한 레시피")}</Chip>}
      </div>
      {tab === "ALL" ? (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <label className="flex h-[52px] w-full items-center gap-2.5 rounded-[17px] border border-line bg-white px-4 focus-within:border-sage">
              <SearchIcon size={20} className="shrink-0" /><span className="sr-only">{t("레시피 찾기")}</span>
              <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} type="search" placeholder={t("이름·재료로 찾기")} className="h-full flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
            </label>
            <select aria-label={t("종류")} value={kind} onChange={(e) => { setKind(e.target.value as BatchKind | ""); setPage(0); }} className="chip-select">
              <option value="">{t("모든 종류")}</option>
              {kinds.map((k) => <option key={k} value={k}>{batchKindLabel[k]}</option>)}
            </select>
            <select aria-label={t("정렬")} value={sort} onChange={(e) => { setSort(e.target.value as "POPULAR" | "NEW"); setPage(0); }} className="chip-select">
              <option value="POPULAR">{t("인기 많은 순")}</option>
              <option value="NEW">{t("새로 올라온 순")}</option>
            </select>
          </div>
          <div className="mt-5">
            {!ready || list.loading ? <div className="grid gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
              : list.error ? <ErrorState error={list.error} onRetry={list.reload} />
              : !items.length ? <EmptyState emoji="📚" title={dq || kind ? t("맞는 레시피가 없어요") : t("아직 공유된 레시피가 없어요")} body={t("내 배치 화면에서 '레시피로 공유'를 누르면 여기에 올라와요.")} />
              : (
                <>
                  <ul className="grid gap-3">{items.map((r) => <li key={r.id}><BrewRecipeRow r={r} adult={adult} /></li>)}</ul>
                  {list.data && (page > 0 || (page + 1) * list.data.size < list.data.total) && (
                    <div className="mt-5 flex justify-center gap-2">
                      <SecondaryButton disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t("이전")}</SecondaryButton>
                      <SecondaryButton disabled={(page + 1) * list.data.size >= list.data.total} onClick={() => setPage((p) => p + 1)}>{t("다음")}</SecondaryButton>
                    </div>
                  )}
                </>
              )}
          </div>
        </>
      ) : (
        <div className="mt-5">
          {mine.loading ? <Skeleton className="h-40" />
            : mine.error ? <ErrorState error={mine.error} onRetry={mine.reload} />
            : !mine.data?.length ? <EmptyState emoji="📚" title={t("공유한 레시피가 없어요")} body={t("내 주방의 발효 중인 병에서 '레시피로 공유'를 눌러 보세요.")} action={<Link href="/kitchen#batches" className="inline-flex min-h-12 items-center rounded-[15px] bg-sage px-6 font-bold text-on-sage">{t("내 배치 보기")}</Link>} />
            : <ul className="grid gap-3">{mine.data.map((r) => <li key={r.id}><BrewRecipeRow r={r} adult={adult} /></li>)}</ul>}
        </div>
      )}
      {!adult && <Note>{t("술 레시피는 성인 확인을 한 사람에게만 보여요.")}</Note>}
    </Screen>
  );
}
