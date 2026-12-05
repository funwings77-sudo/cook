"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { categoryLabel, countryName, levelLabel, type RecipeStatus } from "@sotdam/shared";
import { Async, Badge, Card, Empty, LinkButton, PageHeader, TableWrap } from "@/components/ui";
import { StatusBadge, type WithStatus } from "@/components/recipe-editor";
import { api } from "@/lib/api";
import { accessLabel, recipeStatusLabel, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const FILTERS: (RecipeStatus | "ALL")[] = ["ALL", "DRAFT", "REVIEW", "PUBLISHED", "REJECTED", "HIDDEN"];

export default function StudioRecipesPage() {
  const list = useLoad(() => api.studio.recipes() as Promise<WithStatus[]>, []);
  const [filter, setFilter] = useState<RecipeStatus | "ALL">("ALL");
  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: list.data?.length ?? 0 };
    for (const r of list.data ?? []) if (r.status) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [list.data]);

  return (
    <>
      <PageHeader
        title="레시피"
        desc="한 단계 한 문장, 초등학생도 따라 할 수 있게. 검수를 통과하면 공개되고, 요리 완료가 수익의 가장 큰 근거가 돼요."
        actions={<LinkButton href="/studio/recipes/new" variant="primary">새 레시피</LinkButton>}
      />
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="상태 필터">
        {FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${filter === f ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-stone"}`}
          >
            {f === "ALL" ? "전체" : recipeStatusLabel[f]} <span className="opacity-60">{counts[f] ?? 0}</span>
          </button>
        ))}
      </div>
      <Card pad={false}>
        <Async
          state={list}
          empty={(d) => (d.length === 0 ? <div className="p-4"><Empty title="아직 올린 레시피가 없어요" desc="첫 레시피를 올려 보세요. 임시 저장 후 언제든 이어서 쓸 수 있어요." /></div> : null)}
        >
          {(d) => {
            const rows = filter === "ALL" ? d : d.filter((r) => r.status === filter);
            if (rows.length === 0) return <div className="p-4"><Empty title="이 상태의 레시피가 없어요" /></div>;
            return (
              <TableWrap>
                <table className="tbl">
                  <thead>
                    <tr><th>레시피</th><th>상태</th><th>나라·지역·분류</th><th>난이도</th><th className="num">시간</th><th>이용</th><th className="num">별점</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <Link href={`/studio/recipes/${r.id}`} className="flex items-center gap-3">
                            {r.coverUrl
                              ? <img src={r.coverUrl} alt="" className="size-10 shrink-0 rounded-[10px] bg-stone object-cover" />
                              : <span className="size-10 shrink-0 rounded-[10px] bg-stone" aria-hidden />}
                            <span className="min-w-0">
                              <span className="block truncate font-semibold hover:underline">{r.title || "(제목 없음)"}</span>
                              <span className="flex gap-1">
                                {r.verified && <Badge tone="sage">검증됨</Badge>}
                                {r.adultOnly && <Badge tone="tomato">성인</Badge>}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td><StatusBadge status={r.status} /></td>
                        <td className="whitespace-nowrap text-muted">{countryName[r.country] ?? r.country}{r.region ? ` · ${r.region}` : ""} · {categoryLabel[r.category]}</td>
                        <td>{levelLabel[r.level]}</td>
                        <td className="num">{r.minutes}분</td>
                        <td className="whitespace-nowrap">{accessLabel[r.access]}{r.access === "PAID" && r.priceKrw ? ` ${won(r.priceKrw)}` : ""}</td>
                        <td className="num">{r.rating ? r.rating.toFixed(1) : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            );
          }}
        </Async>
      </Card>
    </>
  );
}
