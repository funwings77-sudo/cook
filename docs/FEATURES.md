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

---

# 기능 지도 v4 — 분석서에서 v3까지 빠졌던 기능

분석서를 다시 정밀 분석해 v3에 없던 강점·수익 기능을 더했습니다. 계약은 `packages/shared/src/v4.ts`, `v4api.ts`(+ `types.ts`·`v3.ts`의 v4 표시 필드)가 기준입니다.

## 6. 범위 원칙(사용자 결정, 2026-12-06)
- **남의 지식재산권을 쓰지 않는다**: 다른 회사·앱 이름, 상표·고유 용어(예: 특정 맥주 스타일 심사 기관 이름, 특정 영양 스케줄 이름, 특정 가전 생태계), 문구·사진·화면, 특허 기능. 모두 일반 개념으로 새로 설계하고 문장은 직접 쓴다.
- **라이선스·상표·표절 도구는 만들지 않는다**: 데이터 출처·라이선스 관리, 상표어 검사, 표절 검사, 공공 레시피 DB 가져오기, 외부 바코드 DB(Open Food Facts) 연동은 범위 밖.
- 예외: 시드 사진(Wikimedia Commons)의 '사진 출처' 화면은 유지(표기 의무).

## 7. 강점 → v4 기능 대응표

| 분석서 근거(일반화) | v4 기능 | 담당 |
|---|---|---|
| 중국 레시피 앱의 유료 강좌·라이브 | **라이브 강좌**: 일정·참석 신청·시작 30분 전 알림·입장 링크(10분 전부터)·다시 보기(클래스 강의 연결). 마스터 패스·클래스 구매자 무료, 그 밖은 1회 결제(LIVE) | S1·W·M·C |
| 일본 앱의 구매 연동 성과형 판촉 | **판촉 쿠폰**: 사업자가 자기 상품에 할인 쿠폰(수량·기간) → 레시피 재료·상품 화면에서 받기 → 주문에 적용. 사용된 주문 금액의 **5% 성과 수수료**(정산에서 차감). 성과 리포트(받기·사용·매출·ROAS) | S1·W·M·C |
| 미국 앱의 인플루언서·협찬 마케팅 | **브랜드 협찬 매칭**: 사업자가 협찬 공고(협찬비·인원·기한) → 크리에이터 지원 → 수락 시 협찬비 웹 결제(SPONSORSHIP) → 협찬 레시피 제출·검수 통과 → 크리에이터 85% 정산(SPONSORSHIP), 플랫폼 15%. 레시피에 '광고 · {브랜드} 협찬' 표시 | S1·W·M·C |
| 중국 앱 마켓의 샘플 심사·평가단 | **체험단**: 사업자 모집 → 사용자 지원(질문 답) → 선정·배송지(브랜드만 열람, 종료 30일 뒤 삭제) → 리뷰('체험단' 표시). **입점 심사**: 새 마켓 상품은 PENDING_REVIEW → 마스터 승인 후 공개. **상품 리뷰**(구매자 1인 1개) | S1·W·M·C |
| 출판 그룹 앱의 디지털 매거진 | **월간 매거진**: 마스터가 호별로 편집(섹션·레시피·가이드). FREE는 첫 섹션만 | S1·W·M·C |
| 미국 앱의 레시피 도구 구매 연결 | **레시피 도구**: 레시피의 도구 목록 + 마켓 주방용품(상품 `tools`) 연결 | S1·W·M·C |
| 미국 앱의 문맥 타기팅 광고 | **캠페인 문맥 타기팅**: 재료·나라·지역을 지정하면 그 레시피 화면에서 우선 노출 | S1·C |
| 브라질 앱의 지역별 레시피 | **향토 지역 필터** `region`(레시피), 지역 목록 | S1·W·M·C |
| 바코드 기반 식품 정보 | **바코드**: 판매자가 상품 바코드 입력 → 앱에서 스캔하면 마켓 상품·냉장고 재료로(외부 DB 없음) | S1·M·C |
| 식품사 '로열 고객' 분석 | **브랜드 분석**: 사업자 채널별 집행액·퍼널, 마스터 브랜드 등급(ROYAL ≥ 연 1천만 원, GOLD ≥ 3백만 원) | S1·C |
| 레시피 API의 음료 페어링 | **페어링**: 재료로 맛 태그 자동 판정 → 어울리는 음료(직접 쓴 음료 목록, 전통주 포함). 미성년·비로그인은 무알코올만 | S2·W·M |
| 맥주 앱의 재료 재고 | **재고**: 양조·제빵·발효 재료 수량·유통기한·부족 알림, 레시피만큼 빼기 | S2·W·M |
| 맥주·와인 계산기 | **계산기 추가**(공용 `calc.ts`): 물 미네랄 조정, 당화 pH 추정, 아황산 투입량, 병입 탄산 설탕, 반죽 프리셋(피자·베이글·바게트·식빵) | S2·W·M |
| 스타일 가이드 | **자체 스타일 가이드**(직접 쓴 범위값) + 배치 스타일 범위 비교 | S2·W·M |
| 시판 술 기록 앱 | **시음·발효 음식 기록장**: 이름·종류·만든 곳(사용자 입력)·도수·별점·맛 점수·메모·사진, 통계(비공개) | S2·W·M |
| 맥주 앱의 커뮤니티 레시피 라이브러리 | **양조 레시피 라이브러리**: 배치를 레시피로 공유 → 검색·좋아요·내 배치로 복사(술은 성인만) | S2·W·M |
| 맥주 앱의 장비 연동 | **측정 기기 연동(범용)**: 배치별 토큰 → 기기가 비중·온도·pH 전송 → 배치 기록 | S2·W·M |
| 분석서 '마을·가정의 술' | **민속주 아카이브 확장**(직접 쓴 가이드): 일본식 매실 담금주, 농가 탁주, 찹쌀 감주, 북유럽 농가 맥주, 풀케, 옥수수 발효주, 수수 맥주, 야자 수액 술, 히말라야 곡물주, 산간 마을 쌀맥주, 도소주, 종가 가양주, 가양주의 역사, 나라별 집 술 빚기 규정 개요(법률 자문 아님). 제철 피드에 절기·명절 음료 | S2·W·M |

