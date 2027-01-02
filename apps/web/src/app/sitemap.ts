import type { MetadataRoute } from "next";
import { serverApi } from "@/lib/api";
import { SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const fixed: MetadataRoute.Sitemap = ["", "/play", "/play/pot", "/map", "/time-travel", "/search", "/pricing", "/classes", "/experiences", "/shop", "/safety", "/ranking", "/seasonal", "/guides", "/tools", "/community", "/shorts", "/jobs", "/lives", "/magazine", "/testers", "/drinks", "/brew-recipes"].map((p) => ({
    url: `${SITE_URL}${p}`, lastModified: now, changeFrequency: "daily", priority: p === "" ? 1 : 0.6,
  }));
  try {
    // 공개 레시피만(서버가 비로그인 요청에서 성인 전용을 뺀다)
    const page = await serverApi.recipes.list({ size: 500, sort: "NEW" });
    const recipes: MetadataRoute.Sitemap = page.items.filter((r) => !r.adultOnly).map((r) => ({
      url: `${SITE_URL}/recipes/${r.slug}`, changeFrequency: "weekly", priority: 0.8,
    }));
    return [...fixed, ...recipes];
  } catch {
    return fixed; // API가 꺼져 있어도 사이트맵은 나온다
  }
}
