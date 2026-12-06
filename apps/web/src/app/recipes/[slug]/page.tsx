import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { RecipeDetail } from "@sotdam/shared";
import { countryName, categoryLabel } from "@sotdam/shared";
import { SITE_URL } from "@/lib/config";
import { getRecipe } from "./data";
import { RecipeView } from "./RecipeView";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { recipe } = await getRecipe(decodeURIComponent(slug));
  if (!recipe) return { title: "레시피" };
  const description = recipe.summary || `${countryName[recipe.country] ?? ""} ${recipe.title} 만드는 법을 한 단계씩 알려 줘요.`;
  return {
    title: recipe.title,
    description,
    alternates: { canonical: `/recipes/${recipe.slug}` },
    openGraph: { type: "article", title: recipe.title, description, images: recipe.coverUrl ? [{ url: recipe.coverUrl }] : undefined },
    robots: recipe.adultOnly ? { index: false } : undefined,
  };
}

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
  if (res.error === "notfound") notFound();
  return (
    <>
      {res.recipe && !res.recipe.adultOnly && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(res.recipe) }} />
      )}
      <RecipeView slug={slug} initial={res.recipe ?? null} initialError={res.error ?? null} />
    </>
  );
}