## 8. v4 가격·배분(부가세 포함, 원 단위 정수)
- 라이브 1회: 크리에이터가 가격 단계 중 선택(0·5,900·9,900·19,900·29,900). 플랫폼 수수료 20% → 크리에이터 80%(LIVE_SALE). 마스터 패스 포함 라이브는 CLASS_POOL과 같은 방식(시청 분 대신 참석 수).
- 판촉 쿠폰: 할인액은 판매자(쿠폰 낸 사업자) 부담, 사용된 주문 금액(할인 후)의 5%를 성과 수수료로 플랫폼 매출(REVENUE:PROMO_FEE), 정산에서 차감.
- 협찬: 협찬비 × 수락 인원을 웹 결제(SPONSORSHIP, 선수금) → 레시피 검수 통과 시 크리에이터 85%(SPONSORSHIP 스트림), 플랫폼 15%. 기한까지 제출 안 하면 환불(REFUND).
- 체험단·매거진·페어링·재고·기록장·라이브러리·기기 연동: 무료(매거진 전체는 구독 혜택).

## 9. v4 만드는 규칙
- 서버 담당 **S1(커머스·마케팅: A1~A8)**, **S2(발효·양조: B1~B7)**. 마이그레이션 **S1=V6, S2=V7**(파일 하나씩). 시드 `@Order(60|70)`, 멱등. 빌드·테스트 폴더 `target-s1`, `target-s2`. 테스트 `V4CommerceTest`, `V4BrewTest`(H2 DB 이름도 각자). 기존 테스트 53개가 계속 통과. 8080 서버를 띄우지 않는다.
- 공개 GET 경로는 SecurityConfig "v3 공개 조회" 블록 아래에 v4 블록을 만들어 추가(S1·S2가 같은 파일을 고치니 한 줄씩 추가만, 서로 지우지 말 것). 기기 측정값 `POST /api/v1/device/readings`는 공개(토큰 인증).
- 알림 type은 계약의 NotificationType(v4). 업로드 용도 `LIVE_COVER`·`MAGAZINE`(공개, 스튜디오·마스터 전용), `TESTER_REVIEW`(공개), `TASTING`(비공개 서명).
- 공용 계산기(S2가 `packages/shared/src/calc.ts`에 추가, 테스트 `test/calc-v4.test.ts`):
  `waterAdjust(source: Minerals, target: Minerals, volumeL) → { saltsG: { gypsum, calciumChloride, epsom, tableSalt, bakingSoda }, result: Minerals }`(Minerals = { ca, mg, na, so4, cl, hco3 } ppm),
  `mashPh(waterAlkalinityPpm, grainColorEbc, grainKg, waterL) → number`(추정, '추정' 표시),
  `sulfiteDose(volumeL, freeSo2Ppm) → { kmetaG }`(메타중아황산칼륨 SO₂ 57.6%),
  `primingSugar(volumeL, beerTempC, targetCo2Vol) → { sugarG }`,
  `doughPreset(kind: "PIZZA" | "BAGEL" | "BAGUETTE" | "SHOKUPAN", flourG) → { name, grams }[]`.
  스타일 가이드 상수 `FERMENT_STYLES: FermentStyle[]`도 공용(`calc.ts` 또는 새 파일 `styles.ts`, index에서 내보내기) — 서버 `/ferment-styles`와 같은 값.
