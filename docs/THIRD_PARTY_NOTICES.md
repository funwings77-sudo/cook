# 참고한 외부 디자인 시스템

## SEED Design (주식회사 당근마켓)
- 저장소: https://github.com/daangn/seed-design (참고한 커밋 f3bbe9f, 2026-12-12)
- 라이선스: Apache License 2.0 — Copyright 2025 주식회사 당근마켓
- 참고한 것(구조·수치 계단만): 토큰 3층 구조(단계 → 의미 → 부품), 간격·모서리·시간 계단과 이름 방식(x0_5…x16, t1…t14, d1…d6), 움직임 곡선 7개(easing·enter·exit·expressive·pressed-scale), 의미 색 이름 방식(bg/fg/stroke × 역할 × pressed·weak·solid), 버튼 종류·크기 체계, 눌렀을 때 줄어드는 반응, 그림자 3단.
- 가져오지 않은 것: 코드(패키지 설치·복사 없음), 색 값, 글꼴, 로고·회사 이름·캐릭터, '매너온도' 같은 서비스 고유 부품. SEED의 NOTICE가 밝힌 대로 당근의 브랜드 자원은 상표이며 솥담은 그것을 쓰지 않고, 당근과 관계가 있는 것처럼 보이게 하지 않는다.
- 솥담에서 이 구조를 옮긴 곳: `packages/shared/src/tokens.ts`(sd*), `apps/web/src/app/globals.css`(--sd-*), `apps/web/src/components/ui.tsx`(ActionButton), `apps/mobile/src/ui/theme.ts`(press). 규칙은 `docs/DESIGN.md` 13장.

Apache License 2.0 전문: https://www.apache.org/licenses/LICENSE-2.0

# 글꼴

## Pretendard (한국어 화면: 한글 · 영문 · 숫자)
- 길형진(orioncactus) · SIL Open Font License 1.1 · https://github.com/orioncactus/pretendard (npm `pretendard` 에서 받음)
- 쓰는 곳: 웹(`apps/web/src/app/fonts/`), 앱(`apps/mobile/assets/fonts/`, Medium · SemiBold). 글꼴 모양은 고치지 않는다.

## 언어별 웹 글꼴 (Google Fonts, next/font 로 빌드 때 받아 직접 싣는다)
- Roboto (Google · SIL OFL 1.1), Noto Sans JP · SC · TC (Google · SIL OFL 1.1), Kanit (Cadson Demak · SIL OFL 1.1), Hind (Indian Type Foundry · SIL OFL 1.1)
- 쓰는 곳: `apps/web/src/app/layout.tsx` · `globals.css` 의 `:lang()` 규칙(DESIGN §19.4). 글꼴 파일은 고치지 않는다.

SIL OFL 1.1 전문: https://openfontlicense.org/open-font-license-official-text/

## Flaticon UIcons (화면 아이콘)
- Icons by Flaticon UIcons(https://www.flaticon.com/uicons) · 출처 표기 조건. 웹 · 앱의 '사진·레시피 출처' 화면에 표기한다.
- 쓰는 곳: 웹은 SVG 경로(`packages/shared/src/iconPaths.ts`), 앱은 같은 경로로 만든 글꼴 `SotdamIcons`.

## 세계 지도 모양

- Natural Earth(https://www.naturalearthdata.com) — 퍼블릭 도메인. `apps/web/public/map/world.json` 과 `apps/mobile/assets/map/` 은 이 자료를 줄이고 다시 그린 것이다. 국경 표시는 정치적 입장을 뜻하지 않는다.

## 홈 머리 글꼴과 그림

- **Noto Serif KR** (`HeroSerif`, 쓰는 글자만 담음) — SIL Open Font License 1.1, https://github.com/notofonts/noto-cjk
- **Nanum Pen Script** (`HeroPen`, 쓰는 글자만 담고 이름을 바꿈) — Copyright (c) 2010, NHN Corporation, SIL Open Font License 1.1
- **그릇 사진** (`bowl.webp`) — "Smokey Millet Super Grain Bowl With Crispy Tofu", Simmer + Sauce, CC BY 3.0. 그릇만 오려 내고 색을 고침. https://commons.wikimedia.org/wiki/File:Smokey_Millet_Super_Grain_Bowl_With_Crispy_Tofu.jpg
