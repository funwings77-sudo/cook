# 기능 지도 v3 — 분석서 앱들의 장점 기능 전부

분석서(세계 레시피 앱 비교)의 앱별 **강점**을 빠짐없이 솥담 기능으로 옮긴 표입니다. 약점·리스크는 버리고, 다른 회사의 상표·문구·고유 화면·특허 기능은 쓰지 않습니다
(아이디어는 일반 개념으로 새로 설계). 계약(타입·엔드포인트)은 `packages/shared/src/v3.ts`, `v3api.ts`에 있습니다 — **이 계약이 기준**이며 바꾸면 안 됩니다
(꼭 필요하면 필드 **추가**만, 이 문서의 "계약 변경 기록"에 한 줄 남기기).

## 1. 강점 → 기능 대응표

| 참고 앱(분석서) | 가져온 강점 | 솥담 기능 | 담당 |
|---|---|---|---|
| 만개의레시피 | 보유 재료 검색 | 냉장고 재료 검색(기존) | — |
| 만개의레시피 | **제외 재료** | 검색 `exclude` | B1·W·M |
| 만개의레시피 | **장보기 메모** | 장보기 목록(레시피→자동 추가, 같은 재료 합치기, 냉장고 재료 빼기, 산 것 → 냉장고) | B2·W·M |
| 만개의레시피 | **식재료 손질법** | 재료 사전 `/ingredients/{slug}`(손질·보관·대체·영양·제철·가격) | B1·W·M |
| 만개의레시피 | 단계별 사진·후기 | 단계 사진(기존) + **공개 조리 인증·후기**(사진·영상·별점·한 줄, 크리에이터 답글, 좋아요) | B2·W·M·C |
| 우리의식탁 | **보유 재료로 AI 레시피 요청** | `/ai/pantry-recipe`(맞는 레시피 + 없으면 AI 아이디어) | B2·W·M |
| 우리의식탁 | 시즌별 손질·보관·스타일링 | 제철 피드 `/seasonal` + 재료 사전 보관법 | B1·W·M |
| 우리의식탁 | 스토어 연계 | 재료 → 마켓 상품 연결(기존 + 장보기 연결) | B2 |
| DELISH KITCHEN·kurashiru | 전문가 검수·영상 | 검수 배지·단계 영상(기존) | — |
| kurashiru | **10분·300엔 레시피** | `maxMinutes`(기존) + **1인분 재료비** `maxCostKrw` | B1·W·M |
| kurashiru | **주식·부식·국 조합 식단** | 식단 제안 `style: KOREAN_SET`(밥+국+반찬) | B2·W·M |
| kurashiru | 슈퍼 가격 비교 | **마켓 판매자 간 100g당 가격 비교**(실제 슈퍼 가격 데이터는 라이선스 없음 → 마켓 상품으로) | B1·W·M·C |
| kurashiru·下厨房 | 숏폼 | **숏폼 피드** `/shorts`(단계 반복 영상 + 공개 조리 인증 영상, FREE는 8개당 광고 1) | B1·W·M |
| Cookpad | 조리 인증 | 공개 조리 인증(위) | B2 |
| Cookpad | **인스타·틱톡 레시피 가져오기 / 손글씨·책 사진 → 레시피** | 내 레시피 가져오기: 링크(구조화 데이터만), 글 붙여넣기(규칙 파서), 사진(AI) — **개인용 PRIVATE, 공개 불가** | B2·W·M |
| Cookpad | 70개국·국가 전환, 광고 없음 | 나라 필터(기존), 구독 시 광고 없음(기존) | — |
| Samsung Food | **26개 언어 재료 인식** | 재료 사전 다국어 별칭 → 검색어 "tofu", "豆腐"도 두부로 | B1 |
| Samsung Food | **재료 대체, 영양 조절, AI 맞춤 식단** | 대체 재료(사전 + `/ai/substitute`), 1인분 영양 자동 계산, 식단 제안(식단·알레르기·예산·시간) | B1·B2 |
| 下厨房 | **절기별 메뉴, 인기 랭킹** | 24절기 제철 피드, 주간·월간 랭킹(순위 변화 표시) | B1·W·M |
| 下厨房 | 커머스·유료 강좌 | 마켓·클래스(기존) | — |
| NYT Cooking | **기법 가이드·영상** | 가이드 `/guides`(기법·손질·발효 기초·안전) + 마스터 편집 | B1·W·M·C |
| NYT Cooking | **레시피 박스·장보기·노트** | 레시피 박스(폴더), 장보기, 레시피별 개인 메모 | B2·W·M |
| Allrecipes·Sanjeev Kapoor | **식이 필터(채식·비건·키토)** | `diets`(재료 사전으로 자동 판정) | B1·W·M |
| GialloZafferano | **알레르기 필터, 핸즈프리 오디오** | `allergenFree`(식약처 표시 대상 19종), 요리 모드 단계 읽어 주기(웹 기존·앱 보강) | B1·W·M |
| Good Food | 미터법, 쿡 모드 | 그램 표시·가정 계량 변환(`toGrams`), 쿡 모드(기존) | W·M |
| Marmiton | **시간·예산·가족 수 필터, 주간 메뉴 제안** | `servings`(인원) 재료비 재계산, 주간 식단 제안 | B1·B2 |
| Chefkoch | 평점·**포럼** | 커뮤니티 Q&A(요리·제빵·발효·자유 게시판, 채택, 도움돼요) | B2·W·M |
| TudoGostoso | 지역별, **오프라인 저장**, 장보기 | 나라 필터(기존), 앱 오프라인 저장(저장 레시피·장보기) | M |
| King Arthur | **Baker's Hotline 상담** | **전문가 상담**: 구독 회원 질문에 검수 크리에이터가 48시간 안 답변(채택 시 크리에이터 배분 점수) | B2·C·W·M |
| Gronda | 셰프 레시피·마스터클래스 | 클래스(기존) | — |
| Gronda | **채용 구독(B2B)** | 채용: 공고 1건 ₩29,000(30일) 또는 채용 이용권 월 ₩99,000(무제한+상단 노출), 지원·지원자 관리 | B3·C·W·M |
| Rouxbe | **셰프 강사 채점·피드백, 과정, B2B 교육** | 강의 진도, 과제 사진 제출 → 크리에이터 채점, 수료 확인서(공인 자격 아님 명시), **팀 이용권**(직원 교육) | B3·C·W·M |
| Rise | **베이커스 %·수화율, 온도·스타터 기반 발효 시간, DDT, 스타터 급여 알림** | 계산기 `calc.ts` + 스타터 배치(먹이 주기 알림) | 공용·B3·W·M |
| Bread Boss | **레시피 → 베이커스 포뮬러 변환·스케일** | `bakersFormula`, `scaleFormula`, `changeHydration` | 공용·W·M |
| Homebaker·BakeMemo | 굽기 로그·스타터 기록 | 배치 종류 BREAD·SOURDOUGH_STARTER + 사진·별점 | B3·W·M |
| Brewfather | 배치 추적·재고·라이브러리 | 배치(기존) + 종류·OG·통계·그래프 | B3·W·M |
| BeerSmith | 계산기 | ABV·비중계 온도 보정·잠재 알코올·목표 도수 당량 | 공용 |
| Brewsy | **다음 단계 알림** | 배치 단계 푸시(15분마다 확인) | B3 |
| FermentaCraft | **OG/FG/ABV, 비중·온도 기록, 비중계 보정** | 배치 통계 + 계산기 | B3·공용 |
| Mead Maker | **나눠 넣는 영양제 일정, 1/3 당 분해 감지, 숙성 알림** | `nutrientSchedule`, `sugarBreak`, 배치 통계 `sugarBreakReached` | 공용·B3 |
| Fermolog·Fermento | **발효 그래프, pH 기록, AI 문제 해결** | 로그 pH·사진, 그래프, `/ai/ferment-help`(규칙 기반 + AI, 곰팡이 의심은 '버리기') | B3·B2·W·M |
| 한국 전통주(공백 시장) | 쌀·누룩·물 비율, 덧술 일정 | `makgeolliRatio`(기존), `multiStageBrew`(단양·이양·삼양), 김치 `brinePercent` | 공용 |
| 마을·가정의 술 | 민속주 아카이브, 양조장 체험 | 가이드 FOLK_DRINK(발효주·담금주만, 증류 없음), 체험 예약(기존) | B1 |
| 수익: DELISH KITCHEN | **리테일미디어 성과 증명** | 캠페인 리포트: 노출→클릭→저장→요리→구매(클릭 후 7일 같은 사용자 구매), ROAS | B3·C |
| 수익: Allrecipes·Edamam·Spoonacular·fatsecret | **콘텐츠 라이선스·API 구독** | 데이터 API(`/partner/v1`, API 키, FREE 월 1,000회·PRO 월 ₩99,000 10만 회), 매출 50%를 동의 크리에이터에게 | B3·C |
| 수익: fatsecret Brand Tools | 브랜드가 영양 정보 등록 | 판매자 상품 정보 도구(영양·알레르기·원재료·내용량) | B3·C |
| 수익: NYT 번들 | 번들 가치 | 구독 혜택에 전문가 상담·주간 식단 7일·AI 한도 확대 추가 | B2 |
| Kitchen Stories·Samsung | 가전 연동 | **안 함**(특정 가전 생태계·상표 의존) | — |

