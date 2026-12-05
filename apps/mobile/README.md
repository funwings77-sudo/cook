# 솥담 앱 (iOS · Android)

Expo SDK 58 · expo-router · TypeScript. 공용 코드는 `../../packages/shared`(file: 링크)를 Metro가 그대로 번들합니다.

## 빠르게 실행

```bash
cd apps/mobile
npm install
cp .env.example .env        # 필요한 값만 채우기(비워 두면 에뮬레이터 기본 주소)
npx expo start              # Expo Go로도 대부분 화면 확인 가능
```

Expo Go에서는 **인앱결제(RevenueCat), 음성 명령, 원격 푸시**가 동작하지 않습니다(화면은 자연스럽게 숨김·"준비 중" 처리). 이 기능들은 개발 빌드가 필요합니다.

## 개발 빌드 (EAS)

```bash
npm i -g eas-cli            # 또는 npx eas-cli@latest
eas login
eas init                    # 프로젝트 ID 발급 → 아래 env로 넣기
eas env:create --name EXPO_PUBLIC_EAS_PROJECT_ID --value <프로젝트ID> --environment development --environment preview --environment production
# 선택: RevenueCat 키
eas env:create --name EXPO_PUBLIC_RC_IOS_KEY --value <appl_...> --environment development
eas env:create --name EXPO_PUBLIC_RC_ANDROID_KEY --value <goog_...> --environment development

eas build --profile development --platform android   # APK, 기기에 바로 설치
eas build --profile development --platform ios       # 기기용(처음엔 기기 등록: eas device:create)
eas build --profile development-simulator --platform ios   # iOS 시뮬레이터용
```

설치 후 `npx expo start --dev-client`로 연결합니다. 로컬에서 바로 만들려면(Xcode·Android SDK 필요) `npx expo run:android` / `npx expo run:ios`.

- 번들 ID: iOS `com.sotdam.app`, Android `com.sotdam.app`, 딥링크 스킴 `sotdam://`
- 권한(모두 한국어 설명): 알림, 카메라·사진(완성 사진), 마이크·음성 인식(요리 모드 음성 명령, 켤 때만)
- 푸시: 로그인 + 알림 권한 + 실제 기기 + `extra.eas.projectId`가 있을 때만 Expo 푸시 토큰을 서버(`/me/devices`)에 등록
- 결제: 디지털 상품(구독·레시피·클래스·응원)은 스토어 인앱결제만. 실물 상품·체험은 웹 결제 창 → `sotdam://checkout-result`로 복귀

## 확인 명령

```bash
npm run typecheck
npx expo-doctor
npx expo export --platform android && npx expo export --platform ios && rm -rf dist
```
