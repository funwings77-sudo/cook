# SOTDAM API 계약 (v1 · v2 · v3)

> v3(재료 사전·장보기·식단·가져오기·AI·커뮤니티·발효 도구·학습·채용·팀 이용권·데이터 API) 엔드포인트와 응답 형태는 `packages/shared/src/v3api.ts`·`v3.ts`가 기준이고, 기능 설명·한도·가격은 `docs/FEATURES.md`에 있습니다.

- Base URL: `http://localhost:8080/api/v1` (환경변수 `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL`)
- 인증: `Authorization: Bearer <JWT>` — `/auth/login`, `/auth/signup` 응답의 `accessToken`
- 공용 패키지 참조: 각 앱 package.json에 `"@sotdam/shared": "file:../../packages/shared"`
- 타입 원본: `packages/shared/src/types.ts`, 호출 함수: `packages/shared/src/api.ts` (`createApi`)
- 금액: 정수(원). 날짜: ISO-8601 문자열. 월: `YYYY-MM`
- 오류 본문: `{ code, message, fields? }` — 401 `UNAUTHORIZED`, 403 `FORBIDDEN` / `ADULT_REQUIRED` / `PLAN_REQUIRED`, 404 `NOT_FOUND`, 409 `CONFLICT` / `SOLD_OUT`, 422 `VALIDATION` / `SAFETY_BLOCKED`, 429 `LIMIT_REACHED`

## 개발용 시드 계정 (비밀번호 모두 `sotdam1234!`)
| 이메일 | 역할 | 용도 |
|---|---|---|
| user@sotdam.dev | USER (PLUS 구독, 성인 인증) | 사용자 웹·앱 |
| free@sotdam.dev | USER (FREE, 미성년 가정) | 광고·제한·술 코너 숨김 확인 |
| creator@sotdam.dev | CREATOR (개인) | 크리에이터 스튜디오 |
| business@sotdam.dev | BUSINESS (양조장·판매자·광고주) | 사업자 스튜디오 |
| master@sotdam.dev | SUPER_MASTER | 슈퍼 마스터 콘솔 |

## 공개 (로그인 선택)
| Method | Path | 설명 |
|---|---|---|
| POST | /auth/signup | `{email,password,displayName,asRole?}` → AuthResponse |
| POST | /auth/login | → AuthResponse |
| GET | /home | HomeFeed (로그인 시 이어 하기 포함, FREE면 광고 슬롯 ≤ 6장당 1) |
| GET | /recipes | 쿼리 q, category, country, level, maxMinutes, have(콤마), sort, page, size → Page<RecipeCard>. 미성년/비로그인은 adultOnly 제외 |
| GET | /recipes/{idOrSlug} | RecipeDetail. PREMIUM/PAID 미보유 시 `locked=true`, steps는 앞 2개만 |
| GET | /billing/plans | Plan[] |
| GET | /classes, /classes/{id} | 클래스 |
| GET | /experiences, /experiences/{id} | 체험(양조장·쿠킹 스튜디오). adultOnly는 성인만 |
| GET | /products?recipeId= | 상품(레시피 재료 담기용 포함) |
| GET | /ads/serve?placement=&recipeId= | AdSlot 또는 null (FREE·비로그인만, 빈도 상한 적용) |
| POST | /ads/{impressionId}/click | 클릭 기록(CPC 과금) |

## 사용자 (USER 이상)
| Method | Path | 설명 |
|---|---|---|
| GET | /me | User |
| POST | /me/adult-verification | `{birthDate,name}` 만 19세 이상이면 adultVerified=true (운영 시 휴대폰 본인확인으로 교체) |
| PUT | /me/preferences | `{avoidIngredients?, unit?}` |
| POST | /recipes/{id}/events | `{type, dwellMs?, rating?, step?}` 참여 이벤트(크리에이터 배분 근거, 서버에서 상한 적용) |
| POST/DELETE | /recipes/{id}/save | 저장 |
| GET | /me/saves | 저장 목록 |
| GET/PUT | /me/pantry | 가진 재료 |
| POST | /me/pantry/suggest | AI 추천(FREE 월 3회, 초과 시 429 LIMIT_REACHED) |
| GET/POST | /me/batches | 발효 기록(FREE 진행 중 3개). 술 레시피 배치는 성인만 |
| POST | /me/batches/{id}/logs, /me/batches/{id}/finish | 기록·완료 |
| GET | /me/subscription | Subscription |
| POST | /billing/web/checkout | 웹 PG 결제(개발 모드는 즉시 승인) |
| POST | /me/subscription/cancel, /me/subscription/pause | 해지(기간 끝까지 유지) / 일시정지 1~3개월 |
| POST | /purchases | 단품 레시피·클래스·응원 `{kind,targetId,amountKrw?,channel}` |
| POST | /experiences/{id}/bookings | `{slotId,people}` |
| POST | /orders | OrderRequest |

## 결제 웹훅 (서명 검증)
| POST | /billing/webhooks/revenuecat | 앱 인앱결제(Apple·Google) 구독 이벤트 |
| POST | /billing/webhooks/pg | 웹 PG 승인·취소 |

## 스튜디오 (CREATOR 또는 BUSINESS)
`/studio/dashboard?month=`, `/studio/recipes` (GET·POST), `/studio/recipes/{id}` (GET·PUT), `/studio/recipes/{id}/submit`,
`/studio/statements`, `/studio/simulate`, `/studio/settings` (GET·PUT),
`/studio/classes` (GET·POST), `/studio/products` (GET·POST, BUSINESS), `/studio/experiences` (GET·POST, BUSINESS),
`/studio/orders`, `/studio/bookings` (BUSINESS), `/studio/campaigns` (GET·POST, BUSINESS)

