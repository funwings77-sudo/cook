import { Platform } from "react-native";

/** API 주소: 환경변수가 없으면 에뮬레이터/시뮬레이터에서 호스트 PC를 가리킨다. */
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "android" ? "http://10.0.2.2:8080/api/v1" : "http://localhost:8080/api/v1");

export const RC_KEY: string | undefined =
  (Platform.OS === "ios" ? process.env.EXPO_PUBLIC_RC_IOS_KEY : process.env.EXPO_PUBLIC_RC_ANDROID_KEY) || undefined;

/** 스토어 구독 관리 화면(앱 밖 결제 링크가 아니라 스토어 자체 관리 화면). */
export const STORE_SUBSCRIPTIONS_URL =
  Platform.OS === "ios"
    ? "https://apps.apple.com/account/subscriptions"
    : "https://play.google.com/store/account/subscriptions?package=com.sotdam.app";
