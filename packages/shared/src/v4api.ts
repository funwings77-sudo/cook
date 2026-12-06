/** v4 엔드포인트 — createApi가 기존 네임스페이스에 합친다(api.lives.list, api.studio.promotions 처럼). 기준 경로는 /api/v1. */
import type { Http } from "./v3api";
import type { BatchKind, FermentBatch, Page, Product, RecipeCard } from "./types";
import type {
  LiveSession, LiveJoin, LiveInput, Promotion, PromotionInput, MyCoupon, PromotionReport, SponsorBrief, SponsorBriefInput,
  SponsorApplication, TesterCampaign, TesterCampaignInput, TesterApplication, ProductReview, MagazineIssueCard, MagazineIssue,
  MagazineInput, RecipeTools, RegionCount, CountryCount, BarcodeLookup, BrandInsight, RecipePairings, DrinkPairings, Drink, InventoryItem,
  InventoryInput, InventoryUseResult, FermentStyle, TastingNote, TastingInput, TastingStats, TastingKind, BrewRecipe, BrewRecipeQuery,
  DeviceToken,
} from "./v4";

export function v4Endpoints({ get, post, put, del }: Http) {
  return {
    // ─────────── A1 라이브 ───────────
    lives: {
      /** 다가오는·진행 중 라이브(끝난 것은 status=ENDED로 다시 보기 있는 것만) */
      list: (q: { status?: "UPCOMING" | "ENDED"; classId?: number; page?: number } = {}) => get<Page<LiveSession>>("/lives", q),
      get: (id: number) => get<LiveSession>(`/lives/${id}`),
      rsvp: (id: number) => post<LiveSession>(`/lives/${id}/rsvp`),
      cancelRsvp: (id: number) => del<LiveSession>(`/lives/${id}/rsvp`),
      /** 권한 없으면 403 PLAN_REQUIRED(결제는 checkout {kind:"LIVE", liveId}), 시작 10분 전보다 이르면 409 NOT_READY */
      join: (id: number) => get<LiveJoin>(`/lives/${id}/join`),
      mine: () => get<LiveSession[]>("/me/lives"),
    },
    // ─────────── A2 판촉 쿠폰 ───────────
    promotions: {
      /** productId 또는 recipeId(그 레시피 재료에 연결된 상품의 쿠폰) */
      list: (q: { productId?: number; recipeId?: number } = {}) => get<Promotion[]>("/promotions", q),
      /** 1인 1장, 남은 수량 없으면 409 SOLD_OUT */
      claim: (id: number) => post<MyCoupon>(`/promotions/${id}/claim`),
      myCoupons: (status: "USABLE" | "ALL" = "USABLE") => get<MyCoupon[]>("/me/coupons", { status }),
    },
    // ─────────── A4 체험단·상품 리뷰 ───────────
    testers: {
      list: (q: { page?: number } = {}) => get<Page<TesterCampaign>>("/tester-campaigns", q),
      get: (id: number) => get<TesterCampaign>(`/tester-campaigns/${id}`),
      apply: (id: number, answers: string[]) => post<TesterApplication>(`/tester-campaigns/${id}/apply`, { answers }),
      mine: () => get<TesterApplication[]>("/me/tester-applications"),
      /** 선정된 뒤 배송지 입력 */
      shipping: (applicationId: number, b: { name: string; phone: string; address: string }) => put<TesterApplication>(`/me/tester-applications/${applicationId}/shipping`, b),
      review: (applicationId: number, b: { rating: number; text: string; photoUploadId?: string }) => post<ProductReview>(`/me/tester-applications/${applicationId}/review`, b),
    },
    products: {
      reviews: (productId: number, page = 0) => get<Page<ProductReview>>(`/products/${productId}/reviews`, { page }),
      /** 구매자 리뷰(그 상품을 산 사람만, 1인 1개) */
      review: (productId: number, b: { rating: number; text: string; photoUploadId?: string }) => post<ProductReview>(`/products/${productId}/reviews`, b),
      /** 마켓 상품 안에서만 찾는다(외부 바코드 DB 없음) */
      /** 상품 1개(입점 심사 통과한 판매 중 상품만) */
      get: (id: number) => get<Product>(`/products/${id}`),
      byBarcode: (code: string) => get<BarcodeLookup>(`/products/barcode/${encodeURIComponent(code)}`),
    },
    // ─────────── A5 매거진 ───────────
    magazine: {
      list: () => get<MagazineIssueCard[]>("/magazine"),
      get: (slug: string) => get<MagazineIssue>(`/magazine/${encodeURIComponent(slug)}`),
    },
    // ─────────── A6 도구·지역 / B1 페어링 ───────────
    recipes: {
      tools: (id: number) => get<RecipeTools>(`/recipes/${id}/tools`),
      guides: (id: number) => get<import("./v4").RecipeGuides>(`/recipes/${id}/guides`),
      regions: (country?: string) => get<RegionCount[]>("/recipes/regions", { country }),
      countries: () => get<CountryCount[]>("/recipes/countries"),
      themes: (country?: string) => get<import("./types").ThemeCount[]>("/recipes/themes", { country }),
      pairings: (id: number) => get<RecipePairings>(`/recipes/${id}/pairings`),
    },
    drinks: {
      list: () => get<Drink[]>("/drinks"), // 미성년·비로그인은 무알코올만
      pairings: (slug: string) => get<DrinkPairings>(`/drinks/${encodeURIComponent(slug)}/pairings`),
    },
    pantry: {
      /** 바코드로 찾은 상품의 재료(ingredientSlug)를 냉장고 재료에 추가 → 바뀐 냉장고 목록 */
      addByBarcode: (code: string) => post<string[]>("/me/pantry/barcode", { code }),
    },
    // ─────────── B2 재고 ───────────
    inventory: {
      list: (category?: InventoryItem["category"]) => get<InventoryItem[]>("/me/inventory", { category }),
      create: (b: InventoryInput) => post<InventoryItem>("/me/inventory", b),
      update: (id: number, b: InventoryInput) => put<InventoryItem>(`/me/inventory/${id}`, b),
      remove: (id: number) => del<void>(`/me/inventory/${id}`),
      adjust: (id: number, delta: number, reason?: string) => post<InventoryItem>(`/me/inventory/${id}/adjust`, { delta, reason }),
      /** 레시피 재료만큼 재고에서 빼기(이름·재료 사전으로 맞춤). dryRun이면 빼지 않고 결과만 */
      useForRecipe: (b: { recipeId: number; servings?: number; dryRun?: boolean }) => post<InventoryUseResult>("/me/inventory/use-recipe", b),
    },
    // ─────────── B3 스타일 / B5 라이브러리 / B6 기기 ───────────
    styles: {
      list: (kind?: BatchKind) => get<FermentStyle[]>("/ferment-styles", { kind }),
    },
    brewRecipes: {
      list: (q: BrewRecipeQuery = {}) => get<Page<BrewRecipe>>("/brew-recipes", q as Record<string, unknown>),
      get: (id: number) => get<BrewRecipe>(`/brew-recipes/${id}`),
      like: (id: number) => post<void>(`/brew-recipes/${id}/like`),
      unlike: (id: number) => del<void>(`/brew-recipes/${id}/like`),
      /** 내 새 배치로 복사 */
      clone: (id: number, b: { name?: string; startedAt?: string } = {}) => post<FermentBatch>(`/brew-recipes/${id}/clone`, b),
      mine: () => get<BrewRecipe[]>("/me/brew-recipes"),
      remove: (id: number) => del<void>(`/me/brew-recipes/${id}`),
    },
    batches: {
      /** 배치를 레시피로 공유(공개). 술 종류는 성인만 */
      share: (id: number, b: { name: string; summary: string; volumeL?: number; style?: string }) => post<BrewRecipe>(`/me/batches/${id}/share`, b),
      setStyle: (id: number, style: string | null) => put<FermentBatch>(`/me/batches/${id}/style`, { style }),
      /** 새 토큰 발급·교체 — 토큰 원문은 이 응답에서 한 번만(서버는 해시만 저장) */
      deviceToken: (id: number) => post<DeviceToken>(`/me/batches/${id}/device-token`),
      /** token은 가린 값("••••" + 끝 4자), 없으면 null */
      getDeviceToken: (id: number) => get<DeviceToken | null>(`/me/batches/${id}/device-token`),
      revokeDeviceToken: (id: number) => del<void>(`/me/batches/${id}/device-token`),
    },
    // ─────────── B4 시음 기록 ───────────
    tastings: {
      list: (q: { kind?: TastingKind; page?: number } = {}) => get<Page<TastingNote>>("/me/tastings", q),
      get: (id: number) => get<TastingNote>(`/me/tastings/${id}`),
      create: (b: TastingInput) => post<TastingNote>("/me/tastings", b),
      update: (id: number, b: TastingInput) => put<TastingNote>(`/me/tastings/${id}`, b),
      remove: (id: number) => del<void>(`/me/tastings/${id}`),
      stats: () => get<TastingStats>("/me/tastings/stats"),
    },
    // ─────────── 스튜디오(크리에이터·사업자) ───────────
    studio: {
      lives: () => get<LiveSession[]>("/studio/lives"),
      createLive: (b: LiveInput) => post<LiveSession>("/studio/lives", b),
      updateLive: (id: number, b: LiveInput) => put<LiveSession>(`/studio/lives/${id}`, b),
      cancelLive: (id: number) => post<LiveSession>(`/studio/lives/${id}/cancel`),
      /** 끝난 라이브에 다시 보기 연결(클래스 강의 id 또는 https 주소) */
      liveReplay: (id: number, b: { lessonId?: number; replayUrl?: string }) => post<LiveSession>(`/studio/lives/${id}/replay`, b),
      liveAttendees: (id: number) => get<{ user: { id: number; displayName: string }; rsvpAt: string; paid: boolean }[]>(`/studio/lives/${id}/attendees`),

      promotions: () => get<(Promotion & { quantity: number })[]>("/studio/promotions"),
      createPromotion: (b: PromotionInput) => post<Promotion>("/studio/promotions", b),
      pausePromotion: (id: number, paused: boolean) => post<Promotion>(`/studio/promotions/${id}/${paused ? "pause" : "resume"}`),
      promotionReport: (id: number) => get<PromotionReport>(`/studio/promotions/${id}/report`),

      // 협찬 — 사업자
      briefs: () => get<SponsorBrief[]>("/studio/briefs"),
      createBrief: (b: SponsorBriefInput) => post<SponsorBrief>("/studio/briefs", b),
      closeBrief: (id: number) => post<SponsorBrief>(`/studio/briefs/${id}/close`),
      briefApplications: (id: number) => get<SponsorApplication[]>(`/studio/briefs/${id}/applications`),
      /** 수락하면 402 PAYMENT_REQUIRED → checkout {kind:"SPONSORSHIP", applicationId}. 결제되면 ACCEPTED */
      acceptApplication: (id: number) => post<SponsorApplication>(`/studio/sponsor-applications/${id}/accept`),
      rejectApplication: (id: number) => post<SponsorApplication>(`/studio/sponsor-applications/${id}/reject`),
      // 협찬 — 크리에이터
      briefMarket: (q: { category?: string; page?: number } = {}) => get<Page<SponsorBrief>>("/studio/brief-market", q),
      applyBrief: (id: number, b: { pitch: string; sampleRecipeIds: number[] }) => post<SponsorApplication>(`/studio/briefs/${id}/apply`, b),
      mySponsorships: () => get<SponsorApplication[]>("/studio/my-sponsorships"),
      /** 협찬 레시피 제출(검수 통과하면 COMPLETED → 다음 정산에 SPONSORSHIP 85%) */
      deliver: (applicationId: number, recipeId: number) => post<SponsorApplication>(`/studio/my-sponsorships/${applicationId}/deliver`, { recipeId }),

      testerCampaigns: () => get<TesterCampaign[]>("/studio/tester-campaigns"),
      createTesterCampaign: (b: TesterCampaignInput) => post<TesterCampaign>("/studio/tester-campaigns", b),
      testerApplicants: (id: number) => get<TesterApplication[]>(`/studio/tester-campaigns/${id}/applicants`),
      selectTesters: (id: number, applicationIds: number[]) => post<TesterCampaign>(`/studio/tester-campaigns/${id}/select`, { applicationIds }),

      updateProductExtras: (id: number, b: { barcode?: string; tools?: string[] }) => put<Product>(`/studio/products/${id}/extras`, b),
      setRecipeRegion: (recipeId: number, region: string | null) => put<void>(`/studio/recipes/${recipeId}/region`, { region }),
      brandInsights: (year?: number) => get<BrandInsight>("/studio/brand-insights", { year }),
    },
    // ─────────── 슈퍼 마스터 ───────────
    master: {
      pendingProducts: () => get<Product[]>("/master/products/pending"),
      reviewProduct: (id: number, b: { approve: boolean; note?: string }) => post<Product>(`/master/products/${id}/review`, b),
      promotions: (status?: string) => get<Promotion[]>("/master/promotions", { status }),
      reviewPromotion: (id: number, approve: boolean) => post<Promotion>(`/master/promotions/${id}/${approve ? "approve" : "reject"}`),
      magazine: () => get<(MagazineIssueCard & { published: boolean })[]>("/master/magazine"),
      magazineIssue: (slug: string) => get<MagazineInput>(`/master/magazine/${encodeURIComponent(slug)}`),
      saveMagazine: (b: MagazineInput) => put<MagazineIssueCard>(`/master/magazine/${encodeURIComponent(b.slug)}`, b),
      deleteMagazine: (slug: string) => del<void>(`/master/magazine/${encodeURIComponent(slug)}`),
      brands: (year?: number) => get<BrandInsight[]>("/master/brands", { year }),
      lives: () => get<LiveSession[]>("/master/lives"),
      sponsorships: () => get<SponsorApplication[]>("/master/sponsorships"),
      testerCampaigns: () => get<TesterCampaign[]>("/master/tester-campaigns"),
    },
  };
}

export type { RecipeCard };
