import { Skeleton } from "@/components/states";

/** 레시피 화면 자리: 표지 사진 · 제목 · 재료 줄 (누르자마자 바로 보이게) */
export default function RecipeLoading() {
  return (
    <div className="pb-28" aria-busy="true">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="px-4 pt-5">
        <Skeleton className="mb-3 h-7 w-3/4" />
        <Skeleton className="mb-6 h-4 w-1/2" />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="mb-2 h-11 w-full rounded-[14px]" />
        ))}
      </div>
    </div>
  );
}