## 슈퍼 마스터 (SUPER_MASTER, 일부 ADMIN)
`/master/dashboard?month=`, `/master/users` (GET), `/master/users/{id}` (PATCH),
`/master/moderation` (GET), `/master/moderation/{id}/approve|reject`,
`/master/campaigns` (GET), `/master/campaigns/{id}/approve|reject`,
`/master/policy` (GET·PUT — SUPER_MASTER만), `/master/settlements/close` (POST `{month}`),
`/master/settlements?month=` (GET), `/master/settlements/{id}/pay` (POST), `/master/ledger?month=&page=`

---

## v2 추가 (결제 · 앱 구매 확인 · 알림 · 업로드 · 강의 · 비슷한 레시피)

타입은 `packages/shared/src/types.ts`, 클라이언트 함수는 `api.ts`가 원본입니다.

### 웹 결제 (토스페이먼츠)
| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/payments/checkout` | `CheckoutRequest` → `PaymentIntent`. 값·재고·성인·좌석을 먼저 검사. INSTANT 모드면 바로 DONE |
| GET | `/payments/{orderNo}?t=` | 결제 페이지용. 로그인 토큰 또는 `t`(30분) |
| POST | `/payments/confirm` | `{orderNo, paymentKey, amount, t?}` — 금액이 의도와 다르면 422. 이행(구매·주문·예약)과 토스 승인을 한 트랜잭션으로, 승인 실패 시 이행 롤백. 이미 DONE이면 그대로 반환(멱등) |
| POST | `/payments/billing/confirm` | `{orderNo, authKey, customerKey, t?}` — 웹 구독: 빌링키 발급 → 첫 결제 → 구독 시작. 이후 매일 03:00(KST) 갱신 결제, 실패 시 GRACE 3일 뒤 EXPIRED |
| POST | `/payments/{orderNo}/fail` | `{code, message, t?}` → FAILED |
| GET | `/me/payments` | 내 결제 내역 |
| POST | `/billing/webhooks/toss` | 토스 웹훅. 본문을 믿지 않고 결제 조회 API로 상태를 다시 확인한 뒤 취소면 환불 처리 |
| GET | `/master/payments` · POST `/master/payments/{orderNo}/cancel` | 운영자 결제 조회·취소(PG 취소 + 원장 역분개 + 수익 회수 + 재고/좌석 복구) |

흐름: 앱/웹 → `checkout` → `checkoutUrl`(웹 `/checkout/{orderNo}?t=`) → 토스 결제창(provider=DEV면 '테스트 결제' 버튼) → `successUrl`(`/checkout/success?orderNo=&t=&paymentKey=&orderId=&amount=`) → 웹이 `confirm` 호출 → 결과 화면. `returnTo:"app"`이면 결과 화면이 `appReturnUrl`(`sotdam://checkout-result?orderNo=&status=`)을 연다.
앱에서는 디지털 상품(SUBSCRIPTION·RECIPE·CLASS·TIP)을 `returnTo:"app"`으로 요청하면 422(스토어 규정).
기존 `/billing/web/checkout`, `/purchases`(WEB_PG), `/orders`, `/experiences/{id}/bookings`는 INSTANT 개발 모드에서만 동작합니다.

### 앱 인앱결제 확인
- `GET /billing/store-products` → `StoreProducts` (구독 상품 ID, 가격 단계, 응원 단계)
- 상품 ID: `sotdam_{plus|family|master}_{monthly|yearly}`, `sotdam_recipe_{KRW}`, `sotdam_class_{KRW}`, `sotdam_tip_{KRW}`
- `POST /purchases` `StorePurchaseRequest` — 서버가 RevenueCat REST(`/v1/subscribers/{userId}`)로 거래를 확인하거나 이미 받은 웹훅 영수증과 맞춰 봅니다. 확인 전이면 **409 `PENDING_VERIFICATION`**(2·4·8초 간격으로 다시 시도). 상품 가격 단계 ≠ 대상 가격이면 422. 같은 거래 재전송은 같은 purchaseId.
- 스튜디오에서 단품 레시피·클래스 가격은 가격 단계 중에서만 고를 수 있습니다(아니면 422).

### 알림
- `POST /me/devices` `{token, platform, provider:"EXPO"}` · `DELETE /me/devices/{token}`
- `GET /me/notifications?page=` · `GET /me/notifications/unread` · `POST /me/notifications/read {ids:[]}`(빈 배열 = 모두)
- 서버가 보내는 때: 레시피 승인/반려, 정산서 확정, 지급 완료, 주문·예약 확정(구매자), 새 주문·예약(판매자·호스트), 결제 취소, 구독 갱신 성공/실패, 광고 승인/반려. `sotdam.push.expo-enabled=true`이면 Expo Push로도 발송.

### 업로드
- `POST /uploads` multipart(`file`, `purpose`) → `Upload`. 이미지 10MB(jpeg·png·webp·heic, 파일 머리 바이트로 확인), `LESSON_VIDEO` 500MB(mp4)
- 파일: `GET /files/{key}` — COOK_PHOTO·LESSON_VIDEO는 `?exp=&sig=` 서명 필요(1시간)
- 요리 기록: `POST /me/cooks {recipeId, rating?, note?, photoUploadId?}` · `GET /me/cooks`

