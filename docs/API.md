# SOTDAM API 계약 (v1 · v2 · v3)

> v3(재료 사전·장보기·식단·가져오기·AI·커뮤니티·발효 도구·학습·채용·팀 이용권·데이터 API) 엔드포인트와 응답 형태는 `packages/shared/src/v3api.ts`·`v3.ts`가 기준이고, 기능 설명·한도·가격은 `docs/FEATURES.md`에 있습니다.

- Base URL: `http://localhost:8080/api/v1` (환경변수 `NEXT_PUBLIC_API_URL` / `EXPO_PUBLIC_API_URL`)
- 인증: `Authorization: Bearer <JWT>` — `/auth/login`, `/auth/signup` 응답의 `accessToken`
- 공용 패키지 참조: 각 앱 package.json에 `"@sotdam/shared": "file:../../packages/shared"`
- 타입 원본: `packages/shared/src/types.ts`, 호출 함수: `packages/shared/src/api.ts` (`createApi`)
- 금액: 정수(원). 날짜: ISO-8601 문자열. 월: `YYYY-MM`
- 오류 본문: `{ code, message, fields? }` — 401 `UNAUTHORIZED`, 403 `FORBIDDEN` / `ADULT_REQUIRED` / `PLAN_REQUIRED`, 404 `NOT_FOUND`, 409 `CONFLICT`, 422 `VALIDATION` / `SAFETY_BLOCKED`, 429 `LIMIT_REACHED`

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