- 결제는 기존 PaymentIntent 흐름 재사용(CheckoutKind LIVE·SPONSORSHIP, ORDER의 couponIds). 금액·VAT·수수료는 `MoneyCalculator`, 원장은 `LedgerService.Txn`(차변=대변). 새 수익 스트림 LIVE_SALE·SPONSORSHIP, 플랫폼 매출 계정 REVENUE:PROMO_FEE·REVENUE:SPONSORSHIP_FEE·REVENUE:LIVE_FEE.
- 표시광고: 협찬 레시피·체험단 리뷰·판촉 쿠폰에는 '광고'·'체험단' 표시를 빼지 않는다. 술 관련(페어링 술, 술 레시피 공유, 술 시음 기록, 민속주 가이드)은 성인 인증 사용자만.
- 개인정보: 체험단 배송지는 그 브랜드만 보고, 캠페인 종료 30일 뒤 지운다(스케줄러). 로그에 남기지 않는다.
- UI·UX: `docs/DESIGN.md`(9장 Cowork 참고 원칙), 빈 상태·불러오는 중·오류 상태, 터치 48px, 쉬운 말, 추정치는 '추정'.

## 10. v4 계약 변경 기록
- S2: 레시피 카드·상세 `flavors`는 레시피 저장 훅(`RecipeDerivation`)에서 재료 사전 slug·무게 비율·1인분 영양·제목 낱말로 계산(`recipes.flavors` 열, 서버 시작 때 전부 다시 계산). 맛 태그가 없으면 페어링은 `LIGHT`로 본다.
- S2: `GET /me/batches/{id}/device-token`의 `token`은 가린 값(`"••••" + 끝 4자`) — 서버는 SHA-256 해시와 끝 4자만 저장. 원문은 `POST`(발급·교체) 응답에서 한 번만. 토큰 형식 `sdt_` + 40자.
- S2: `POST /device/readings`(계약 밖, 기기용) 응답 `{ accepted: true, batchId, at }`. 틀린 토큰 401 `UNAUTHORIZED`, 끝난 배치 409 `CONFLICT`. 기록은 배치 `logs`에 `note: "측정 기기"`로 남음.
- S2: `FermentStyle`의 김치·장 스타일은 비중을 쓰지 않아 `og`·`fg`·`abv`가 `[0, 0]`(염도 범위는 `description`), `styleCheck`는 이때 비교하지 않음. 공용에 `styleCheck(style, {og, fg, abv})` 함수 추가(`styles.ts`).
- S2: `styleCheck`의 `fg`·`abv`는 배치가 끝났거나(DONE) 비중이 멈췄을 때(STABLE)만 채움 — 발효 중에는 `og`만.
- S2: `POST /me/inventory`에서 `ingredientSlug`를 비우면 이름으로 재료 사전에 자동 연결. `category` 기본값 `GENERAL`. `InventoryUseResult.used.qty`는 재고 단위, `missing.needG`는 모자란 그램.
- S2: `TastingNote.tastedAt`은 날짜(`YYYY-MM-DD`)로 저장·응답(ISO 시각을 보내면 KST 날짜로). 미성년은 술 종류 기록이 목록·통계에서 빠짐.
- S2: 양조 레시피 `POST /brew-recipes/{id}/like`·`DELETE …/like`는 204(본문 없음). 인기순 = 좋아요×2 + 복사×3, 같으면 새로운 순. `q`는 이름·소개·스타일 코드·스타일 이름을 찾음.
- S2: 업로드 용도 `TASTING`(비공개 서명 URL) — `StorageService` PURPOSES·PRIVATE에 추가.
- S1: `LiveSession.replayUrl?`(외부 https 다시 보기 주소, 볼 수 있는 사람에게만). `replayAvailable` = `lessonId` 또는 `replayUrl`이 있음.
- S1: `GET /promotions`는 파라미터 없이도 진행 중 전체(마켓 카드 표시용). `quantity`는 스튜디오·마스터 응답에만.
- S1: `GET /products/{id}` 추가(공개, 입점 심사 통과·판매 중만) — `v4api.ts` `products.get(id)`.
- S1: (설명) `Product`의 `barcode`·`reviewStatus`·`rating`·`reviewCount`·`tools`는 계약대로 채움. 기존 상품은 마이그레이션에서 `APPROVED`, 스튜디오 새 상품만 `PENDING_REVIEW`(마켓·결제에서 숨김).
- S1: 업로드 용도 `PRODUCT_REVIEW`(구매자 리뷰 사진, 공개) 추가. `LIVE_COVER`·`MAGAZINE`은 스튜디오·마스터만, `TESTER_REVIEW`·`PRODUCT_REVIEW`는 누구나(모두 공개 URL).
- S1: 스튜디오 레시피 저장(`createRecipe`·`updateRecipe` 본문)에 `tools?: string[]`(최대 15개·30자) 추가 — `api.ts`.
- S1: `MagazineInput.coverUrl?`(응답 전용, `GET /master/magazine/{slug}`에서 표지 URL) 추가. 마스터 조회는 비공개 호도 반환.
- S1: (설명) 캠페인 `targeting`(`AdTargeting`)은 나라 코드를 대문자로 저장. 타기팅이 있으면 맞는 레시피에서만 노출되고 eCPM보다 먼저.
- S1: 협찬 `POST /studio/sponsor-applications/{id}/accept`는 지원을 `ACCEPTED_UNPAID`로 저장한 뒤 402 `PAYMENT_REQUIRED` — 결제 확인 때 `ACCEPTED`. 앱 결제(`returnTo: "app"`)는 422.
- S1: 판촉 쿠폰 승인·반려 알림은 `CAMPAIGN_APPROVED`·`CAMPAIGN_REJECTED` 재사용, 상품 입점 승인·반려와 새 리뷰는 판매자에게 `PRODUCT_REVIEWED`.
- S1: `GET /studio/tester-campaigns/{id}/applicants`는 그 브랜드에게만 선정자 배송지 포함. 배송지는 리뷰 기한 30일 뒤 삭제, 로그에 남기지 않음.
- S1: 오류 코드 `SOLD_OUT`(409) — 쿠폰 소진·라이브 정원.
- ImageCredit.kind에 "PRODUCT" 추가(마켓 시드 상품 사진, 상품 이름으로 연결).