### 클래스 강의
- `GET /classes/{id}/lessons` → `ClassLessons` (산 사람·마스터 패스(포함 클래스)·크리에이터는 전부, 그 외엔 미리보기만)
- `GET /classes/{id}/lessons/{lessonId}/play` → `LessonPlayback` (잠김이면 403 PLAN_REQUIRED, 영상 없으면 404)
- 스튜디오: `GET/POST /studio/classes/{id}/lessons`, `PUT/DELETE /studio/classes/{id}/lessons/{lessonId}` (`videoUploadId` 또는 `videoUrl`)

### 비슷한 레시피 · 내 주문
- `GET /recipes/{id}/similar?size=3` — 재료 겹침(자카드) 60% + 분류 20% + 나라 10% + 난이도 10%, 성인 필터 적용
- `GET /recipes/suggest?q=&size=3` — 검색 0건일 때: 낱말·초성 부분 일치와 재료 이름 일치로 점수
- **찾기 자동완성 · 인기 검색어**(로그인 선택, 화면 언어 = `Accept-Language` 별로 맞추고 센다)
  - `GET /search/autocomplete?q=&size=6` → `{ q, lang, terms[], ingredients[{slug,name,recipeCount}], recipes[{recipe: RecipeCard, match: TITLE|CHOSUNG|INGREDIENT, ingredient?}], total }`.
    제목(그 언어 번역 제목 + 한국어 원제목) 같음·앞부분·낱말 첫머리·가운데, 입력 중인 한글(자모: "김ㅊ"→김치, "달"→닭), 초성, 재료(사전의 다국어 별칭, 이름은 화면 언어로) 순.
    `total` 은 `/recipes?q=` 결과 수와 같은 기준. `terms` 는 최근 30일 서로 다른 2명 이상이 찾았고 결과가 있는 말만.
  - `GET /search/trending` → `{ lang, basis: SEARCHES|POPULAR, terms[{rank,term,change: UP|DOWN|SAME|NEW|null,diff,filled}], recipes: RecipeCard[], updatedAt }`.
    최근 7일 서로 다른 사람 수(그 전 7일과 순위 비교). 모자라면 많이 만든 레시피 이름(그 언어 제목이 없으면 주재료 이름)으로 채우고 `filled: true`. 10분 캐시.
  - `POST /search/log { q?, recipeId? }` → 204. 검색어 확정(QUERY) 또는 검색으로 레시피 고름(PICK). 같은 사람·같은 말은 30분에 한 번, 비로그인은 IP 대신 하루 단위 해시, 90일 뒤 삭제(`search_logs`, V17).
  - 최근 검색어는 서버에 두지 않고 기기에만 저장(웹 localStorage · 앱 AsyncStorage, 15개, 끄기 가능).
- `GET /me/orders` · `GET /me/bookings`

### v2 오류 코드 추가
- `PAYMENT_FAILED`(422): 금액 위변조, 결제사 거절, 승인 결과 불일치
- `PENDING_VERIFICATION`(409): 앱스토어 거래 확인 전 — 잠시 뒤 다시 시도
- `PAYMENT_REQUIRED`(402): 파트너 프로 켜기 등 결제가 먼저 필요한 설정 → `/payments/checkout`
- `EXPIRED` / `NOT_READY`(409): 결제 의도 시간 초과 / 이미 끝난 의도
- 결제 웹훅(`/billing/webhooks/**`)의 `Authorization: Bearer`는 JWT로 해석하지 않습니다(공유 비밀·조회 재확인 방식).

## v3 엔드포인트 요약
호출 함수와 정확한 타입은 `packages/shared/src/v3api.ts`(`v3Endpoints`)를 보세요. 한도·가격은 `docs/FEATURES.md` 2·3장, 계약 변경은 같은 문서 5장에 있습니다.

### 공개 (로그인 선택)
| Method | Path | 설명 |
|---|---|---|
| GET | /recipes | v3 쿼리 추가: `exclude`, `diets`, `allergenFree`, `maxCostKrw`, `course`, `servings`(카드에 `costTotalKrw`) |
| GET | /recipes/ranking | `period=WEEK\|MONTH`, `category` → 순위·순위 변화 |
| GET | /recipes/{id}/cooks | 공개 조리 인증(후기) |
| GET | /ingredients, /ingredients/{slug} | 재료 사전(다국어 별칭 검색, 손질·보관·대체·영양·제철). `size` 최대 100 |
| GET | /ingredients/{slug}/products | 마켓 판매자 100g당 가격 비교 |
| POST | /ingredients/analyze | 재료 줄 → 1인분 영양(추정) |
| GET | /seasonal | 24절기 제철 피드(`month`) |
| GET | /guides, /guides/{slug} | 기법·손질·발효 기초·안전 가이드. `FOLK_DRINK`는 성인만(403 `ADULT_REQUIRED`) |
| GET | /shorts | 숏폼(`cursor`, 10개씩, FREE는 8개당 광고 1) |
| GET | /community/threads, /community/threads/{id} | Q&A 게시판 |
| GET | /creators/{handle} | 크리에이터 페이지 |
| GET | /jobs, /jobs/{id} | 채용 공고 |
| GET | /certificates/{code} | 수료 확인서 진위 확인 |

