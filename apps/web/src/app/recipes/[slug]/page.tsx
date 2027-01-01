import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { RecipeDetail } from "@sotdam/shared";
import { countryName, categoryLabel, intlLocale, tk, type AppLocale } from "@sotdam/shared";
import { serverI18n } from "@/lib/serverLocale";
import { SITE_URL } from "@/lib/config";
import { getRecipe } from "./data";
import { RecipeView } from "./RecipeView";

export const dynamic = "force-dynamic";

/** 내 레시피(나만 보기) 주소. 서버는 로그인을 몰라 404 를 받으므로, 브라우저가 내 계정으로 다시 불러온다 */
const isMine = (slug: string) => /^my-\d+-[a-z0-9]+$/.test(slug);

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [{ recipe }, { locale, st }] = await Promise.all([getRecipe(decodeURIComponent(slug)), serverI18n()]);
  if (!recipe) return { title: st(tk("레시피")), robots: isMine(decodeURIComponent(slug)) ? { index: false } : undefined };
  // 레시피 제목·요약은 사람이 쓴 글이라 그대로 두고, 요약이 없을 때 만드는 설명만 화면 언어로
  const description = recipe.summary || st(tk("{country} {title} 만드는 법을 한 단계씩 알려 줘요."), { country: serverCountryName(recipe.country, locale), title: recipe.title }).trim();
  return {
    title: recipe.title,
    description,
    alternates: { canonical: `/recipes/${recipe.slug}` },
    openGraph: { type: "article", title: recipe.title, description, images: recipe.coverUrl ? [{ url: recipe.coverUrl }] : undefined },
    robots: recipe.adultOnly ? { index: false } : undefined,
  };
}

/** 서버에서 나라 이름: countryName 은 서버에서 늘 한국어(t()는 브라우저 상태)라 다른 언어는 Intl 로 */
function serverCountryName(code: string, locale: AppLocale): string {
  if (locale !== "ko" && /^[A-Z]{2}$/.test(code) && code !== "ZZ") {
    try {
      const name = new Intl.DisplayNames([intlLocale(locale)], { type: "region" }).of(code);
      if (name && name !== code) return name;
    } catch {
      /* 아래로 */
    }
  }
  return countryName[code] ?? "";
}

// JSON-LD 는 검색엔진용이고 레시피 본문이 한국어라 inLanguage "ko" 와 한국어 글자("인분" 등)를 그대로 둔다.
function jsonLd(r: RecipeDetail) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: r.title,
    description: r.summary,
    image: r.coverUrl ? [r.coverUrl] : undefined,
    author: { "@type": r.creator.kind === "SYSTEM" ? "Organization" : "Person", name: r.creator.kind === "SYSTEM" ? "솥담 공개 레시피" : r.creator.displayName },
    datePublished: r.createdAt,
    recipeCuisine: countryName[r.country] ?? r.country,
    recipeCategory: categoryLabel[r.category],
    totalTime: `PT${r.minutes}M`,
    recipeYield: `${r.servings}인분`,
    recipeIngredient: r.ingredients.map((i) => `${i.name} ${i.household}`.trim()),
    url: `${SITE_URL}/recipes/${r.slug}`,
    inLanguage: "ko",
  };
  // 잠긴 레시피는 공개된 단계만 넣는다.
  if (!r.locked) {
    data.recipeInstructions = r.steps.map((s) => ({ "@type": "HowToStep", position: s.order, text: s.text }));
  }
  if (r.nutrition) {
    data.nutrition = {
      "@type": "NutritionInformation",
      calories: `${r.nutrition.kcal} kcal`,
      carbohydrateContent: `${r.nutrition.carbs} g`,
      proteinContent: `${r.nutrition.protein} g`,
      fatContent: `${r.nutrition.fat} g`,
      sodiumContent: `${r.nutrition.sodiumMg} mg`,
    };
  }
  if (r.access !== "FREE") data.isAccessibleForFree = false;
  return JSON.stringify(data).replace(/</g, "\u003c");
}

export default async function RecipePage({ params }: Props) {
  const { slug: raw } = await params;
  const slug = decodeURIComponent(raw);
  const res = await getRecipe(slug);
  const mine = isMine(slug);
  if (res.error === "notfound" && !mine) notFound();
  return (
    <>
      {res.recipe && !res.recipe.adultOnly && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(res.recipe) }} />
      )}
      <RecipeView slug={slug} initial={res.recipe ?? null} initialError={mine ? null : res.error ?? null} />
    </>
  );
}