---

# 기능 지도 v5 — "지금 만들 수 있는 요리" 정밀 분석 (2026-12-06, 사용자 요청)

계약: `packages/shared/src/v5.ts`, `v5api.ts`.

- **입력**: 냉장고·냉동실·실온·양념 네 칸에서 고르거나 적는다(자동 완성 + 흔한 양념 칩). 양·기한은 선택. 적은 말은 재료 사전(이름·다른 이름·외국어·초성·띄어쓰기·흔한 오타)으로 알아보고, 애매하면 후보를 보여 준다.
- **맞추기**(레시피 재료 한 줄씩): 같은 재료(slug) → 다른 이름 → 같은 종류(예: 대파↔쪽파, 진간장↔양조간장, 돼지고기 앞다리↔돼지고기) → 대체 재료(재료 사전 substitutes + 규칙 엔진 SUBS, 비율 표시) → 기본 양념(있다고 보기 켜면) → 없음.
- **재료 무게**: 레시피 재료마다 MAIN/SUB/SEASONING/GARNISH/OPTIONAL. 레시피 데이터에 없으면 서버가 추정(재료 그룹·그램 비중·양념 사전·"취향껏/선택" 같은 말).
- **점수·묶음**: v5.ts 주석의 규칙. READY = 빠진 것 없음, ALMOST = 주재료 다 있고 빠진 것 maxMissing 이하, SHOPPING = 그 밖(주재료 절반 이상 있는 것만). 각 묶음은 점수 → 곧 기한 재료 사용 → 조리 시간 순.
- **양 비교**: 사용자가 양을 적은 재료만 레시피 양(인원 반영)과 g로 바꿔 비교.
- **이것만 사면**: 빠진 재료 하나로 READY가 되는 요리 수가 많은 순 최대 5개(예상 값 포함).
- 성인 전용 레시피는 성인 인증 사용자에게만, 알레르기·식단·뺄 재료 필터 존중. 비로그인은 저장 없이 분석만.