### 로그인 사용자
| 묶음 | Path |
|---|---|
| 조리 인증 | `POST /me/cooks`(사진·영상·공개·한 줄), `POST·DELETE /cooks/{id}/like`, `POST /cooks/{id}/reply`(레시피 크리에이터) |
| 숏폼 좋아요 | `POST·DELETE /shorts/{id}/like` |
| 장보기 | `GET /me/shopping`, `POST /me/shopping/items`, `POST /me/shopping/from-recipe`, `PATCH·DELETE /me/shopping/items/{id}`, `POST /me/shopping/clear-checked`, `POST /me/shopping/checked-to-pantry`, `GET /me/shopping/cart-items` |
| 레시피 박스 | `GET·POST /me/collections`, `GET·PUT·DELETE /me/collections/{id}`, `POST /me/collections/{id}/recipes`, `DELETE /me/collections/{id}/recipes/{recipeId}`, `GET /me/collections/containing/{recipeId}` (FREE 4번째 → 402 `PLAN_REQUIRED`) |
| 메모 | `GET·PUT /me/notes/{recipeId}` |
| 식단 | `GET /me/meal-plan?week=`, `POST /me/meal-plan/entries`, `DELETE /me/meal-plan/entries/{id}`, `POST /me/meal-plan/suggest`, `POST /me/meal-plan/to-shopping` |
| 내 레시피(비공개) | `GET·POST /me/recipes`, `PUT·DELETE /me/recipes/{id}`, `POST /me/recipes/import`(링크·글·사진 → 초안) |
| AI | `GET /ai/usage`, `POST /ai/pantry-recipe`, `POST /ai/ferment-help`, `POST /ai/substitute` (키 없으면 규칙 엔진, `engine` 필드) |
| 커뮤니티 | `POST /community/threads`(`expertRequested`는 구독 회원만), `POST /community/threads/{id}/answers`, `POST /community/answers/{id}/accept`, `POST /community/answers/{id}/helpful`, `POST /reports` |
| 팔로우 | `POST·DELETE /creators/{id}/follow`, `GET /me/feed`, `GET /me/following` |
| 발효·굽기 배치 | `POST /me/batches`(kind·OG·목표 FG·급여 주기·일정), `GET /me/batches/{id}`, `POST /me/batches/{id}/logs`(온도·비중·pH·사진), `/feed`, `/timeline/{i}/done`, `/finish` |
| 학습 | `POST /classes/{id}/lessons/{lessonId}/progress`, `POST /classes/{id}/lessons/{lessonId}/submissions`, `GET /classes/{id}/submissions/mine`, `POST /classes/{id}/certificate`(409 `NOT_ELIGIBLE`), `GET /me/certificates` |
| 채용·팀 | `POST /jobs/{id}/apply`, `GET /me/applications`, `GET /me/team`, `POST /me/team/accept` |

### 스튜디오 (크리에이터·사업자)
| 묶음 | Path |
|---|---|
| 강의 과제·채점 | `PUT /studio/classes/{classId}/lessons/{lessonId}/assignment`, `GET /studio/submissions?status=`, `POST /studio/submissions/{id}/grade` |
| 상담·후기 | `GET /studio/expert-questions`, `GET /studio/cooks` |
| 채용 | `GET /studio/hiring`, `GET·POST /studio/jobs`, `GET·PUT /studio/jobs/{id}`, `POST /studio/jobs/{id}/publish`(이용권 없으면 402 `PAYMENT_REQUIRED` → 결제 `JOB_POST`), `/close`, `GET /studio/jobs/{id}/applications`, `POST /studio/applications/{id}/status` |
| 팀 이용권 | `GET /studio/team`, `POST /studio/team/members`, `DELETE /studio/team/members/{id}` (결제 `TEAM_SEATS`) |
| 데이터 API | `GET·POST /studio/api-keys`, `DELETE /studio/api-keys/{id}`, `GET /studio/api-usage?month=` |
| 광고·상품 | `GET /studio/campaigns/{id}/report`(노출→클릭→저장→요리→구매, ROAS), `PUT /studio/products/{id}/info`(영양·알레르기·원재료·내용량) |

### 슈퍼 마스터
`GET /master/guides`, `PUT·DELETE /master/guides/{slug}`, `GET /master/reports?status=OPEN|ALL`, `POST /master/reports/{id}/resolve`(`DISMISS|HIDE_TARGET`), `GET /master/ingredients`, `PUT /master/ingredients/{slug}`, `GET /master/jobs`, `GET /master/b2b?month=`

### 파트너 데이터 API (`/partner/v1`, API 키)
`X-Api-Key` 헤더. FREE 월 1,000회(재료·영양만), PRO 월 10만 회(초과 429 `RATE_LIMITED`, 키 없음 401 `API_KEY_REQUIRED`). 모든 응답에 `X-Attribution`·`X-Api-Plan`·`X-RateLimit-Limit`·`X-RateLimit-Remaining`. 응답 모양은 `docs/FEATURES.md` 5장 B3 항목.

### v3 오류 코드 추가
- `PLAN_REQUIRED`(402): 레시피 박스 FREE 한도, FREE의 전문가 상담 요청
- `LIMIT_REACHED`(429): AI 일·월 한도, 유료 플랜 월 상담 한도
- `AI_UNAVAILABLE`(503): AI 키 없이 사진 가져오기
- `URL_BLOCKED`(422): 가져오기 링크가 내부망·사설 IP·비표준 포트
- `NOT_ELIGIBLE`(409): 수료 조건 미달(`fields.remaining…`)
- `BAD_REQUEST`(400): 깨진 JSON·UTF-8이 아닌 본문·빠지거나 형식이 틀린 쿼리 값. `METHOD_NOT_ALLOWED`(405), `UNSUPPORTED_MEDIA_TYPE`(415)

