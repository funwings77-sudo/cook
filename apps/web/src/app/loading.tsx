import { CardGridSkeleton, Skeleton } from "@/components/states";

/**
 * 화면을 옮길 때 서버가 다음 화면을 다 그려 보낼 때까지 바로 보여 주는 자리(누르자마자 반응하게).
 * 이 파일이 있으면 Next 가 링크를 미리 받아 둘 때 이 자리까지 같이 받아 두어, 누르는 즉시 바뀐다.
 */
export default function Loading() {
  return (
    <div className="px-4 pb-28 pt-4" aria-busy="true">
      <Skeleton className="mb-4 h-8 w-40" />
      <Skeleton className="mb-5 aspect-[16/10] w-full" />
      <CardGridSkeleton count={4} />
    </div>
  );
}