## v5 계약 변경 기록
- (서버, 2026-12-06) `Ingredient.role?: "MAIN" | "SUB" | "SEASONING" | "GARNISH" | "OPTIONAL"` 추가(선택 — 크리에이터가 정하면 그 값, 비면 서버 추정). types.ts에 필드 추가만.
- (서버) `IngredientMatch.enough`·`substitute`·`via`·`matchedWith`·`priceKrw`처럼 값이 없는 선택 필드는 응답에서 빠진다(null 대신 없음 — 화면은 `undefined`/`null` 둘 다 '모름'으로 처리). `expiringSoon`은 맞춘 줄에만 true/false, MISSING 줄에는 없음.
- (서버) `counts`·점수·묶음 판단에서 OPTIONAL 재료는 뺀다(`counts.total` = 선택 재료를 뺀 줄 수). `ingredients`에는 선택 재료도 레시피 순서대로 들어 있다.
- (서버) 내 재료를 하나도 쓰지 않는(기본 양념만 맞는) 요리는 결과에 넣지 않는다. `recognized`에는 사전으로 알아본 것과 후보가 있는 것, `unrecognized`에는 사전 slug를 못 정한 이름(후보가 있으면 양쪽에 모두)이 들어간다. 저장된 냉장고·재고에서 온 재료도 포함.
- (서버) 대체 재료는 내가 가진 재료로만 맞춘다(여러 재료 대체 "우유+버터"는 모두 있어야 함, 그중 기본 양념은 다른 부분이 내 재료일 때만 채움). `allergenFree`에 든 알레르기 재료로는 대체하지 않는다. `RecipeCard.haveCount` = have+substitute+staple.

---

# 기능 지도 v6 — 공개 레시피 데이터 1,609개 적용과 기능 정밀 개선 (2026-12-06, 사용자 요청)

## 1. 쓰는 데이터(사용자 결정)
| 출처 | 수 | 라이선스 | 쓰는 것 |
|---|---|---|---|
| 식품의약품안전처 「조리식품의 레시피 DB」(COOKRCP01, data.go.kr/data/15060073) | 1,156 | 공공데이터 이용허락범위 제한 없음(출처 표시) | 제목·재료·단계·분류(반찬/일품/후식/밥/국&찌개/기타)·조리법(끓이기/볶기/찌기/굽기/튀기기/기타)·1인분 열량·대표 사진(640px WebP). 단계 사진은 외부 주소라 쓰지 않음 |
| based.cooking | 439 | 퍼블릭 도메인(Unlicense) | 쉬운 한국어로 번역(원문 영어 보관)·사진 153장 |
| danmunz/recipes | 14 | 퍼블릭 도메인 | 번역·사진 |
- 쓰지 않음: Wikibooks 요리책(CC BY-SA, 사용자 결정), myplate.food(상업 이용 계약 필요), 라이선스 없는 저장소(ClickChef, Jinhwa-Park/-).
- 원본 위치: 사용자 PC `Downloads/recipes_world_dataset`(README·recipes.json·images). 저장소에는 변환 결과만 넣는다.
- 레시피 작성자: 시스템 계정 **"솥담 공개 레시피"**(기관을 사칭하지 않는다). 레시피마다 `source`(출처 이름·주소·라이선스·표기 문구)를 보여 주고, 사진 출처 화면에 '레시피 출처' 묶음을 더한다.

## 2. 변환 규칙
- 식약처 재료: `ingredients_raw` 원문에서 다시 나눈다(묶음 제목 줄, "이름 양(가정 계량)" 쉼표 구분, 괄호 짝 맞추기 — 기존 분해의 "양파(" 같은 잘림 고침). 양은 g·ml로 바꿔 `grams` 채움, 원문 양 보존.
- 세계 레시피: 번역 파일(제목·한 줄 소개·재료(한국 이름 + 미터법 양 + g)·단계(쉬운 해요체)·나라·분류·난이도·시간·인원·성인 여부) + 영어 원문 보관(화면에서 '원문 보기').
- 재료 사전 연결: 이름·다른 이름으로 맞추고, 사전에 없는 재료는 마스터 콘솔 '새 재료 후보' 목록으로(자동 추가 금지, 이름만 저장).
- 같은 레시피 중복(제목·재료 거의 같음)은 하나만. 술·증류·안전 위험(날달걀 생식 등)은 기존 안전 규칙(성인 전용·안전 안내·증류 금지) 그대로 적용, 증류 레시피는 제외.
- 파생 필드는 기존 RecipeDerivation(알레르기·식단·1인분 재료비·맛 태그·재료 역할) 그대로. 식약처 공식 열량은 `officialKcal`로 따로 두고 '공식' 표시, 나머지 영양은 '추정'.
- 멱등: 출처 id(`KR-MFDS-00018`, `WD-BASED-…`)로 한 번만 넣고, 다시 돌려도 바뀐 것만 고친다. 설정 `sotdam.import.public-recipes=true`일 때만(개발·시드).

