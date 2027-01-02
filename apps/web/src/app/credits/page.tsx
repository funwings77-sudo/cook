import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import type { ImageCredit, RecipeCredit } from "@sotdam/shared";
import { t, localized, intlLocale, tk } from "@sotdam/shared";
import { Screen, SectionTitle } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { EmptyState } from "@/components/states";
import { serverApi } from "@/lib/api";
import { Ic } from "@/components/Icons";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("사진·레시피 출처"), description: tk("솥담에 쓴 사진의 작가와 라이선스, 공개 레시피의 출처예요.") });
}

const kindLabel: Record<ImageCredit["kind"], string> = localized({ RECIPE: "레시피", CLASS: "클래스", GUIDE: "가이드", PRODUCT: "마켓 상품" });

const recipeKindLabel: Record<RecipeCredit["kind"], string> = localized({ PUBLIC_DATA: "공공데이터", PUBLIC_DOMAIN: "퍼블릭 도메인", OPEN_LICENSE: "자유 라이선스(CC BY-SA)", SOTDAM: "솥담 작성" });

/** 화면에 쓴 아이콘과 글꼴 */
const assets = [
  { name: "Flaticon UIcons", license: "Icons by Flaticon UIcons (flaticon.com)", url: "https://www.flaticon.com/uicons" },
  { name: "Pretendard", license: "SIL Open Font License 1.1", url: "https://github.com/orioncactus/pretendard" },
  { name: "Noto Serif KR", license: "SIL Open Font License 1.1", url: "https://github.com/notofonts/noto-cjk" },
  { name: "Nanum Pen Script", license: "SIL Open Font License 1.1", url: "https://github.com/google/fonts/tree/main/ofl/nanumpenscript" },
  { name: "Smokey Millet Super Grain Bowl With Crispy Tofu", license: "Simmer + Sauce, CC BY 3.0 (cropped, color adjusted)", url: "https://commons.wikimedia.org/wiki/File:Smokey_Millet_Super_Grain_Bowl_With_Crispy_Tofu.jpg" },
];

async function load(): Promise<ImageCredit[] | null> {
  try {
    return await serverApi.credits.images();
  } catch {
    return null;
  }
}

async function loadRecipes(): Promise<RecipeCredit[] | null> {
  try {
    return await serverApi.credits.recipes();
  } catch {
    return null;
  }
}

/** 공개 레시피 출처(이름·라이선스·주소·표기 문구·레시피 수) + 시드 사진의 작가·라이선스·원본 링크(CC BY·BY-SA 표기 의무). */
export default async function CreditsPage() {
  const [items, recipes] = await Promise.all([load(), loadRecipes()]);
  return (
    <Screen className="max-w-3xl">
      <PageHead title={t("사진·레시피 출처")} soft={t("솥담에 쓴 사진과 레시피의")} strong={t("출처")} sub={t("공개 레시피는 공공데이터와 퍼블릭 도메인 레시피를 솥담이 정리하고 번역한 거예요. 사진과 레시피마다 출처와 라이선스를 밝혀요.")} />

      <SectionTitle>{t("레시피 출처")}</SectionTitle>
      {recipes === null ? (
        <EmptyState emoji="📖" title={t("레시피 출처를 불러오지 못했어요")} body={t("잠시 후 다시 열어 주세요.")} />
      ) : recipes.length === 0 ? (
        <EmptyState emoji="📖" title={t("아직 공개 레시피가 없어요")} />
      ) : (
        <ul className="divide-y divide-line border-b border-line">
          {recipes.map((c) => (
            <li key={c.url + c.name} className="py-4 text-[14px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-muted">{recipeKindLabel[c.kind]}</p>
                  <p className="text-[16px] font-semibold leading-[23px] text-fg">{c.name}</p>
                </div>
                <span className="shrink-0 rounded-[9px] bg-sd-brand-weak px-3 py-1 text-[13px] font-bold text-[#80590a]">{t("레시피 {n}개", { n: c.count.toLocaleString(intlLocale()) })}</span>
              </div>
              <p className="mt-2 text-muted">{t("라이선스")}, {c.license}</p>
              {c.attribution && <p className="mt-1">{c.attribution}</p>}
              <a href={c.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center font-semibold">{t("원본 보기")}<Ic name="arrowUpRight" size={16} exact className="ml-1 shrink-0" /></a>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle>{t("사진 출처")}</SectionTitle>
      <p className="text-[14px] text-muted">{t("작가와 라이선스, 원본 링크를 밝혀요. 공개 레시피 사진은 위 레시피 출처의 사진이에요.")}</p>
      <p className="mt-1 text-[14px] text-muted">{t("사진은 화면에 맞게 크기를 줄여 썼어요. 권리를 침해한 레시피나 사진이 있으면 그 화면의 신고나 문의 이메일로 알려 주세요.")}</p>
      {items === null ? (
        <div className="mt-4"><EmptyState emoji="🖼️" title={t("사진 출처를 불러오지 못했어요")} body={t("잠시 후 다시 열어 주세요.")} /></div>
      ) : items.length === 0 ? (
        <div className="mt-4"><EmptyState emoji="🖼️" title={t("표시할 사진 출처가 없어요")} /></div>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {items.map((c) => (
            <li key={`${c.kind}:${c.key}`} className="flex gap-4 py-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.imageUrl} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 text-[14px]">
                <p className="text-[13px] text-muted">{kindLabel[c.kind]}</p>
                <p className="truncate font-medium text-fg">
                  <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{c.title}</a>
                </p>
                <p className="text-muted">
                  {t("작가 {author}", { author: c.author })},{" "}
                  {c.licenseUrl ? <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">{c.license}</a> : c.license}
                  {c.note ? `, ${c.note}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SectionTitle>{t("아이콘과 글꼴")}</SectionTitle>
      <ul className="divide-y divide-line border-b border-line">
        {assets.map((a) => (
          <li key={a.url} className="py-4 text-[14px]">
            <p className="text-[16px] font-semibold leading-[23px] text-fg">{a.name}</p>
            <p className="mt-1 text-muted">{t("라이선스")}, {a.license}</p>
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center font-semibold">{t("원본 보기")}<Ic name="arrowUpRight" size={16} exact className="ml-1 shrink-0" /></a>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
