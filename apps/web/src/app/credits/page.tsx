import type { Metadata } from "next";
import type { ImageCredit } from "@sotdam/shared";
import { Screen } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { EmptyState } from "@/components/states";
import { serverApi } from "@/lib/api";

export const metadata: Metadata = { title: "사진 출처", description: "솥담에 쓴 사진의 작가와 라이선스예요." };

const kindLabel: Record<ImageCredit["kind"], string> = { RECIPE: "레시피", CLASS: "클래스", GUIDE: "가이드", PRODUCT: "마켓 상품" };

async function load(): Promise<ImageCredit[] | null> {
  try {
    return await serverApi.credits.images();
  } catch {
    return null;
  }
}

/** 시드 사진의 작가·라이선스·원본 링크(CC BY·BY-SA 표기 의무). */
export default async function CreditsPage() {
  const items = await load();
  return (
    <Screen className="max-w-3xl">
      <PageHead title="사진 출처" soft="솥담에 쓴 사진의" strong="작가와 출처" sub="아래 사진은 Wikimedia Commons에 자유 라이선스로 공개된 사진이에요. 작가와 라이선스, 원본 링크를 밝혀요." />
      {items === null ? (
        <div className="mt-8"><EmptyState emoji="🖼️" title="출처 목록을 불러오지 못했어요" body="잠시 후 다시 열어 주세요." /></div>
      ) : items.length === 0 ? (
        <div className="mt-8"><EmptyState emoji="🖼️" title="표시할 사진 출처가 없어요" /></div>
      ) : (
        <ul className="mt-6 divide-y divide-line">
          {items.map((c) => (
            <li key={`${c.kind}:${c.key}`} className="flex gap-4 py-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.imageUrl} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 text-[14px]">
                <p className="text-[12px] text-muted">{kindLabel[c.kind]}</p>
                <p className="truncate font-medium text-fg">
                  <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{c.title}</a>
                </p>
                <p className="text-muted">
                  작가 {c.author} ·{" "}
                  {c.licenseUrl ? <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">{c.license}</a> : c.license}
                  {c.note ? ` · ${c.note}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