## 3. 기능 개선
- 찾기: 조리법(끓이기·볶기·찌기·굽기·튀기기)·음식 종류(밥·국&찌개·반찬·일품·후식)·열량 상한·출처(공개 레시피만/크리에이터만) 거르기, 정렬 '열량 낮은 순'.
- 레시피 상세: 출처 띠("출처: 식품의약품안전처 조리식품의 레시피 DB" / "퍼블릭 도메인 레시피를 솥담이 번역했어요"), 공식 열량 배지, 번역 레시피 '영어 원문 보기', 재료 사전 연결 재료는 눌러서 손질·보관·대체 보기.
- 지금 만들 수 있는 요리: 1,600여 레시피에서 분석(역할·사전 연결 정밀도 확인), 결과에 음식 종류·조리법 칩.
- 마스터 콘솔: 공개 레시피 가져오기 현황(출처별 수·실패·중복 제외·새 재료 후보), 레시피 숨기기/고치기.
- 사진 출처 화면 → '사진·레시피 출처'로: 레시피 출처 3곳(이름·라이선스·주소·표기 문구·레시피 수).

## v6 계약 변경 기록
계약: `packages/shared/src/v6.ts`, `v6api.ts`(createApi에 합침). 서버: `apps/api/.../publicdata`, `V9__public_recipes.sql`. 변환: `tools/import/prepare_public_recipes.py`.
- (서버, 2026-12-06) `RecipeCard.source?: RecipeSource`(`{kind: "PUBLIC_DATA"|"PUBLIC_DOMAIN", name, license, url, attribution?, translated?}`) · `officialKcal?`(식약처 공식 1인분 열량) · `cookingMethod?: "BOIL"|"STIR_FRY"|"STEAM"|"GRILL"|"FRY"|"OTHER"` 추가. 크리에이터 레시피는 셋 다 없음(조리법은 공개 레시피에만 채움).
- (서버) `RecipeDetail.original?: {language, title, ingredients[], steps[]}` — 번역 레시피에만(한국어 원본·잠긴 레시피에는 없음). `RecipeDetail.tips?: string[]`, `RecipeDetail.minutesEstimated?: true`(식약처는 시간이 없어 조리법·단계 수로 추정) 추가. `sources[]`에는 출처 표기 문구가 한 줄 들어간다.
- (서버) `CreatorSummary.kind`에 `"SYSTEM"` 추가 — 공개 레시피 작성자는 시스템 계정 "솥담 공개 레시피"(`@sotdam-public`, 로그인 불가, 기관 이름을 쓰지 않음). 공개 레시피의 참여 점수·광고 몫은 크리에이터 풀 배분에서 빠진다.
- (서버) `GET /recipes`: `cookingMethod`, `maxKcal`(1인분 열량 상한 — 공식 열량, 없으면 영양 ÷ 인원 추정, 모르는 레시피는 빠짐), `source=PUBLIC|CREATOR` 추가(`RecipeQueryV3`), `sort=KCAL_ASC`(열량 낮은 순, 모르는 것은 뒤로 — `RecipeQuery.sort`). `course`는 v3부터 있음.
- (서버) `CookableQuery`에 `course?`, `cookingMethod?`, `source?` 거르기 추가(결과 카드에는 `course`·`cookingMethod`·`source`가 실려 칩으로 보여 줄 수 있다).
- (서버) 새 엔드포인트: `GET /credits/recipes`(공개) → `RecipeCredit[]` `{kind, name, license, url, attribution, count}`; `GET /master/public-import` → `PublicImportStatus`; `POST /master/recipes/{id}/hide`·`/unhide`(ADMIN·SUPER_MASTER — 숨긴 공개 레시피는 다시 가져와도 숨긴 채). 정적 사진 `/seed/public/{kr|world}/…` 공개.
- (서버) 가져오기는 설정 `sotdam.import.public-recipes=true`(기본 켬, 환경변수 `SOTDAM_IMPORT_PUBLIC`)일 때 시작 시 실행, 테스트는 `src/test/resources/config/application.yml`에서 끈다. 출처 id로 멱등, 내용 해시가 바뀐 것만 고치고, 파일에서 빠진 것은 숨긴다. 사전에 없는 재료 이름은 `new_ingredient_candidates`(자동 추가 안 함).
- (서버, 2027-01-01) `RecipeSource.textLanguage?` 추가 — 번역하지 않은 원문 레시피의 본문 언어(예: `"it"`). 한국어 본문이면 없음. 이런 레시피는 알레르기 · 식단 · 재료 조건을 고르면 결과에서 빠지고 `GET /recipes/{id}/text`는 AI 번역 없이 원문을 준다.

