import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

/** 기기 안 저장소. 토큰만 SecureStore, 나머지(설정·오프라인 데이터)는 AsyncStorage(JSON). */
export const keys = {
  prefs: "sotdam.prefs.v1",
  savedRecipes: "sotdam.saved.v1",
  savedIds: "sotdam.savedIds.v1",
  cookProgress: "sotdam.cookProgress.v1",
  shopping: "sotdam.shopping.v1",
  pantry: "sotdam.pantry.v1",
  cookedLog: "sotdam.cookedLog.v1",
  batchNotifs: "sotdam.batchNotifs.v1",
  user: "sotdam.user.v1",
  playGuest: "sotdam.playGuest.v1",
  playDays: "sotdam.playDays.v1",
  playRoom: "sotdam.playRoom.v1",
} as const;

const TOKEN_KEY = "sotdam.jwt";

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 공간 부족 등 — 화면 흐름은 막지 않는다.
  }
}

export async function removeKey(key: string) {
  await AsyncStorage.removeItem(key).catch(() => undefined);
}

export const tokenStore = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
  set: (t: string) => SecureStore.setItemAsync(TOKEN_KEY, t),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined),
};
