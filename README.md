# cook — 솥담 SOTDAM (임시 이름)

세계 요리·베이킹·발효 레시피 플랫폼. 사용자 웹 · iOS/Android 앱 · 크리에이터/사업자 스튜디오 · 슈퍼 마스터 콘솔 · 정산 API.

| 폴더 | 무엇 | 기술 |
|---|---|---|
| `apps/api` | 핵심 API · 결제 · 정산 · 원장 | Spring Boot 4.2 · Java 25 · JPA · Flyway · H2(개발)/PostgreSQL |
| `apps/web` | 사용자 웹 (SEO, 웹 결제) | Next.js 16 · React 19 · Tailwind 4 |
| `apps/mobile` | 사용자 앱 iOS·Android | Expo SDK 58 · React Native · expo-router · RevenueCat |
| `apps/console` | 스튜디오(크리에이터·사업자) + 슈퍼 마스터 | Next.js 16 |
| `packages/shared` | 타입 · API 클라이언트 · 디자인 토큰 · 계산기 | TypeScript |
| `docs/` | `API.md` 계약 · `DESIGN.md` · `REVENUE_MODEL.md` · `LEGAL_GUARDRAILS.md` |

## 기능 (v3)
분석서 앱들의 강점 기능을 모두 옮겼습니다. 앱별 대응표·한도·B2B 가격은 `docs/FEATURES.md`, 엔드포인트는 `docs/API.md` "v3 엔드포인트 요약".

- **찾기·배우기**: 제외 재료·식이(채식·비건·키토)·알레르기 19종·1인분 재료비·인원 필터, 다국어 재료 사전(손질·보관·대체·영양·제철), 판매자 100g당 가격 비교, 24절기 제철 피드, 주간·월간 랭킹, 기법 가이드, 숏폼
- **내 부엌**: 장보기(레시피에서 자동 추가·냉장고 재료 빼기), 레시피 박스·메모, 주간 식단 제안(밥+국+반찬), 링크·글·사진으로 내 레시피 가져오기(비공개), AI 재료 레시피·대체 재료·발효 도우미(키 없으면 규칙 엔진)
- **함께**: 공개 조리 인증·후기, Q&A 게시판, 구독 회원 전문가 상담(48시간), 팔로우·피드, 신고 처리
- **발효·제빵**: 베이커스 %·수화율·DDT·발효 시간, ABV·비중계 보정, 영양제 일정·1/3 당 분해, 막걸리 덧술·김치 염도 계산기, 배치 그래프·pH·스타터 급여 알림
- **배움·B2B**: 강의 진도·과제 채점·수료 확인서(공인 자격 아님), 채용 공고·이용권, 팀 이용권(직원 교육), 데이터 API(`/partner/v1`), 광고 캠페인 성과 리포트(ROAS), 판매자 상품 정보 도구

## 실행 (개발)

필요: Node 22+, JDK 25(Temurin). 앱마다 따로 `npm install` 합니다(루트 워크스페이스 없음).

```bash
# 1) API — http://localhost:8080 (H2 메모리 DB + 시드 데이터 자동 생성)
cd apps/api && ./mvnw spring-boot:run          # Windows: mvnw.cmd spring-boot:run

# 2) 사용자 웹 — http://localhost:3000
cd apps/web && npm install && npm run dev

# 3) 콘솔 — http://localhost:3001 (로그인 화면의 시드 계정 버튼으로 바로 들어가기)
cd apps/console && npm install && npm run dev

# 4) 앱 — Expo Go 또는 개발 빌드
cd apps/mobile && npm install && npx expo start
```

시드 계정(비밀번호 모두 `sotdam1234!`, 개발 전용):
`user@sotdam.dev`(PLUS·성인) · `free@sotdam.dev`(무료·미성년 취급) · `creator@sotdam.dev`(개인 크리에이터) · `baker@sotdam.dev` · `business@sotdam.dev`(양조장·판매자·광고주) · `master@sotdam.dev`(슈퍼 마스터)