## v6 화면 진행(웹·콘솔, 2026-12-06)
- (웹) 찾기: '자세히 거르기'에 음식 종류(칩)·조리법(끓이기·볶기·찌기·굽기·튀기기)·1인분 열량(300/500/700kcal 이하)·출처(전체/공개 레시피/크리에이터), 정렬 '열량 낮은 순'. 주소 `cookingMethod`·`maxKcal`·`source`·`sort`에 남는다. 완료.
- (웹) 레시피 상세: '공식 열량 N kcal · 식약처' 배지(없으면 '1인분 약 N kcal 추정'), 조리법 배지, 영양 카드 열량(공식), '팁' 목록, '영어 원문 보기' 펼침(제목·재료·순서, "퍼블릭 도메인 레시피를 솥담이 번역했어요"), `minutesEstimated`면 '전체(추정) 약 N분'. SYSTEM 작성자는 '솥담 공개 레시피' 알약(링크 없음)·응원 카드 숨김, 크리에이터 화면도 팔로우 숨김. 완료.
- (웹) `/credits` → '사진·레시피 출처': 레시피 출처 묶음(이름·라이선스·표기 문구·원본 링크·레시피 수) + 사진 출처. 바닥글 링크 이름도 바꿈. 완료.
- (웹) 지금 만들 수 있는 요리: '어떤 요리가 좋아요?' 음식 종류·조리법 칩(고르지 않아도 됨)을 `course`·`cookingMethod`로 보냄, 결과 카드에 음식 종류·조리법 칩. 완료. 레시피 카드에는 출처 표시를 넣지 않는다(상세에만).
- (콘솔) 마스터 '공개 레시피'(`/master/public-recipes`, 콘텐츠 메뉴): 공개·숨김·중복·새 재료 후보 수, 마지막 가져오기(새로/고침/그대로/숨김/실패, 실패 목록), 출처별 표(원본·남김·중복 제외·건너뜀 이유·DB·공개·숨김), 새 재료 후보 상위 100(예시 레시피 번호 → 사용자 화면), 중복·건너뜀 목록, 레시피 번호로 찾아 숨기기/다시 보이기. 완료.
- (앱) 찾기 '자세한 조건'에 음식 종류(기존 '코스' 이름 바꿈)·조리법(끓이기·볶기·찌기·굽기·튀기기)·1인분 열량(300/500/700kcal 이하)·출처(전체/공개 레시피/크리에이터)·순서 '열량 낮은 순'. 레시피 상세: 타입 있는 `source` 출처 띠(이름·라이선스·표기 문구·원본 링크·번역 안내), '공식 열량 N kcal'·조리법 알약, '요리 팁', '영어 원문 보기', `minutesEstimated`면 '약 N분(추정)', SYSTEM 작성자는 '솥담 공개 레시피'·응원 숨김(크리에이터 화면 팔로우도 숨김). '사진·레시피 출처' 화면에 레시피 출처 묶음. 지금 만들 수 있는 요리: 음식 종류·조리법 칩(`course`·`cookingMethod`, 기기에 저장), 결과 줄에 음식 종류·조리법. 완료.

## 기능 정밀 점검(2026-12-22, 웹·앱·서버)
로컬 서버(시연 데이터)로 찾기 → 상세 → 요리 모드 → 완성 기록, 냉장고털기, 글 가져오기, 장보기, 식단, 나를 직접 써 보고 고친 것.
- (공통) 한국어 조사 자동 고르기: `t()`가 값을 넣은 뒤 "이(가)·을(를)·은(는)·과(와)·(으)로"를 앞 글자 받침에 맞춰 하나로 바꾼다(`fixJosa`, 따옴표·괄호 건너뜀, ㄹ 받침은 '로', 숫자·로마자 어림). "아황산류 이(가) 들어 있어요" → "아황산류가 들어 있어요" 등 메시지 20여 개가 한 번에 고쳐진다. 테스트 `packages/shared/test/josa.test.ts`.
- (웹) 레시피 상세 '이어서 하기': 요리 모드를 열기만 하고 1단계에서 나간 기록은 '1단계부터 이어서 하기'가 아니라 '요리 시작'. 홈 '이어서 하기' 카드도 같은 기준.
- (웹·앱) 요리 모드 번역 실패 안내에 어느 언어인지 적는다("Français 글을 불러오지 못했어요. 한국어로만 보여 드려요.").
- (웹·앱) 냉장고털기 '이것만 사면': 금액이 한 통 값이 아니라 레시피에 드는 양의 값임을 밝힌다('한 번 쓸 만큼 약 ₩30(추정)'). 웹은 다른 언어에서 재료 이름이 문장 밖에 붙던 문제("**Butter**Buy  to make 7 more")를 한 문장 열쇠로 고침.
- (웹·앱) 장보기: 내 냉장고에 이미 있는 재료(체크 안 한 것)에 '냉장고에 있어요' 표시, 위에 "🧊 N개는 냉장고에 이미 있어요" 띠와 '목록에서 빼기'(앱은 5초 되돌리기). 판정은 `pantryHas`(띄어쓰기 무시, 두 글자 이상만 부분 일치 — '파'가 '양파'에 걸리지 않게).
- (서버) 레시피 가져오기(글·웹페이지 정보) 초안에 식단 역할(`course`)을 제목으로 추정해 채운다(공개 레시피와 같은 `RecipeDerivation.inferCourse` 규칙, 예: 감자조림 → 반찬). 식단 제안·한식 차림에 바로 쓰인다.
- (웹) 나: 위 바로가기(레시피 박스·장보기·식단)와 같은 링크를 '내 부엌'·'둘러보기' 목록에서 빼 두 번 나오지 않게, 완성 화면이 안내하는 '🍳 만든 요리'(`/kitchen#cooks`) 링크 추가.