## v4 엔드포인트 (S2) — 발효·양조
호출 함수와 정확한 타입은 `packages/shared/src/v4api.ts`(`v4Endpoints`의 `recipes.pairings`·`drinks`·`inventory`·`styles`·`brewRecipes`·`batches`·`tastings`)를 보세요. 규칙은 `docs/FEATURES.md` 7·9장, 계약 변경은 10장에 있습니다. 술 관련(술 음료·술 레시피·술 시음 기록·민속주 가이드)은 성인 인증 사용자만 — 비로그인·미인증은 무알코올만 보이고, 술 상세·작성은 403 `ADULT_REQUIRED`.

### 공개 (로그인 선택)
| Method | Path | 설명 |
|---|---|---|
| GET | /recipes/{id}/pairings | 레시피 맛 태그 + 어울리는 음료(점수 = 겹치는 맛 수 ÷ 레시피 맛 수 × 100, 최대 6개, 한국어 이유) + 상품(성인: 전통주·음료 상품, 그 밖: 무알코올 음료 상품만) |
| GET | /drinks | 음료 목록(전통주·맥주·사이더·와인·무알코올). 미성년·비로그인은 무알코올만 |
| GET | /drinks/{slug}/pairings | 그 음료와 맛이 겹치는 공개 레시피(최대 12). 술 음료는 성인만 |
| GET | /ferment-styles | 솥담 자체 스타일 가이드(`kind=`). 공용 `FERMENT_STYLES`와 같은 값(원본 `seed/ferment-styles.json`) |
| GET | /brew-recipes, /brew-recipes/{id} | 양조 레시피 라이브러리(`kind`·`q`·`sort=POPULAR\|NEW`·`page`, 20개씩). 술 레시피는 성인만 |
| POST | /device/readings | 측정 기기 → `{ token, gravity?, tempC?, ph? }`. 토큰 인증(틀리면 401), 비중 0.98~1.2·온도 −5~60·pH 2~9(422), 토큰마다 1분 1번(429 `LIMIT_REACHED`) |

레시피 카드·상세에 `flavors`(SPICY·SALTY·OILY·SWEET·SOUR·UMAMI·SMOKY·LIGHT·RICH, 재료로 자동 판정). `GET /seasonal` 응답에 `drinks`(이 달의 절기·명절 음료, 술은 성인만).

### 로그인 사용자
| 묶음 | Path |
|---|---|
| 재고 | `GET /me/inventory?category=`, `POST /me/inventory`, `PUT·DELETE /me/inventory/{id}`, `POST /me/inventory/{id}/adjust`(`delta`, 음수가 되면 422), `POST /me/inventory/use-recipe`(`recipeId`·`servings`·`dryRun` — 재료 사전 slug → 이름 순으로 맞추고 g·kg·ml·L·개 변환) |
| 재고 알림 | `INVENTORY_LOW`: `lowAt` 아래로 내려가는 순간 한 번(다시 채우면 풀림). `INVENTORY_EXPIRING`: 매일 09:00(KST) 7일 안 유통기한 재료, 사용자마다 하루 한 번 |
| 배치 스타일 | `PUT /me/batches/{id}/style`(`{style}` 또는 null, 배치 종류와 맞아야 함) → 배치에 `style`·`styleCheck`(OG는 늘, FG·도수는 끝났을 때)·`deviceConnected` |
| 측정 기기 | `POST /me/batches/{id}/device-token`(발급·교체, 원문은 이 응답에서만), `GET`(가린 토큰 `••••abcd`, 없으면 `null`), `DELETE` |
| 라이브러리 | `POST /me/batches/{id}/share`(술 종류는 성인만), `POST·DELETE /brew-recipes/{id}/like`, `POST /brew-recipes/{id}/clone`(새 배치·일정 복사, 작성자에게 `BREW_RECIPE_CLONED` — 자기 복사 제외, 동시 배치 한도 적용), `GET /me/brew-recipes`, `DELETE /me/brew-recipes/{id}` |
| 시음 기록(비공개) | `GET /me/tastings?kind=&page=`, `GET·PUT·DELETE /me/tastings/{id}`, `POST /me/tastings`(사진은 업로드 용도 `TASTING`, 서명 URL), `GET /me/tastings/stats` |

## v4 엔드포인트 (S1) — 커머스·마케팅
호출 함수와 정확한 타입은 `packages/shared/src/v4api.ts`(`v4Endpoints`의 `lives`·`promotions`·`coupons`·`sponsorships`·`testers`·`reviews`·`products`·`magazine`·`recipes.tools`·`recipes.regions`·`brandInsights`)를 보세요. 계약 변경은 `docs/FEATURES.md` 10장, 돈의 흐름은 `docs/REVENUE_MODEL.md` 10장에 있습니다. 전통주 상품의 쿠폰·체험단은 성인 인증 사용자만(403 `ADULT_REQUIRED`).

