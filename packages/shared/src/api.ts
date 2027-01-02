import type {
  AuthResponse, User, HomeFeed, Page, RecipeCard, RecipeDetail, EngagementType, FermentBatch,
  Plan, Subscription, BillingPeriod, PlanCode, ClassCourse, Experience, Product, OrderRequest,
  AdSlot, Placement, StudioDashboard, Statement, MasterDashboard, RevenuePolicy, Category, Level,
  ApiError, Role, PurchaseKind, ClassLessons, LessonPlayback, MyOrder, MyBooking, CheckoutRequest, PaymentIntent,
  ConfirmPaymentRequest, ConfirmBillingRequest, StoreProducts, StorePurchaseRequest, DeviceRegistration, AppNotification,
  UploadPurpose, Upload, CookLog, ClassLesson, SearchAutocomplete, SearchTrending,
} from "./types";
import { v3Endpoints, mergeApi } from "./v3api";
import { v4Endpoints } from "./v4api";
import { v5Endpoints } from "./v5api";
import { v6Endpoints } from "./v6api";
import { playEndpoints } from "./play";
import { worldEndpoints } from "./worldmap";
import { getLocale } from "./i18n";

/** 웹·앱·콘솔이 함께 쓰는 얇은 fetch 클라이언트. 토큰 저장 방식은 각 앱이 주입한다. */
export class ApiClientError extends Error {
  constructor(public status: number, public body: ApiError) { super(body.message); }
}

export interface ClientOptions {
  baseUrl: string; // 예: http://localhost:8080/api/v1
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  fetchImpl?: typeof fetch;
}

export type RecipeQuery = {
  q?: string; category?: Category; country?: string; level?: Level; maxMinutes?: number;
  have?: string[]; sort?: "VERIFIED" | "POPULAR" | "NEW" | "KCAL_ASC"; page?: number; size?: number; // v6 KCAL_ASC: 1인분 열량 낮은 순(모르는 것은 뒤로)
};

