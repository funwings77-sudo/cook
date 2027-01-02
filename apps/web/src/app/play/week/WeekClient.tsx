"use client";

import { t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { country, dateText, flag } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { Cover } from "@/components/Cover";
import { CookPhotos } from "@/components/play/CookPhotos";
import { PrimaryButton, Screen } from "@/components/ui";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHead } from "@/components/v3ui";

/** 이번 주 한 솥 모임: 모두가 같은 요리를 만들고 나란히 본다. 순위는 없다 */
export function WeekClient() {
  const { user, ready } = useAuth();
  const q = useAsync(() => api.puzzles.extras(), [user?.id], ready);
  const w = q.data?.week;
  return (
    <Screen>
      <PageHead title={t("이번 주 한 솥")} strong={t("같은 요리, 서로 다른 솥")} sub={w ? `${dateText(w.from)} – ${dateText(w.to)}` : undefined} />
      <div className="mt-5">
        {!q.data && q.error ? <ErrorState error={q.error} onRetry={q.reload} /> : !q.data ? <Skeleton className="h-80 rounded-[24px]" />
          : !w ? <EmptyState emoji="🥘" title={t("이번 주 요리를 준비하고 있어요")} /> : (
            <>
              <span className="block aspect-[4/3] overflow-hidden rounded-[24px]"><Cover src={w.recipe.coverUrl} alt={w.name} category={w.recipe.category} dish={w.recipe} iconSize={56} eager /></span>
              <p className="mt-4 text-[15px] font-bold text-muted"><span aria-hidden>{flag(w.country)}</span> {country(w.country)}</p>
              <h2 className="dish-title text-[28px]">{w.name}</h2>
              <p className="mt-2 text-[17px] leading-relaxed">{w.story}</p>
              <PrimaryButton href={`/recipes/${w.recipe.slug}`} large className="mt-5 w-full">{t("이 요리 만들기")}</PrimaryButton>
              <h2 className="mt-8 text-[19px] font-extrabold">{t("이번 주 완성 사진")}</h2>
              <div className="mt-3">{w.photos.length ? <CookPhotos items={w.photos} showDish={false} /> : <p className="text-[15px] text-muted">{t("요리를 끝내고 후기를 공개하면 여기에 보여요.")}</p>}</div>
            </>
          )}
      </div>
    </Screen>
  );
}