### 공개 (로그인 선택)
| Method | Path | 설명 |
|---|---|---|
| GET | /lives | 라이브 목록(`status=UPCOMING\|LIVE\|ENDED`, `page`). 상태는 시작 시각·길이로 계산. 방송 주소는 목록·상세에 없음 |
| GET | /lives/{id} | 상세 + 내 `access`(CREATOR·FREE·PURCHASED·MASTER·CLASS_OWNER·LOCKED), `rsvpByMe` |
| GET | /promotions | 판촉 쿠폰(`productId` 또는 `recipeId`, 없으면 진행 중 전체). 조회가 노출로 집계 |
| GET | /tester-campaigns, /tester-campaigns/{id} | 체험단(배송지는 어디에도 없음) |
| GET | /products/{id} | 상품 1개(입점 심사 통과·판매 중만, 아니면 404) |
| GET | /products/{id}/reviews | 상품 리뷰(체험단 리뷰는 `tester: true`) |
| GET | /products/barcode/{code} | 8~14자리 숫자(아니면 422) → `{ product?, ingredientSlug? }` |
| GET | /magazine, /magazine/{slug} | 월간 매거진. FREE·비로그인은 첫 섹션만 + `locked: true` |
| GET | /recipes/{id}/tools | 레시피 도구 + 이름이 맞는 마켓 주방용품(KITCHENWARE·APPLIANCE) |
| GET | /recipes/regions | 지역 목록(`country`) — `GET /recipes?region=`로 거름. `sponsored=true\|false`도 추가 |

레시피 카드·상세에 `region`, 협찬 레시피는 `sponsor: { brand, label: "광고", briefId }`. 상품에 `barcode`·`reviewStatus`·`rating`·`reviewCount`·`tools`.

### 로그인 사용자
| 묶음 | Path |
|---|---|
| 라이브 | `POST·DELETE /lives/{id}/rsvp`(잠김 403 `PLAN_REQUIRED`, 정원 409 `SOLD_OUT`, 결제한 RSVP는 취소 409), `GET /lives/{id}/join`(잠김 403, 시작 10분 전부터 링크 — 그 전엔 409 `NOT_READY`, 끝남·취소 409), `GET /me/lives`. 유료는 결제 `kind: "LIVE"`·`liveId` |
| 쿠폰 | `POST /promotions/{id}/claim`(1인 1장 409 `CONFLICT`, 소진 409 `SOLD_OUT`), `GET /me/coupons`. 주문 결제에 `couponIds` |
| 체험단 | `POST /tester-campaigns/{id}/apply`(질문마다 답), `GET /me/tester-applications`, `PUT /me/tester-applications/{id}/shipping`(선정된 뒤만), `POST /me/tester-applications/{id}/review`(`tester: true`) |
| 구매 리뷰 | `POST /products/{id}/reviews`(결제 완료 주문에 그 상품이 있어야, 1인 1개). 사진은 업로드 용도 `PRODUCT_REVIEW` |
| 바코드 | `POST /me/pantry/barcode`(`{code}` → 그 상품의 재료를 냉장고에, 재료 정보 없으면 422) |

### 스튜디오 (크리에이터·사업자)
| 묶음 | Path |
|---|---|
| 라이브 | `GET·POST /studio/lives`, `PUT /studio/lives/{id}`, `POST /studio/lives/{id}/cancel`(결제분 자동 환불, `LIVE_CANCELED`), `POST /studio/lives/{id}/replay`(`lessonId` 또는 `replayUrl`), `GET /studio/lives/{id}/attendees`. 가격 0·5,900·9,900·19,900·29,900원, 방송 주소는 외부 https만(422) |
| 판촉(사업자) | `GET·POST /studio/promotions`(승인 대기로 시작), `/{id}/pause`, `/{id}/resume`, `GET /studio/promotions/{id}/report`(받기·사용·매출·할인·수수료·ROAS) |
| 협찬(사업자) | `GET·POST /studio/briefs`, `/{id}/close`, `GET /studio/briefs/{id}/applications`, `POST /studio/sponsor-applications/{id}/accept`(402 `PAYMENT_REQUIRED` → 결제 `kind: "SPONSORSHIP"`·`applicationId`, 웹만), `/reject` |
| 협찬(크리에이터) | `GET /studio/brief-market`, `POST /studio/briefs/{id}/apply`, `GET /studio/my-sponsorships`, `POST /studio/my-sponsorships/{id}/deliver`(`recipeId` — 검수 통과 때 COMPLETED) |
| 체험단(사업자) | `GET·POST /studio/tester-campaigns`, `GET /studio/tester-campaigns/{id}/applicants`(배송지는 이 브랜드만), `POST /studio/tester-campaigns/{id}/select` |
| 상품·레시피 | `PUT /studio/products/{id}/extras`(`barcode` 중복 409, `tools`), `PUT /studio/recipes/{id}/region`, 레시피 저장에 `tools`. 새 상품은 `PENDING_REVIEW`(마켓에 안 보임) |
| 광고·분석 | 캠페인 `targeting: { ingredientSlugs, countries, regions }`(맞는 레시피에서 먼저 노출, 안 맞으면 안 나감), `GET /studio/brand-insights?year=`(채널별 집행액·퍼널·등급 STANDARD/GOLD 300만/ROYAL 1,000만) |

### 슈퍼 마스터
`GET /master/lives`, `GET /master/promotions`, `POST /master/promotions/{id}/approve|reject`, `GET /master/sponsorships`, `GET /master/tester-campaigns`, `GET /master/magazine`, `GET·PUT·DELETE /master/magazine/{slug}`(첫 공개 때 구독자에게 `MAGAZINE_ISSUE`), `GET /master/products/pending`, `POST /master/products/{id}/review`(`approve`, 반려는 `note` 필수), `GET /master/brands?year=`