## 2. 구독 혜택·한도(v3 추가)

| | FREE | PLUS·FAMILY | MASTER |
|---|---|---|---|
| AI 재료 레시피 / 발효 도우미 | 하루 3회씩 | 하루 30회씩 | 하루 100회씩 |
| 사진으로 레시피 가져오기(AI) | 월 3회 | 월 30회 | 월 100회 |
| 링크·글 가져오기 | 무제한 | 무제한 | 무제한 |
| 식단 제안 | 1일치 | 7일치 | 7일치 |
| 레시피 박스 | 3개 | 무제한 | 무제한 |
| 전문가 상담 질문 | — (402 PLAN_REQUIRED) | 월 5개 | 월 20개 |

## 3. B2B 가격·배분(부가세 포함, 원 단위 정수)

- 채용 공고 1건 **₩29,000**(30일), 채용 이용권 **월 ₩99,000**(공고 무제한 + 상단 노출). 플랫폼 매출 100%(크리에이터 배분 없음).
- 팀 이용권 **좌석당 월 ₩19,900**, 1~200석, 기간 1·3·6·12개월(할인 0·5·10·15%). 공급가의 **50%를 TEAM_POOL**로 그 달 팀원 시청 분 기준 클래스 크리에이터에게 배분(시청 0이면 플랫폼 보유). 팀원은 마스터 패스와 같은 클래스 이용(access=TEAM).
- 데이터 API PRO **월 ₩99,000**(월 10만 회, 초과 시 429). FREE 월 1,000회(재료·영양만, 출처 표시 의무). 공급가의 **50%를 DATA_API**로 그 달 API가 내보낸 레시피 수 기준 동의 크리에이터에게(호출 0이면 동의 레시피 수 기준).
- 결제는 모두 웹 결제(PaymentIntent) — 앱에서는 팔지 않음(스토어 규정과 무관한 B2B, 콘솔 전용).

