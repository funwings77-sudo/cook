import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { getLocale, onLocaleChange } from "@sotdam/shared";
import { api } from "./api";
import { readJson, removeKey, writeJson } from "./storage";

const KEY = "sotdam.pushToken.v1";

/** EAS 프로젝트 ID(app.config → extra.eas.projectId). 없으면 푸시를 건너뛴다. */
function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
}

/** 푸시를 쓸 수 있는 환경인가: 실제 기기 + 개발/스토어 빌드(Expo Go 아님) + 프로젝트 ID. */
export function pushSupported(): boolean {
  if (!Device.isDevice) return false;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false;
  return !!projectId();
}

/**
 * 로그인 뒤(그리고 알림 권한이 이미 있을 때) Expo 푸시 토큰을 받아 서버에 등록한다.
 * 권한을 새로 묻지는 않는다 — 타이머·발효 알림을 켤 때 권한을 받으면 그때 다시 부른다.
 */
export async function registerPush(): Promise<void> {
  try {
    if (!pushSupported()) return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId()! });
    if (!token) return;
    await api.devices.register({ token, platform: Platform.OS === "ios" ? "IOS" : "ANDROID", provider: "EXPO", locale: getLocale() });
    await writeJson(KEY, token);
  } catch {
    // 시뮬레이터·네트워크 문제 등 — 앱 흐름은 막지 않는다.
  }
}

// 화면 언어를 바꾸면 기기의 언어도 다시 알린다(서버가 푸시를 그 말로 보내도록). 등록한 토큰이 있을 때만
onLocaleChange(() => {
  readJson<string | null>(KEY, null)
    .then((token) => (token ? registerPush() : undefined))
    .catch(() => undefined);
});

/** 로그아웃 전에 호출(아직 토큰이 있을 때). */
export async function unregisterPush(): Promise<void> {
  const token = await readJson<string | null>(KEY, null);
  if (!token) return;
  await api.devices.unregister(token).catch(() => undefined);
  await removeKey(KEY);
}