### 스케줄러
라이브 시작 30분 전 `LIVE_STARTING`(5분마다), 쿠폰 만료 24시간 전 `COUPON_EXPIRING`(매시), 제출 기한 지난 협찬 환불(매일 04:10), 체험단 배송지 삭제(리뷰 기한 30일 뒤, 매일).

### v4 오류 코드 추가
- `SOLD_OUT`(409): 쿠폰 소진, 라이브 정원 마감
- `NOT_READY`(409): 라이브 입장 링크는 시작 10분 전부터
- `PAYMENT_REQUIRED`(402): 협찬 수락 뒤 결제 필요(지원 상태는 `ACCEPTED_UNPAID`로 저장됨)

## v5 엔드포인트 — 지금 만들 수 있는 요리
| 묶음 | 엔드포인트 |
|---|---|
| 정밀 분석(로그인 선택) | `POST /pantry/cookable` (`CookableQuery` → `CookableResult`). 로그인하면 `items` + 저장된 냉장고(`useSaved`) + 재고(`includeInventory`, 수량 > 0)를 합친다. 사용자(비로그인은 IP)마다 1분에 30번, 넘으면 429 `LIMIT_REACHED`(설정 `sotdam.cookable.per-minute`) |
| 재료 알아보기(로그인 선택) | `POST /pantry/recognize` (`{inputs: string[]}`, 최대 100개 → `PantryRecognize[]`) — 양·단위·조사 떼기, 이름·다른 이름(모든 언어), 초성(2자 이상), 작은 오타(3자↑ 1자, 6자↑ 2자), 애매하면 후보 최대 5개 |
| 내 냉장고(두는 곳·양·기한) | `GET /me/pantry/entries`, `PUT /me/pantry/entries` (`{items: PantryEntry[]}`, 최대 100개, 통째로 바꿈). `GET/PUT /me/pantry`(이름 목록)와 같은 데이터 — 이름 목록이 기준이고, 처음 보는 이름은 재료 사전으로 두는 곳을 추정. 잘못된 zone·unit·날짜는 422 `VALIDATION` |

- 맞추기 순서: 같은 재료(EXACT) → 다른 이름(ALIAS) → 같은 종류(GROUP: 대파·쪽파, 돼지고기·삼겹살, 닭고기·닭가슴살, 설탕·흑설탕, 소금·천일염, 치즈·모차렐라 등 — 알레르기가 다르면 묶지 않음) → 대체 재료(SUBSTITUTE: 재료 사전 + 규칙 엔진) → 기본 양념(STAPLE) → 없음(MISSING).
- 재료 무게는 레시피 저장 때 미리 계산(`recipes.ingredient_roles`, V8). 시작할 때 비어 있는 레시피는 채운다.

## v6 엔드포인트 — 공개 레시피(식약처 조리식품의 레시피 DB · 퍼블릭 도메인 세계 레시피)
| 묶음 | 엔드포인트 |
|---|---|
| 레시피 찾기(추가 파라미터) | `GET /recipes?cookingMethod=BOIL|STIR_FRY|STEAM|GRILL|FRY|OTHER&maxKcal=400&source=PUBLIC|CREATOR&sort=KCAL_ASC` — 열량은 1인분(공식 열량, 없으면 추정), 모르는 레시피는 `maxKcal`에서 빠지고 `KCAL_ASC`에서 뒤로 |
| 카드·상세(추가 필드) | `source`(출처 띠), `officialKcal`(공식 배지), `cookingMethod`; 상세에만 `original`(번역 레시피 원문), `tips`, `minutesEstimated` |
| 레시피 출처(공개) | `GET /credits/recipes` → `[{kind, name, license, url, attribution, count}]` (공개 중인 레시피 수, 10분 캐시) |
| 지금 만들 수 있는 요리 | `POST /pantry/cookable`에 `course`, `cookingMethod`, `source` 거르기 추가 |
| 마스터(ADMIN·SUPER_MASTER) | `GET /master/public-import` → 출처별 원본·남김·중복 제외·건너뜀(이유별)·DB 수(공개/숨김), 중복으로 뺀 것(남긴 쪽 id), 건너뛴 것, 마지막 실행(새로·고침·그대로·숨김·실패와 이유), 새 재료 후보 상위 100(`nowMatched` = 지금은 사전에 있음) |
| 레시피 숨기기 | `POST /master/recipes/{id}/hide`, `POST /master/recipes/{id}/unhide`(숨긴 것만, 아니면 422) → `{id, status}` |

- 작성자: 시스템 계정 "솥담 공개 레시피"(`@sotdam-public`, `creator.kind = "SYSTEM"`). 모두 무료(`access = FREE`), 전문가 검수 표시 없음.
- 가져오기: 시작할 때(`sotdam.import.public-recipes=true`) `classpath:import/public-recipes.json`을 읽는다. 파일은 `python -I tools/import/prepare_public_recipes.py <recipes_world_dataset> <번역 폴더>`로 만든다.

## 오늘의 한 솥 · 여권 · 재료 바꾸기 (2027-01-02)

