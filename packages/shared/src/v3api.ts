/** v3 엔드포인트 — createApi가 기존 네임스페이스에 합쳐서 내보낸다(api.recipes.ranking 처럼 쓰면 된다). */
import type {
  IngredientInfo, SeasonalFeed, RankingEntry, Guide, GuideCard, GuideInput, GuideType, ShortsPage, ShoppingList, RecipeCollection,
  RecipeNote, MealPlan, MealSlot, MealSuggestRequest, ImportRequest, ImportResult, RecipeDraft, ExtractJob, ExtractPhotosRequest, AiPantryRecipeRequest, AiPantryRecipeResult,
  AiFermentHelpRequest, AiFermentHelpResult, AiSubstituteResult, AiUsage, PublicCook, ReviewInput, ReviewPage, Board, Thread, ThreadDetail, Answer, ReportTarget, Report,
  CreatorPage, Submission, Certificate, Job, JobInput, JobApplication, JobRole, Employment, HiringStatus, Team, ApiKeyInfo, ApiUsage,
  NutritionAnalysis, CampaignReport, PriceCompare, RecipeQueryV3, ImageCredit, FoodProduct, FoodProductPage,
} from "./v3";
import type { Page, RecipeCard, RecipeDetail, FermentBatch, BatchKind, CookLog, Category } from "./types";

export interface Http {
  get: <T>(p: string, q?: Record<string, unknown>) => Promise<T>;
  post: <T>(p: string, b?: unknown) => Promise<T>;
  put: <T>(p: string, b?: unknown) => Promise<T>;
  patch: <T>(p: string, b?: unknown) => Promise<T>;
  del: <T>(p: string) => Promise<T>;
}