export function createApi(opts: ClientOptions) {
  const f = opts.fetchImpl ?? fetch;
  async function req<T>(method: string, path: string, body?: unknown, query?: Record<string, unknown>): Promise<T> {
    const url = new URL(opts.baseUrl.replace(/\/$/, "") + path);
    if (query) for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === "") continue;
      url.searchParams.set(k, Array.isArray(v) ? v.join(",") : String(v));
    }
    const token = await opts.getToken?.();
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const res = await f(url.toString(), {
      method,
      // FormData는 브라우저·RN이 boundary를 붙인 Content-Type을 직접 넣어야 하므로 지정하지 않는다
      headers: { ...(isForm ? {} : { "Content-Type": "application/json" }), "Accept-Language": getLocale(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!res.ok) throw new ApiClientError(res.status, data ?? { code: "HTTP_" + res.status, message: res.statusText });
    return data as T;
  }
  const get = <T>(p: string, q?: Record<string, unknown>) => req<T>("GET", p, undefined, q);
  const post = <T>(p: string, b?: unknown) => req<T>("POST", p, b ?? {});
  const put = <T>(p: string, b?: unknown) => req<T>("PUT", p, b ?? {});
  const patch = <T>(p: string, b?: unknown) => req<T>("PATCH", p, b ?? {});
  const del = <T>(p: string) => req<T>("DELETE", p);

  const http = { get, post, put, patch, del };
  return mergeApi(mergeApi(mergeApi(mergeApi(mergeApi(mergeApi({
    auth: {
      signup: (b: { email: string; password: string; displayName: string; asRole?: "CREATOR" | "BUSINESS"; over14?: boolean }) => post<AuthResponse>("/auth/signup", b),
      login: (b: { email: string; password: string }) => post<AuthResponse>("/auth/login", b),
      /** SNS 간편 로그인: 켜진 서비스(kakao · naver · google · line) */
      oauthProviders: () => get<string[]>("/auth/oauth/providers"),
      /** SNS 로그인에서 돌아온 일회용 code 를, 시작할 때 만든 verifier 로 로그인 토큰과 바꾼다 */
      oauthExchange: (b: { code: string; verifier: string }) => post<AuthResponse>("/auth/oauth/exchange", b),
      me: () => get<User>("/me"),
      verifyAdult: (b: { birthDate: string; name: string }) => post<User>("/me/adult-verification", b),
      preferences: (b: Partial<Pick<User, "avoidIngredients" | "unit">>) => put<User>("/me/preferences", b),
      /** 회원 탈퇴: 비밀번호가 필요한지(소셜로만 가입하면 확인 글만) */
      deletionInfo: () => get<{ needsPassword: boolean; confirmText: string }>("/me/deletion"),
      /** 회원 탈퇴 — 되돌릴 수 없다 */
      deleteAccount: (b: { password?: string; confirm: string }) => post<void>("/me/deletion", b),
    },
    home: () => get<HomeFeed>("/home"),
    recipes: {
      list: (q: RecipeQuery = {}) => get<Page<RecipeCard>>("/recipes", q),
      get: (idOrSlug: string | number) => get<RecipeDetail>(`/recipes/${idOrSlug}`),
      event: (id: number, type: EngagementType, extra?: { dwellMs?: number; rating?: number; step?: number }) => post<void>(`/recipes/${id}/events`, { type, ...extra }),
      save: (id: number) => post<void>(`/recipes/${id}/save`),
      unsave: (id: number) => del<void>(`/recipes/${id}/save`),
      saved: () => get<RecipeCard[]>("/me/saves"),
      /** 이 레시피와 재료·분류·나라가 비슷한 레시피 */
      similar: (id: number, size = 3) => get<RecipeCard[]>(`/recipes/${id}/similar`, { size }),
      /** 검색 결과가 0건일 때 보여 줄 비슷한 레시피 */
      suggest: (q: string, size = 3) => get<RecipeCard[]>("/recipes/suggest", { q, size }),
    },
    /** 찾기 자동완성 · 인기 검색어 · 기록(화면 언어별 — Accept-Language) */
    search: {
      autocomplete: (q: string, size = 6) => get<SearchAutocomplete>("/search/autocomplete", { q, size }),
      trending: () => get<SearchTrending>("/search/trending"),
      /** 검색어를 확정했을 때(엔터·제안 누름) 또는 검색으로 레시피를 골랐을 때(recipeId). 실패해도 화면은 그대로 */
      log: (b: { q?: string; recipeId?: number }) => post<void>("/search/log", b),
    },
    cooks: {
      list: () => get<CookLog[]>("/me/cooks"),
      create: (b: { recipeId: number; rating?: number; note?: string; photoUploadId?: string }) => post<CookLog>("/me/cooks", b),
    },
    uploads: {
      /** form: FormData에 file(파일)과 purpose(UploadPurpose)를 넣는다. RN은 { uri, name, type } 객체를 file로 넣는다. */
      create: (form: FormData) => req<Upload>("POST", "/uploads", form),
    },
    devices: {
      register: (b: DeviceRegistration) => post<void>("/me/devices", b),
      unregister: (token: string) => del<void>(`/me/devices/${encodeURIComponent(token)}`),
    },
    notifications: {
      list: (page = 0) => get<Page<AppNotification>>("/me/notifications", { page }),
      unread: () => get<{ count: number }>("/me/notifications/unread"),
      read: (ids?: number[]) => post<void>("/me/notifications/read", { ids: ids ?? [] }),
    },
    payments: {
      /** 웹 결제 시작. INSTANT 모드면 바로 status=DONE으로 돌아온다. */
      checkout: (b: CheckoutRequest) => post<PaymentIntent>("/payments/checkout", b),
      /** 결제 페이지용. 로그인 대신 checkoutToken(t)으로도 읽을 수 있다. */
      get: (orderNo: string, t?: string) => get<PaymentIntent>(`/payments/${orderNo}`, { t }),
      confirm: (b: ConfirmPaymentRequest) => post<PaymentIntent>("/payments/confirm", b),
      confirmBilling: (b: ConfirmBillingRequest) => post<PaymentIntent>("/payments/billing/confirm", b),
      fail: (orderNo: string, b: { code?: string; message?: string; t?: string }) => post<PaymentIntent>(`/payments/${orderNo}/fail`, b),
      mine: () => get<PaymentIntent[]>("/me/payments"),
    },
    pantry: {
      get: () => get<string[]>("/me/pantry"),
      set: (items: string[]) => put<string[]>("/me/pantry", { items }),
      aiSuggest: () => post<{ remaining: number; recipes: RecipeCard[] }>("/me/pantry/suggest"),
    },
    batches: {
      list: () => get<FermentBatch[]>("/me/batches"),
      create: (b: { name: string; recipeId?: number; startedAt?: string }) => post<FermentBatch>("/me/batches", b),
      log: (id: number, b: { tempC?: number; gravity?: number; note?: string }) => post<FermentBatch>(`/me/batches/${id}/logs`, b),
      finish: (id: number) => post<FermentBatch>(`/me/batches/${id}/finish`),
    },
    billing: {
      plans: () => get<Plan[]>("/billing/plans"),
      subscription: () => get<Subscription>("/me/subscription"),
      /** 웹 결제(PG). 앱은 인앱결제 → 서버 웹훅으로 반영되므로 이 함수를 쓰지 않는다. */
      webCheckout: (b: { plan: Exclude<PlanCode, "FREE">; period: BillingPeriod }) => post<Subscription>("/billing/web/checkout", b),
      cancel: () => post<Subscription>("/me/subscription/cancel"),
      pause: (months: 1 | 2 | 3) => post<Subscription>("/me/subscription/pause", { months }),
      /** 앱 인앱결제 단품 확정(영수증 확인). 웹 결제는 payments.checkout을 쓴다. */
      purchase: (b: StorePurchaseRequest) => post<{ purchaseId: number }>("/purchases", b),
      storeProducts: () => get<StoreProducts>("/billing/store-products"),
    },
    classes: {
      list: () => get<ClassCourse[]>("/classes"),
      get: (id: number) => get<ClassCourse>(`/classes/${id}`),
      /** 마스터 패스 시청 분 보고(1~30분 단위) — 클래스 풀 배분 근거 */
      watch: (id: number, minutes: number) => post<void>(`/classes/${id}/watch`, { minutes }),
      lessons: (id: number) => get<ClassLessons>(`/classes/${id}/lessons`),
      play: (id: number, lessonId: number) => get<LessonPlayback>(`/classes/${id}/lessons/${lessonId}/play`),
    },
    experiences: {
      list: () => get<Experience[]>("/experiences"),
      get: (id: number) => get<Experience>(`/experiences/${id}`),
      book: (id: number, b: { slotId: number; people: number }) => post<{ bookingId: number; amountKrw: number }>(`/experiences/${id}/bookings`, b),
    },
    commerce: {
      products: (q?: { recipeId?: number }) => get<Product[]>("/products", q),
      /** 개발용 즉시 주문(INSTANT 모드 전용). 실제 결제는 payments.checkout({kind:"ORDER"}) */
      order: (b: OrderRequest) => post<{ orderId: number; amountKrw: number }>("/orders", b),
      myOrders: () => get<MyOrder[]>("/me/orders"),
      myBookings: () => get<MyBooking[]>("/me/bookings"),
    },
    ads: {
      serve: (placement: Placement, recipeId?: number) => get<AdSlot | null>("/ads/serve", { placement, recipeId }),
      click: (impressionId: string) => post<void>(`/ads/${impressionId}/click`),
    },
    studio: {
      dashboard: (month?: string) => get<StudioDashboard>("/studio/dashboard", { month }),
      recipes: () => get<RecipeCard[]>("/studio/recipes"),
      recipe: (id: number) => get<RecipeDetail>(`/studio/recipes/${id}`),
      createRecipe: (b: Partial<RecipeDetail> & { tools?: string[] }) => post<RecipeDetail>("/studio/recipes", b),
      updateRecipe: (id: number, b: Partial<RecipeDetail> & { tools?: string[] }) => put<RecipeDetail>(`/studio/recipes/${id}`, b),
      submit: (id: number) => post<RecipeDetail>(`/studio/recipes/${id}/submit`),
      statements: () => get<Statement[]>("/studio/statements"),
      simulate: (b: { subscribersReached: number; cookCompletes: number; saves: number; qualifiedViews: number; adImpressions: number; paidSales: number; paidPriceKrw: number; classSales: number; classPriceKrw: number; tips: number }) =>
        post<{ lines: { stream: string; amount: number }[]; gross: number; withholding: number; net: number }>("/studio/simulate", b),
      products: () => get<Product[]>("/studio/products"),
      createProduct: (b: Partial<Product>) => post<Product>("/studio/products", b),
      experiences: () => get<Experience[]>("/studio/experiences"),
      createExperience: (b: Partial<Omit<Experience, "slots">> & { slots?: { startsAt: string; capacity: number }[] }) => post<Experience>("/studio/experiences", b),
      classes: () => get<ClassCourse[]>("/studio/classes"),
      createClass: (b: Partial<ClassCourse>) => post<ClassCourse>("/studio/classes", b),
      lessons: (classId: number) => get<(ClassLesson & { videoUrl?: string })[]>(`/studio/classes/${classId}/lessons`),
      saveLesson: (classId: number, b: { id?: number; title: string; minutes: number; preview: boolean; videoUploadId?: string; videoUrl?: string; order?: number; assignment?: string }) =>
        b.id ? put<ClassLesson>(`/studio/classes/${classId}/lessons/${b.id}`, b) : post<ClassLesson>(`/studio/classes/${classId}/lessons`, b),
      deleteLesson: (classId: number, lessonId: number) => del<void>(`/studio/classes/${classId}/lessons/${lessonId}`),
      storeProducts: () => get<StoreProducts>("/billing/store-products"),
      orders: () => get<{ id: number; createdAt: string; amountKrw: number; commissionKrw: number; sellerNetKrw: number; status: string; items: string }[]>("/studio/orders"),
      bookings: () => get<{ id: number; experience: string; startsAt: string; people: number; amountKrw: number; commissionKrw: number; hostNetKrw: number; status: string }[]>("/studio/bookings"),
      campaigns: () => get<StudioCampaign[]>("/studio/campaigns"),
      createCampaign: (b: Omit<StudioCampaign, "id" | "status" | "spentKrw" | "impressions" | "clicks" | "cooks">) => post<StudioCampaign>("/studio/campaigns", b),
      policy: () => get<RevenuePolicy>("/studio/policy"),
      settings: () => get<StudioSettings>("/studio/settings"),
      saveSettings: (b: Partial<StudioSettings>) => put<StudioSettings>("/studio/settings", b),
    },
    master: {
      dashboard: (month?: string) => get<MasterDashboard>("/master/dashboard", { month }),
      users: (q?: { q?: string; role?: Role; page?: number }) => get<Page<User & { suspended: boolean }>>("/master/users", q),
      updateUser: (id: number, b: { roles?: Role[]; suspended?: boolean }) => patch<User>(`/master/users/${id}`, b),
      moderation: () => get<RecipeDetail[]>("/master/moderation"),
      approve: (id: number, b?: { verified?: boolean }) => post<void>(`/master/moderation/${id}/approve`, b),
      reject: (id: number, reason: string) => post<void>(`/master/moderation/${id}/reject`, { reason }),
      campaigns: () => get<(StudioCampaign & { advertiser: string })[]>("/master/campaigns"),
      reviewCampaign: (id: number, approve: boolean) => post<void>(`/master/campaigns/${id}/${approve ? "approve" : "reject"}`),
      policy: () => get<RevenuePolicy>("/master/policy"),
      savePolicy: (p: RevenuePolicy) => put<RevenuePolicy>("/master/policy", p),
      closeMonth: (month: string) => post<{ statements: number; totalPayable: number }>(`/master/settlements/close`, { month }),
      statements: (month?: string) => get<(Statement & { payee: string; payeeKind: "INDIVIDUAL" | "BUSINESS" })[]>("/master/settlements", { month }),
      markPaid: (statementId: number) => post<void>(`/master/settlements/${statementId}/pay`),
      ledger: (q?: { month?: string; page?: number }) => get<Page<LedgerEntry>>("/master/ledger", q),
      ledgerCheck: () => get<{ imbalance: number }>("/master/ledger/check"),
      dataLicense: (b: { buyer: string; supplyKrw: number }) => post<{ purchaseId: number }>("/master/data-licenses", b),
      payments: (q?: { status?: PaymentIntent["status"]; page?: number }) => get<Page<PaymentIntent & { userId: number; paymentKey?: string; method?: string }>>("/master/payments", q),
      cancelPayment: (orderNo: string, reason: string) => post<PaymentIntent>(`/master/payments/${orderNo}/cancel`, { reason }),
    },
  }, v3Endpoints(http)), v4Endpoints(http)), v5Endpoints(http)), v6Endpoints(http)), playEndpoints(http)), worldEndpoints(http));
}
export type Api = ReturnType<typeof createApi>;

export interface StudioCampaign {
  id: number;
  name: string;
  placement: Placement;
  billing: "CPM" | "CPC" | "CPCOOK" | "FLAT";
  dailyBudgetKrw: number;
  totalBudgetKrw: number;
  startDate: string;
  endDate: string;
  title: string;
  imageUrl: string;
  landingRecipeId?: number;
  landingProductId?: number;
  targetCategory?: Category;
  targeting?: import("./types").AdTargeting; // v4 문맥 타기팅(선택)
  status: "PENDING" | "ACTIVE" | "PAUSED" | "REJECTED" | "ENDED";
  spentKrw: number;
  impressions: number;
  clicks: number;
  cooks: number;
}
export interface StudioSettings {
  kind: "INDIVIDUAL" | "BUSINESS";
  handle: string;
  bio: string;
  dataLicenseOptIn: boolean;
  partnerPro: boolean;
  payoutBank?: string;
  payoutAccountMasked?: string;
  payoutAccount?: string; // 저장 요청 전용(서버는 마스킹해서만 보관)
  businessRegNo?: string; // 사업자등록번호(사업자)
  liquorLicense?: string; // 주류 통신판매 자격(전통주 판매자)
}
export interface LedgerEntry {
  id: number;
  at: string;
  account: string; // 예: PLATFORM_REVENUE, CREATOR_PAYABLE:12, CHANNEL_FEE, VAT_PAYABLE, CASH
  debit: number;
  credit: number;
  ref: string; // PURCHASE:123 등
  memo: string;
}
