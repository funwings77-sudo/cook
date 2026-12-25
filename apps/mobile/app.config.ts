import type { ExpoConfig, ConfigContext } from "expo/config";

/**
 * 솥담 앱 설정. 환경변수:
 * - EXPO_PUBLIC_API_URL (없으면 Android 에뮬레이터 10.0.2.2, iOS localhost)
 * - EXPO_PUBLIC_RC_IOS_KEY / EXPO_PUBLIC_RC_ANDROID_KEY (RevenueCat 공개 키, 없으면 결제 준비 중 표시)
 * - EXPO_PUBLIC_EAS_PROJECT_ID 또는 EAS_PROJECT_ID (eas init 후 받은 프로젝트 ID — 푸시 토큰에 필요)
 * - EXPO_OWNER (선택, EAS 계정/조직 이름)
 */
// EAS 프로젝트(expo.dev · 2026-12-06 eas init). 환경 변수가 있으면 그것을 쓴다
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || process.env.EAS_PROJECT_ID || "df620b17-2641-47fa-bed7-1c36bdf54f27";
const MIC = "요리 모드에서 \"다음\", \"타이머\" 같은 말을 알아들을 때만 마이크를 써요.";
const SPEECH = "요리 모드에서 손을 쓰지 않고 말로 다음 단계로 넘어갈 수 있게 음성을 글자로 바꿔요.";
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "솥담",
  slug: "sotdam",
  scheme: "sotdam",
  version: "1.0.0",
  ...(process.env.EXPO_OWNER ? { owner: process.env.EXPO_OWNER } : {}),
  runtimeVersion: { policy: "appVersion" },
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#ffffff",
  ios: {
    bundleIdentifier: "com.sotdam.app",
    supportsTablet: true,
    infoPlist: {
      NSCameraUsageDescription: "완성한 요리 사진을 남길 때만 카메라를 써요.",
      NSPhotoLibraryUsageDescription: "완성한 요리 사진을 고를 때만 사진첩을 열어요.",
      NSMicrophoneUsageDescription: MIC,
      NSSpeechRecognitionUsageDescription: SPEECH,
      ITSAppUsesNonExemptEncryption: false,
      // 권한 안내를 기기 언어로(locales/*.json → InfoPlist.strings). 없으면 위 한국어가 기본
      CFBundleAllowMixedLocalizations: true,
    },
  },
  // 권한 안내 글(iOS)의 언어별 번역 — 화면 언어 12개(중국어는 간체 zh-Hans). 고칠 때는 위 한국어 글과 같이 고친다
  locales: {
    ko: "./locales/ko.json",
    en: "./locales/en.json",
    ja: "./locales/ja.json",
    "zh-Hans": "./locales/zh-Hans.json",
    es: "./locales/es.json",
    fr: "./locales/fr.json",
    it: "./locales/it.json",
    de: "./locales/de.json",
    pt: "./locales/pt.json",
    ru: "./locales/ru.json",
    tr: "./locales/tr.json",
    th: "./locales/th.json",
    "zh-Hant": "./locales/zh-Hant.json",
    hi: "./locales/hi.json",
    fil: "./locales/fil.json",
  },
  android: {
    package: "com.sotdam.app",
    adaptiveIcon: {
      backgroundColor: "#1f3a2e",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    permissions: ["android.permission.POST_NOTIFICATIONS", "android.permission.CAMERA", "android.permission.RECORD_AUDIO"],
    blockedPermissions: [
      "android.permission.ACCESS_FINE_LOCATION",
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.READ_CONTACTS",
    ],
  },
  web: { favicon: "./assets/favicon.png" },
  plugins: [
    "expo-router",
    "expo-image",
    "expo-secure-store",
    "expo-font",
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 160, backgroundColor: "#ffffff", dark: { backgroundColor: "#ffffff" } }],
    ["expo-notifications", { color: "#1f3a2e", defaultChannel: "timers" }],
    [
      "expo-image-picker",
      {
        cameraPermission: "요리 사진을 찍거나 상품 바코드를 읽을 때만 카메라를 써요.",
        photosPermission: "완성한 요리 사진을 고를 때만 사진첩을 열어요.",
        microphonePermission: MIC,
      },
    ],
    // 음성 명령(개발 빌드 전용). 이미지 피커도 같은 마이크 설명을 써서 RECORD_AUDIO를 막지 않게 한다.
    ["expo-speech-recognition", { microphonePermission: MIC, speechRecognitionPermission: SPEECH }],
    ["expo-video", { supportsBackgroundPlayback: false, supportsPictureInPicture: false }],
    "expo-web-browser",
    // 바코드 읽기. 이미지 피커와 같은 카메라 설명을 쓴다(마이크는 쓰지 않음).
    ["expo-camera", { cameraPermission: "요리 사진을 찍거나 상품 바코드를 읽을 때만 카메라를 써요.", recordAudioAndroid: false }],
    // 시험용 APK(PC 서버 http://)에서만 평문 통신 허용 — 출시용(https)에는 영향 없음
    "./plugins/withLanCleartext",
  ],
  experiments: { typedRoutes: true },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    eas: projectId ? { projectId } : {},
  },
});