## 4. 만드는 규칙(모든 담당 공통)

- 서버: 패키지별로 새 파일을 만들고 기존 파일은 꼭 필요한 곳만 고친다. 마이그레이션 번호 **B1=V3, B2=V4, B3=V5**(파일 하나씩, 이름은 `V3__discovery.sql` 식).
  시드는 각자 `seed/` 아래 `@Component @Order(20|30|40) ApplicationRunner` + `@ConditionalOnProperty(name="sotdam.seed.enabled", havingValue="true")`, 이미 있으면 건너뛰기(멱등).
  빌드·테스트는 **각자 폴더**: `./mvnw -Dbuild.dir=target-b1 test`(b2, b3). 8080 서버를 띄우지 않는다(이미 사용자 세션이 쓰는 중).
  테스트는 각자 `V3DiscoveryTest`·`V3PersonalTest`·`V3ProTest`(H2 DB 이름도 각자). 기존 테스트 23개가 계속 통과해야 함.
  공개 GET 경로는 SecurityConfig에 이미 열어 둠(v3 공개 조회 블록). 새 공개 경로가 필요하면 그 블록에 추가.
  알림은 `NotificationService.notify(userId, type, title, body, link)`; type 문자열은 계약의 NotificationType.
  금액은 정수 원, VAT·수수료는 `MoneyCalculator`, 원장은 `LedgerService.Txn`(차변=대변).
- 콘텐츠(재료 사전·가이드·절기 설명)는 **직접 새로 쓴 문장**. 영양 수치는 USDA FDC(CC0)·식약처 영양성분DB 기준의 사실값(근사)으로, 출처 표기.
  민속주 가이드는 발효주·담금주만(증류 금지), 판매에는 주류 면허가 필요하다는 안내를 붙인다. 담금주 금지 원료(`FORBIDDEN_INGREDIENTS`)는 그대로.