시연 순서: 마스터로 콘솔 로그인 → **정산** → 지난달 마감 → 정산서·원장(불균형 0원) 확인 → 크리에이터로 로그인해 정산서 확인.

## 테스트

```bash
cd apps/api && ./mvnw test                     # 돈 규칙 단위 테스트 + 실제 HTTP 흐름 테스트
cd packages/shared && npm test                 # 계산기
cd apps/web && npx tsc --noEmit                # 웹·콘솔·앱 모두 타입 검사
```

## PostgreSQL로 실행

```bash
docker compose -f infra/docker-compose.yml up -d
cd apps/api && SPRING_PROFILES_ACTIVE=postgres ./mvnw spring-boot:run
```

## 운영 전 바꿔야 할 값
`SOTDAM_JWT_SECRET`, 웹훅 비밀값(RevenueCat·PG), `sotdam.billing.instant-web-checkout=false`(실제 PG 연결), `sotdam.seed.enabled=false`, 앱의 `EXPO_PUBLIC_*` 키. 자세한 내용은 `docs/LEGAL_GUARDRAILS.md`.

## 결제·스토어·푸시 연결 (키만 넣으면 동작)

키가 없으면 **DEV 모드**로 동작합니다: 웹 결제 페이지에 '테스트 결제(실제로 청구되지 않아요)' 버튼이 나오고, 앱 단품 구매는 확인 없이 승인됩니다(개발 전용).

| 연결 | API 환경변수 | 앱·웹 환경변수 |
|---|---|---|
| 토스페이먼츠(웹 결제·웹 구독 자동결제) | `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY` (테스트 키 `test_ck_…`/`test_sk_…`로 먼저 확인) | — (클라이언트 키는 서버가 결제 의도에 담아 줌) |
| 토스 웹훅 | 토스 개발자센터에 `https://{API}/api/v1/billing/webhooks/toss` 등록 | — |
| RevenueCat(앱 구독·단품) | `REVENUECAT_SECRET_KEY`(sk_), `SOTDAM_RC_WEBHOOK_SECRET`, 운영은 `SOTDAM_RC_TRUST_DEV=false` | `EXPO_PUBLIC_RC_IOS_KEY`, `EXPO_PUBLIC_RC_ANDROID_KEY` |
| 스토어 상품 | App Store Connect·Play Console에 `sotdam_{plan}_{monthly\|yearly}`와 가격 단계별 `sotdam_{recipe\|class\|tip}_{원}` 등록 (`GET /billing/store-products` 목록 참고) | — |
| Expo 푸시 | `SOTDAM_EXPO_PUSH=true`, (선택) `EXPO_ACCESS_TOKEN` | `EXPO_PUBLIC_EAS_PROJECT_ID` |
| 파일 저장 | `SOTDAM_UPLOAD_DIR`, `SOTDAM_FILES_URL` (운영은 S3·R2 + CDN으로 교체 권장) | — |
| 웹 주소 | `SOTDAM_WEB_URL` (결제 페이지·돌아올 주소) | 콘솔 `NEXT_PUBLIC_WEB_URL` |

### 실기기 테스트(EAS 개발 빌드)
EAS 로그인은 본인 계정이 필요합니다. 프롬프트에 `! npx eas-cli login` 을 입력해 로그인한 뒤:
```bash
cd apps/mobile
npx eas-cli init                       # 프로젝트 id 발급 → EXPO_PUBLIC_EAS_PROJECT_ID 에 넣기
npx eas-cli build --profile development --platform android   # 또는 ios
npx expo start --dev-client
```
인앱결제·푸시·음성 명령·강의 영상은 Expo Go에서는 동작하지 않고 개발 빌드에서만 확인할 수 있습니다. 자세한 내용은 `apps/mobile/README.md`.