## 오늘의 한 솥 기획서 반영(2027-01-02)

| 기획서 단계 | 상태 |
|---|---|
| 1 정리 | 홈 바로 가기 네 개, 첫 HTML에 요리 이름 · 가격. 가짜 사업자 정보는 지우고 `packages/shared/src/business.ts` 에 실제 값을 적으면 나옴(결제를 열기 전 필수) |
| 2 게임 공개 | 오늘의 한 솥(웹 · 앱), 문제 30개, 콘솔 검수와 수치 |
| 3 요리로 연결 | 우리 동네 재료로 바꾸기, 세계 한 솥 여권, 냉장고털기 '나라별' |
| 커뮤니티 | 문제 아래 한 줄 이야기(끝까지 푼 사람만), 커뮤니티에 완성 사진 |
| 4 수익 시험 | 지난 문제(무료 하루 1개 · 구독 모두). 콘솔 스위치로 꺼 둠. 광고 보상은 광고 회사 계약이 있어야 함 |
| 5 확장 | 이번 주 한 솥 모임, 뒤죽박죽 조리법. 콘솔 스위치로 꺼 둠 |

꺼 둔 기능은 기준(끝까지 60%, 레시피 열기 15%, 7일 뒤 다시 15%)을 콘솔에서 확인한 뒤 켠다.

## 세계 레시피 지도 · 요리책 시간 여행 (2027-01-02)

| 화면 | 내용 |
|---|---|
| 세계 레시피 지도 (`/map`, 앱 `map`) | 나라 157곳의 레시피를 지도에서 고르기. 대륙 · 이름 · 음식 종류 · 옛 책 · 사진으로 거르고, 나라 상세와 레시피 상세를 그 자리에서 본다 |
| 요리책 시간 여행 (`/time-travel`, 앱 같은 이름) | 1779~1930년 옛 요리책 33권 책장, 오늘의 옛 레시피, 책마다 쓰는 단위 |
| 레시피 화면 | 옛 요리책 레시피면 '옛 계량을 오늘의 양으로' 카드 |

## 놀이방 54가지(2027-01-02)

| 묶음 | 놀이 |
|---|---|
| 모험 5 | 세계 한 솥 일주 · 솥담 원정 · 요리 낱말 맞추기 · 집들이 대작전 · 큰 솥 채우기 |
| 가볍게 7 · 손맛 10 · 모으고 합치기 7 | 고르기만 하는 놀이 · 움직임에 맞춰 누르는 놀이 · 합치고 터뜨리는 놀이 |
| 차분한 퍼즐 9 · 눈썰미와 기억 7 · 요리 퀴즈 9 | 생각하는 놀이 · 보고 외우는 놀이 · 레시피 사실을 쓰는 퀴즈 |

- 로그인 없이 한다. 로그인하면 기기 기록이 계정으로 옮겨지고, 탈퇴하면 함께 지워진다.
- 이번 주 상차림 · 요리 도감 · 내 최고 기록(기기) · 천천히 하기 · 10분 이어 하기 · 정답 없는 결과 공유.
- 콘솔 '놀이방': 요리 사실 두 사람 확인, 오늘의 놀이 날짜 정하기, 놀이 숨기기, 놀이별 수치, 오늘의 한 솥 두 버전 비교.