- 가져오기(링크)는 schema.org Recipe 구조화 데이터의 **사실 정보(재료·분량·순서)**만 읽고, 사진은 복사하지 않으며, 원문 링크를 남긴다. 결과는 PRIVATE(본인만), 공개·판매 불가.
- AI: `ANTHROPIC_API_KEY`가 있으면 Claude API, 없으면 규칙 기반 엔진으로 같은 응답 형태(`engine` 필드로 구분). 키·사용자 개인정보를 로그에 남기지 않는다.
- UI·UX: `docs/DESIGN.md`(특히 9장 Cowork 참고 원칙 — 조용한 작업 공간, 사이드바 + 오른쪽 상세, 체크리스트, 확인 카드, 결과 카드). tomato 색은 안전 안내 전용.
  터치 영역 48px 이상, 쉬운 말, 추정치는 '추정' 표시. 모든 새 화면에 빈 상태·불러오는 중·오류 상태.

## 5. 계약 변경 기록
- B3: `GET /me/team` 응답에 `status: "INVITED" | "ACTIVE"` 추가(초대만 받은 상태와 수락한 상태 구분). 팀이 없으면 JSON `null`.
- B3: `POST /classes/{id}/certificate` 409 `NOT_ELIGIBLE` 오류의 `fields`에 `remaining`·`remainingLessons`·`remainingAssignments`(문자열 숫자) 추가.
- B3: `PUT /studio/classes/{classId}/lessons/{lessonId}/assignment`는 바뀐 스튜디오 강의(`assignment` 포함)를 200으로 돌려줌(계약은 void — 무시해도 됨). 스튜디오 강의 목록·저장 응답에도 `assignment` 추가, 기존 강의 저장(`POST/PUT /studio/classes/{id}/lessons`)도 `assignment`를 받음("" = 과제 지우기).
- B3: `GET /studio/jobs/{id}`(내 공고 1건) 추가. 채용 공고 테이블 `jobs.hidden`(boolean) — B2 신고 처리(JOB, HIDE_TARGET)는 `Job.Repo`로 `hidden=true`로 바꾸면 목록·상세에서 빠짐.
- B3: 데이터 API(`/partner/v1`, 계약 밖) — `GET /partner/v1/recipes` 응답 `{ items: [{ id, slug, title, summary, country, category, level, minutes, servings, ingredients[{name,household,grams}], steps[string], creator{displayName,handle}, attribution, link, license }], total, attribution }`(PRO 전용, FREE는 403 PLAN_REQUIRED). 재료·영양은 `/api/v1/ingredients`와 같은 모양. 모든 응답에 `X-Attribution`·`X-Api-Plan`·`X-RateLimit-Limit`·`X-RateLimit-Remaining` 헤더. 개발 시드 키(business@): `sd_live_DEVbusinessSeedKey0000000000000000`.
- B3: 결제 `CheckoutRequest`(서버)에 `jobId`·`seats`·`months` 필드(계약의 JOB_POST·TEAM_SEATS 모양 그대로). 수익 스트림 `DATA_API`·`TEAM_POOL` 추가(정산서 라인에 나타남).
- B2: `/me/recipes`(내 레시피)는 `status: "PRIVATE"` 레시피 — 공개 목록·검색·비슷한·랭킹·홈·숏폼·스튜디오 목록/수정/검수 제출·신고 대상 어디에도 안 나옴. `GET /recipes/{id}`는 주인만(다른 사람·비로그인 404). `GET·POST·PUT /me/recipes/{id}` 상세 응답은 `RecipeDetail` + `ownerOnly: true`·`sourceUrl`(추가 필드). `POST /me/recipes/import`는 초안(`{ draft, source, engine, warnings }`)만 돌려주고 저장은 `POST /me/recipes`. 링크 가져오기는 schema.org Recipe JSON-LD만, 이미지는 복사하지 않음(`coverUrl` 항상 null), 내부망·사설 IP·비표준 포트는 422 `URL_BLOCKED`.
- B2: 한도 초과 코드 — 레시피 박스 FREE 4번째·전문가 상담 FREE는 **402** `PLAN_REQUIRED`(기존 403 PLAN_REQUIRED와 별도 상태 코드), 유료 플랜의 월 전문가 상담·AI 일/월 한도 초과는 429 `LIMIT_REACHED`. 사진 가져오기는 AI 키가 없으면 503 `AI_UNAVAILABLE`.
- B2: 전문가 답변 채택 → `engagements`에 `event_type = "EXPERT_ANSWER"` 한 줄(질문자→전문가의 가장 관련 있는 공개 레시피, 점수 = 정책의 `COOK_COMPLETE` 점수, 하루 점수 상한 적용). 배분기(PoolDistributor)는 그대로 — 질문자가 유료 구독자일 때만 풀에 반영. EXPERT 배지 = 그 게시판 분류(COOKING·BAKING·FERMENTATION, GENERAL은 아무 분류)에 검수(verified) 공개 레시피가 있는 크리에이터.
- B2: 업로드 용도 `COOK_VIDEO`(mp4, 100MB)·`IMPORT_IMAGE`는 서명 URL(비공개), `COMMUNITY`는 공개, `GUIDE`는 스튜디오 전용. `POST /me/cooks`는 `videoUploadId`·`public`·`comment`(300자)를 받고, 응답 `View`에 `public`·`comment`·`videoUrl` 추가. 공개 후기는 PUBLISHED 레시피에만. `cookPhotoCount`는 넣지 않음(레시피 카드 쿼리가 늘어나서 보류).
- B2: 숏폼 `id`는 `STEP:{recipeId}:{order}` 또는 `COOK:{cookId}`, `cursor`는 콘텐츠 순번(광고 제외, 페이지 10개). 광고 항목은 기존 `AdSlot`(`kind: "AD"`), 위치 `SHORTS`(스튜디오 광고 위치에도 추가). 잠긴 레시피는 앞 2단계 영상만. `GET /home`에 로그인 시 `following`(팔로우한 크리에이터 새 레시피 ≤6, 없으면 키 없음).
- B2: 신고 `HIDE_TARGET` — RECIPE는 `status=HIDDEN`, COOK·THREAD·ANSWER는 `hidden=true`(채택 답변이 숨겨지면 질문은 다시 OPEN), JOB은 `jobs.hidden=true`, USER는 기록만. 같은 대상의 열린 신고는 함께 `ACTIONED` 처리되고 신고자 모두에게 `REPORT_RESOLVED`. `GET /master/reports?status=OPEN|ALL`.
- B2: 식단 추천은 `weekStart`(월요일)부터 `days`일을 채움(FREE는 1일로 잘림, `limits.suggestDays`). `replace: true`가 아니면 이미 있는 끼니는 그대로 두고 그 레시피는 겹치지 않게 뺀다.
- B1: 레시피 파생 필드(`allergens`·`diets`·`costPerServingKrw`·`course`·`nutritionAuto`·`perServing`, 재료별 `ingredientSlug`)는 저장할 때마다 자동 계산(`Recipe` 저장 훅 — 다른 담당의 저장 경로도 포함)·서버 시작 시 전부 다시 계산. 크리에이터가 적은 영양은 덮어쓰지 않음. `diets`는 재료 중 하나라도 사전에 없으면 빈 배열(장담하지 않음). `GET /recipes?servings=N`이면 카드에 `costTotalKrw`(= 1인분 재료비 × N) 추가 필드.
- B1: 가이드 — `GuideCard`에 `adultOnly`(boolean) 추가. `FOLK_DRINK` 가이드는 성인 인증 사용자에게만 목록에 나오고, 상세는 미인증·비로그인 403 `ADULT_REQUIRED`. 마스터 응답(`GET /master/guides`, `PUT /master/guides/{slug}`)의 `Guide`에만 `relatedRecipeIds` 추가(공개 상세는 null). 가이드에 독성 약초 이름(백선피·만병초·초오·자리공)은 '쓰지 말라'는 경고 문단에서만 허용, 그 밖에는 422 `SAFETY_BLOCKED`.
- B1: `GET /ingredients?size=`는 최대 100개, `GET /master/ingredients`는 전체(최대 500). `PUT /master/ingredients/{slug}` 저장 후 모든 레시피 파생 필드 다시 계산. 개발 시드 판매자 `nuruk@sotdam.dev`(BUSINESS, 핸들 `nurukbang`) — 누룩 가격 비교용.
