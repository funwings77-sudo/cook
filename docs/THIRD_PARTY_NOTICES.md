# 참고한 외부 디자인 시스템

## SEED Design (주식회사 당근마켓)
- 저장소: https://github.com/daangn/seed-design (참고한 커밋 f3bbe9f, 2026-12-12)
- 라이선스: Apache License 2.0 — Copyright 2025 주식회사 당근마켓
- 참고한 것(구조·수치 계단만): 토큰 3층 구조(단계 → 의미 → 부품), 간격·모서리·시간 계단과 이름 방식(x0_5…x16, t1…t14, d1…d6), 움직임 곡선 7개(easing·enter·exit·expressive·pressed-scale), 의미 색 이름 방식(bg/fg/stroke × 역할 × pressed·weak·solid), 버튼 종류·크기 체계, 눌렀을 때 줄어드는 반응, 그림자 3단.
- 가져오지 않은 것: 코드(패키지 설치·복사 없음), 색 값, 글꼴, 로고·회사 이름·캐릭터, '매너온도' 같은 서비스 고유 부품. SEED의 NOTICE가 밝힌 대로 당근의 브랜드 자원은 상표이며 솥담은 그것을 쓰지 않고, 당근과 관계가 있는 것처럼 보이게 하지 않는다.
- 솥담에서 이 구조를 옮긴 곳: `packages/shared/src/tokens.ts`(sd*), `apps/web/src/app/globals.css`(--sd-*), `apps/web/src/components/ui.tsx`(ActionButton), `apps/mobile/src/ui/theme.ts`(press). 규칙은 `docs/DESIGN.md` 13장.

Apache License 2.0 전문: https://www.apache.org/licenses/LICENSE-2.0

# 글꼴

## Pretendard
- 저장소: https://github.com/orioncactus/pretendard (npm `pretendard@1.3.9`)
- 라이선스: SIL Open Font License 1.1 — Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name Pretendard
- 쓰는 곳: 웹(가변 글꼴 dynamic-subset, `apps/web/src/app/layout.tsx`), 앱(정적 OTF 4벌, `apps/mobile/src/app/_layout.tsx`). 글꼴 파일은 고치지 않고 그대로 싣는다(이름 'Pretendard' 를 단 수정본을 배포하지 않음).

## 언어별 웹 글꼴 (Google Fonts, next/font 로 빌드 때 받아 직접 싣는다)
- Roboto (Google · SIL OFL 1.1), Noto Sans JP · SC · TC (Google · SIL OFL 1.1), Kanit (Cadson Demak · SIL OFL 1.1), Hind (Indian Type Foundry · SIL OFL 1.1)
- 쓰는 곳: `apps/web/src/app/layout.tsx` · `globals.css` 의 `:lang()` 규칙(DESIGN §19.4). 글꼴 파일은 고치지 않는다.

SIL OFL 1.1 전문: https://openfontlicense.org/open-font-license-official-text/