export function v3Endpoints({ get, post, put, patch, del }: Http) {
  return {
    recipes: {
      /** 기존 검색 + 제외 재료·식단·알레르기·재료비·식단 역할·인원 */
      search: (q: import("./api").RecipeQuery & RecipeQueryV3) => get<Page<RecipeCard>>("/recipes", q as Record<string, unknown>),
      ranking: (q: { period?: "WEEK" | "MONTH"; category?: Category; size?: number } = {}) => get<RankingEntry[]>("/recipes/ranking", q),
      /** 공개 조리 인증(후기) */
      cooks: (id: number, page = 0) => get<ReviewPage>(`/recipes/${id}/cooks`, { page }),
    },
    cooks: {
      createV3: (b: { recipeId: number; rating?: number; note?: string; photoUploadId?: string; videoUploadId?: string; public?: boolean; comment?: string }) => post<CookLog>("/me/cooks", b),
      /** 내 후기 고치기 · 지우기 */
      update: (cookId: number, b: ReviewInput) => put<CookLog>(`/me/cooks/${cookId}`, b),
      remove: (cookId: number) => del<void>(`/me/cooks/${cookId}`),
      like: (cookId: number) => post<void>(`/cooks/${cookId}/like`),
      unlike: (cookId: number) => del<void>(`/cooks/${cookId}/like`),
      /** 레시피 크리에이터만 */
      reply: (cookId: number, text: string) => post<PublicCook>(`/cooks/${cookId}/reply`, { text }),
    },
    ingredients: {
      search: (q: string, size = 20) => get<IngredientInfo[]>("/ingredients", { q, size }),
      /** 레시피에 많이 쓰인 재료(공개 레시피 수 순) — 냉장고털기 재료 고르기 */
      popular: (size = 120) => get<{ slug: string; name: string; group: IngredientInfo["group"]; count: number }[]>("/ingredients/popular", { size }),
      get: (slug: string) => get<IngredientInfo>(`/ingredients/${encodeURIComponent(slug)}`),
      compare: (slug: string) => get<PriceCompare>(`/ingredients/${encodeURIComponent(slug)}/products`),
      packaged: (slug: string, size = 12) => get<FoodProductPage>(`/ingredients/${encodeURIComponent(slug)}/packaged`, { size }),
      analyze: (lines: { name: string; grams?: number; household?: string }[], servings?: number) => post<NutritionAnalysis>("/ingredients/analyze", { lines, servings }),
    },
    seasonal: {
      get: (month?: number) => get<SeasonalFeed>("/seasonal", { month }),
    },
    foodProducts: {
      search: (q?: string, size = 20) => get<FoodProductPage>("/food-products", { q, size }),
      get: (barcode: string) => get<FoodProduct>(`/food-products/${encodeURIComponent(barcode)}`),
    },
    guides: {
      list: (q: { type?: GuideType; q?: string } = {}) => get<GuideCard[]>("/guides", q),
      get: (slug: string) => get<Guide>(`/guides/${encodeURIComponent(slug)}`),
    },
    shorts: {
      feed: (cursor?: string) => get<ShortsPage>("/shorts", { cursor }),
      like: (id: string) => post<void>(`/shorts/${encodeURIComponent(id)}/like`),
      unlike: (id: string) => del<void>(`/shorts/${encodeURIComponent(id)}/like`),
    },
    shopping: {
      get: () => get<ShoppingList>("/me/shopping"),
      add: (b: { name: string; amount?: string }) => post<ShoppingList>("/me/shopping/items", b),
      fromRecipe: (b: { recipeId: number; servings?: number; skipPantry?: boolean }) => post<ShoppingList>("/me/shopping/from-recipe", b),
      update: (id: number, b: { checked?: boolean; name?: string; amount?: string }) => patch<ShoppingList>(`/me/shopping/items/${id}`, b),
      remove: (id: number) => del<ShoppingList>(`/me/shopping/items/${id}`),
      clearChecked: () => post<ShoppingList>("/me/shopping/clear-checked"),
      /** 산 것(체크한 것)을 냉장고 재료로 옮기고 목록에서 지운다 */
      checkedToPantry: () => post<ShoppingList>("/me/shopping/checked-to-pantry"),
      /** 마켓 상품이 연결된 항목을 장바구니용 주문 목록으로 */
      cartItems: () => get<{ productId: number; qty: number }[]>("/me/shopping/cart-items"),
    },
    collections: {
      list: () => get<RecipeCollection[]>("/me/collections"),
      create: (b: { name: string; emoji?: string }) => post<RecipeCollection>("/me/collections", b),
      update: (id: number, b: { name?: string; emoji?: string }) => put<RecipeCollection>(`/me/collections/${id}`, b),
      remove: (id: number) => del<void>(`/me/collections/${id}`),
      get: (id: number) => get<{ collection: RecipeCollection; recipes: RecipeCard[] }>(`/me/collections/${id}`),
      add: (id: number, recipeId: number) => post<RecipeCollection>(`/me/collections/${id}/recipes`, { recipeId }),
      removeRecipe: (id: number, recipeId: number) => del<RecipeCollection>(`/me/collections/${id}/recipes/${recipeId}`),
      /** 이 레시피가 들어 있는 박스 id들 */
      containing: (recipeId: number) => get<number[]>(`/me/collections/containing/${recipeId}`),
    },
    notes: {
      get: (recipeId: number) => get<RecipeNote>(`/me/notes/${recipeId}`),
      save: (recipeId: number, text: string) => put<RecipeNote>(`/me/notes/${recipeId}`, { text }),
    },
    mealPlan: {
      get: (weekStart?: string) => get<MealPlan>("/me/meal-plan", { week: weekStart }),
      add: (b: { date: string; slot: MealSlot; recipeId: number; servings: number }) => post<MealPlan>("/me/meal-plan/entries", b),
      remove: (entryId: number) => del<MealPlan>(`/me/meal-plan/entries/${entryId}`),
      suggest: (b: MealSuggestRequest) => post<MealPlan>("/me/meal-plan/suggest", b),
      toShopping: (weekStart: string) => post<ShoppingList>("/me/meal-plan/to-shopping", { weekStart }),
    },
    myRecipes: {
      list: () => get<RecipeCard[]>("/me/recipes"),
      import: (b: ImportRequest) => post<ImportResult>("/me/recipes/import", b),
      /** 사진(POST /uploads purpose=IMPORT_IMAGE 로 올린 id 1~4개)으로 추출 시작 → 작업. 영상 파일은 웹 lib/upload 의 uploadExtractVideo */
      extractPhotos: (b: ExtractPhotosRequest) => post<ExtractJob>("/me/recipes/extract/photos", b),
      /** 영상 공유 링크(유튜브 · 쇼츠 · 틱톡 · 릴스) — 영상은 내려받지 않고 제목 · 설명란 · 대표 이미지만 */
      extractLink: (b: { url: string; dishHint?: string }) => post<ExtractJob>("/me/recipes/extract/link", b),
      /** 기기 안에서 받아 적은 영상 속 말(영상은 보내지 않음) */
      extractTranscript: (b: { segments: { start: number; end: number; text: string }[]; durationSeconds?: number; dishHint?: string }) =>
        post<ExtractJob>("/me/recipes/extract/transcript", b),
      extractJob: (id: string) => get<ExtractJob>(`/me/recipes/extract/jobs/${encodeURIComponent(id)}`),
      create: (draft: RecipeDraft) => post<RecipeDetail>("/me/recipes", draft),
      update: (id: number, draft: RecipeDraft) => put<RecipeDetail>(`/me/recipes/${id}`, draft),
      remove: (id: number) => del<void>(`/me/recipes/${id}`),
    },
    ai: {
      usage: () => get<AiUsage>("/ai/usage"),
      pantryRecipe: (b: AiPantryRecipeRequest = {}) => post<AiPantryRecipeResult>("/ai/pantry-recipe", b),
      fermentHelp: (b: AiFermentHelpRequest) => post<AiFermentHelpResult>("/ai/ferment-help", b),
      substitute: (recipeId: number, ingredient: string) => post<AiSubstituteResult>("/ai/substitute", { recipeId, ingredient }),
    },
    community: {
      threads: (q: { board?: Board; q?: string; expert?: boolean; mine?: boolean; page?: number } = {}) => get<Page<Thread>>("/community/threads", q),
      thread: (id: number) => get<ThreadDetail>(`/community/threads/${id}`),
      /** expertRequested는 구독 회원만(FREE는 402 PLAN_REQUIRED) — 48시간 안에 검수 크리에이터가 답변 */
      ask: (b: { board: Board; title: string; body: string; recipeId?: number; photoUploadIds?: string[]; expertRequested?: boolean }) => post<Thread>("/community/threads", b),
      answer: (threadId: number, body: string) => post<Answer>(`/community/threads/${threadId}/answers`, { body }),
      accept: (answerId: number) => post<void>(`/community/answers/${answerId}/accept`),
      helpful: (answerId: number) => post<void>(`/community/answers/${answerId}/helpful`),
    },
    reports: {
      create: (b: { targetType: ReportTarget; targetId: number; reason: string }) => post<void>("/reports", b),
    },
    creators: {
      page: (handle: string) => get<CreatorPage>(`/creators/${encodeURIComponent(handle)}`),
      follow: (creatorId: number) => post<void>(`/creators/${creatorId}/follow`),
      unfollow: (creatorId: number) => del<void>(`/creators/${creatorId}/follow`),
      feed: (page = 0) => get<Page<RecipeCard>>("/me/feed", { page }),
      following: () => get<CreatorPage["creator"][]>("/me/following"),
    },
    batches: {
      createV3: (b: { name: string; kind: BatchKind; recipeId?: number; startedAt?: string; og?: number; targetFg?: number; feedEveryHours?: number; timeline?: { afterDays: number; text: string }[] }) =>
        post<FermentBatch>("/me/batches", b),
      logV3: (id: number, b: { tempC?: number; gravity?: number; ph?: number; note?: string; photoUploadId?: string }) => post<FermentBatch>(`/me/batches/${id}/logs`, b),
      feed: (id: number, b: { flourG?: number; waterG?: number; note?: string } = {}) => post<FermentBatch>(`/me/batches/${id}/feed`, b),
      stepDone: (id: number, index: number) => post<FermentBatch>(`/me/batches/${id}/timeline/${index}/done`),
      finishV3: (id: number, b: { rating?: number; note?: string } = {}) => post<FermentBatch>(`/me/batches/${id}/finish`, b),
      get: (id: number) => get<FermentBatch>(`/me/batches/${id}`),
    },
    learning: {
      complete: (classId: number, lessonId: number, completed = true) => post<void>(`/classes/${classId}/lessons/${lessonId}/progress`, { completed }),
      submit: (classId: number, lessonId: number, b: { photoUploadId: string; note?: string }) => post<Submission>(`/classes/${classId}/lessons/${lessonId}/submissions`, b),
      mySubmissions: (classId: number) => get<Submission[]>(`/classes/${classId}/submissions/mine`),
      /** 모든 강의를 보고 과제를 통과하면 발급(아니면 409 NOT_ELIGIBLE) */
      certificate: (classId: number) => post<Certificate>(`/classes/${classId}/certificate`),
      myCertificates: () => get<Certificate[]>("/me/certificates"),
      verify: (code: string) => get<Certificate>(`/certificates/${encodeURIComponent(code)}`),
    },
    jobs: {
      list: (q: { q?: string; region?: string; role?: JobRole; employment?: Employment; page?: number } = {}) => get<Page<Job>>("/jobs", q),
      get: (id: number) => get<Job>(`/jobs/${id}`),
      apply: (id: number, b: { message: string; portfolioUrl?: string; certificateCodes?: string[] }) => post<JobApplication>(`/jobs/${id}/apply`, b),
      myApplications: () => get<JobApplication[]>("/me/applications"),
    },
    team: {
      /** 내가 회사 팀 이용권 멤버인지(초대 수락 포함) */
      mine: () => get<{ studio: string; expiresAt: string; status?: "INVITED" | "ACTIVE" } | null>("/me/team"),
      accept: () => post<void>("/me/team/accept"),
    },
    studio: {
      lessonAssignment: (classId: number, lessonId: number, assignment: string) => put<void>(`/studio/classes/${classId}/lessons/${lessonId}/assignment`, { assignment }),
      submissions: (status: "PENDING" | "ALL" = "PENDING") => get<Submission[]>("/studio/submissions", { status }),
      grade: (id: number, b: { score: number; passed: boolean; feedback: string }) => post<Submission>(`/studio/submissions/${id}/grade`, b),
      expertQuestions: () => get<Thread[]>("/studio/expert-questions"),
      cookReviews: (page = 0) => get<Page<PublicCook & { recipe: { id: number; title: string } }>>("/studio/cooks", { page }),
      hiring: () => get<HiringStatus>("/studio/hiring"),
      jobs: () => get<Job[]>("/studio/jobs"),
      job: (id: number) => get<Job>(`/studio/jobs/${id}`),
      createJob: (b: JobInput) => post<Job>("/studio/jobs", b),
      updateJob: (id: number, b: JobInput) => put<Job>(`/studio/jobs/${id}`, b),
      /** 채용 이용권이 있으면 바로 OPEN, 없으면 402 PAYMENT_REQUIRED → checkout({kind:"JOB_POST", jobId}) */
      publishJob: (id: number) => post<Job>(`/studio/jobs/${id}/publish`),
      closeJob: (id: number) => post<Job>(`/studio/jobs/${id}/close`),
      applications: (jobId: number) => get<JobApplication[]>(`/studio/jobs/${jobId}/applications`),
      setApplicationStatus: (id: number, status: JobApplication["status"]) => post<JobApplication>(`/studio/applications/${id}/status`, { status }),
      team: () => get<Team>("/studio/team"),
      invite: (email: string) => post<Team>("/studio/team/members", { email }),
      removeMember: (memberId: number) => del<Team>(`/studio/team/members/${memberId}`),
      apiKeys: () => get<ApiKeyInfo[]>("/studio/api-keys"),
      createApiKey: (name: string) => post<ApiKeyInfo>("/studio/api-keys", { name }),
      revokeApiKey: (id: number) => del<void>(`/studio/api-keys/${id}`),
      apiUsage: (month?: string) => get<ApiUsage>("/studio/api-usage", { month }),
      campaignReport: (id: number) => get<CampaignReport>(`/studio/campaigns/${id}/report`),
      updateProductInfo: (id: number, b: { netGrams?: number; ingredientSlug?: string; nutrition?: import("./types").Product["nutrition"]; allergens?: import("./types").Allergen[]; ingredientsText?: string }) =>
        put<import("./types").Product>(`/studio/products/${id}/info`, b),
    },
    credits: {
      /** 공개: 시드 사진의 작가·라이선스·원본 링크 */
      images: () => get<ImageCredit[]>("/credits/images"),
    },
    master: {
      guides: () => get<Guide[]>("/master/guides"),
      saveGuide: (b: GuideInput) => put<Guide>(`/master/guides/${encodeURIComponent(b.slug)}`, b),
      deleteGuide: (slug: string) => del<void>(`/master/guides/${encodeURIComponent(slug)}`),
      reports: (status: "OPEN" | "ALL" = "OPEN") => get<Report[]>("/master/reports", { status }),
      resolveReport: (id: number, b: { action: "DISMISS" | "HIDE_TARGET"; note?: string }) => post<Report>(`/master/reports/${id}/resolve`, b),
      ingredients: (q?: string) => get<IngredientInfo[]>("/master/ingredients", { q }),
      saveIngredient: (b: IngredientInfo) => put<IngredientInfo>(`/master/ingredients/${encodeURIComponent(b.slug)}`, b),
      jobs: () => get<Job[]>("/master/jobs"),
      b2b: (month?: string) => get<{ month: string; hiringKrw: number; teamSeatsKrw: number; apiKrw: number; activeTeams: number; openJobs: number; apiCalls: number }>("/master/b2b", { month }),
    },
  };
}

/** 같은 이름의 네임스페이스는 합친다(기존 함수 유지 + v3 함수 추가). */
export function mergeApi<A extends Record<string, object>, B extends Record<string, object>>(a: A, b: B) {
  const out: Record<string, object> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = { ...(out[k] ?? {}), ...v };
  return out as { [K in keyof A | keyof B]: (K extends keyof A ? A[K] : unknown) & (K extends keyof B ? B[K] : unknown) };
}