| 메서드 | 주소 | 누가 | 설명 |
|---|---|---|---|
| GET | `/puzzles/today?guest=` | 누구나 | 오늘 문제와 내 진행(문제가 없으면 204). 정답은 끝난 뒤에만 |
| POST | `/puzzles/today/hint` | 누구나 | `{guest,date,shown}` 재료 하나 더. 같은 `shown` 은 한 번만 |
| POST | `/puzzles/today/guess` | 누구나 | `{guest,date,choice}` 답 고르기. 날짜가 바뀌었으면 409 |
| POST | `/puzzles/today/open` | 누구나 | `{guest,date}` '이 요리 만들기'를 눌렀다 |
| GET | `/me/passport` | 로그인 | 나라 도장(사진을 남긴 요리만) |
| GET | `/recipes/{id}/swaps` | 누구나 | 구하기 어려운 재료 → 동네 재료, 비율, 달라지는 맛 |
| GET | `/puzzles/past?guest=` | 누구나 | 지난 60일 문제. 무료는 하루 1개, 구독은 모두. 푸는 것은 위 주소에 `past`(GET 은 날짜, POST 는 `true`) |
| GET | `/puzzles/extras` | 누구나 | 콘솔에서 켠 것: 지난 문제 · 이번 주 요리 · 뒤죽박죽 |
| GET·POST | `/puzzles/talk` | 끝까지 푼 사람(쓰기는 로그인) | 한 줄 이야기. 하루에 커뮤니티 글 하나로 쌓인다 |
| GET·POST | `/puzzles/scramble` · `/puzzles/scramble/{id}` | 누구나 | 섞인 단계 · 판정 `{order}` |
| GET | `/community/photos?size=` | 누구나 | 공개한 완성 사진, 새것부터 |
| GET·PUT·POST | `/master/puzzles/switches` · `/scrambles` | 관리자 | 다음 단계 기능 켜기 · 뒤죽박죽 검수 |
| GET·PUT·POST | `/master/puzzles…` | 관리자 | 목록 · 고치기 · 확인(approve) · 숨기기(hide) · 후보(candidates) · 수치(stats) |
| GET | `/world-map?type=&q=&old=&photo=` | 누구나 | 나라별 레시피 수 · 음식 종류 · 대표 요리 · 향토 지역(성인용은 세지 않음) |
| GET | `/world-map/{code}` | 누구나 | 나라 하나: 순위 · 사진 수 · 시간과 열량 가운데 값 · 종류 · 난이도 · 조리법 · 재료 · 지역 · 옛 책 · 대표 요리. 레시피가 없으면 404 |
| GET | `/world-map/{code}/recipes?region=&page=&size=` | 누구나 | 그 나라(지역) 레시피. 위 거르기를 그대로 받는다 |
| GET | `/old-books` · `/old-books/{code}` | 누구나 | 옛 요리책 책장(연도순) · 오늘의 옛 레시피 · 책 한 권 |
| GET | `/recipes/{id}/old-measures` | 누구나 | 원문의 옛 계량 → 오늘의 양. 옛 요리책 레시피가 아니면 204 |

`guest` 는 기기가 만든 임의 열쇠(개인정보 없음). 로그인하면 그 기록을 계정으로 옮기고, 비회원 기록은 90일 뒤 지운다.
공개 데이터 레시피(`source_kind` 있음)는 `access_type` 과 관계없이 잠그지 않는다.

문제의 `words` 는 화면 언어(Accept-Language)로 옮긴 이름이다. 이미 보이는 재료와 보기만 넣는다. 번역 파일은 `resources/play/words.json`.

## 놀이방 (2027-01-02)

| 메서드 | 주소 | 누가 | 설명 |
|---|---|---|---|
| GET | `/play/today?guest=` | 누구나 | 오늘 날짜 · 콘솔이 정한 놀이(없으면 null, 화면이 요일 순서로 고른다) · 숨긴 놀이 · 이번 주 상차림 · 한 솥을 풀었나 |
| GET | `/play/dishes?guest=&recipe=` | 누구나 | 놀이에 쓰는 요리 사실(확인한 것 · 사진 있는 것 · 못 먹는 재료 없는 것). `recipe` 는 그 레시피만. 설계안의 `/play/{game}/round` 를 이것 하나로 대신한다 |
| POST | `/play/{game}/results` | 누구나 | `{guest,id,ms,mistakes,helps,score,slow,dish,finishedAt}` → `{first,tray}`. 같은 `id` 는 한 번만 |
| POST | `/play/events` | 누구나 | `{game,event,id?}` open · start · help · again · to_recipe · share. 사람을 남기지 않고 수만 센다 |
| POST | `/play/contents/{code}/reports` | 누구나 | `{guest,ingredient}` "우리 집은 이것도 넣어요" |
| POST | `/play/merge-guest` | 로그인 | `{guest}` 기기 기록을 계정으로(`/play/today` 도 저절로 한다) |
| GET | `/play/record?guest=` | 누구나 | 지난 상차림 · 요리 도감 |
| GET · PUT · POST | `/master/play/contents…` | 관리자 | 목록 · 고치기 · `/{id}/status` `{status: APPROVE·DRAFT}` · `/candidates?size=` |
| PUT | `/master/play/schedule` · `/master/play/games/{game}` | 관리자 | `{date,game}` 오늘의 놀이 정하기(빈 값 = 되돌리기) · `{hidden}` |
| GET | `/master/play/stats?days=` | 관리자 | 사람 수 · 다시 온 비율 · 하루 안에 만든 사람 · 놀이별 수치 · 한 솥 두 버전 |

- `/puzzles/today` 응답에 `easy`(쉬운 버전) · `start`(처음 보이는 재료 수)가 더해졌다.
