import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { FermentBatch } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { keys, readJson, writeJson } from "./storage";

/**
 * 로컬 알림만 쓴다: 요리 타이머(앱이 뒤에 있을 때), 발효 다음 할 일.
 * 요리 타이머는 앱이 앞에 있으면 화면 안 칩이 알려 주므로 배너를 띄우지 않는다.
 */
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const kind = (n.request.content.data as { kind?: string } | undefined)?.kind;
    const foregroundTimer = kind === "timer" && AppState.currentState === "active";
    return {
      shouldShowBanner: !foregroundTimer,
      shouldShowList: true,
      shouldPlaySound: !foregroundTimer,
      shouldSetBadge: false,
    };
  },
});

/** 권한을 새로 받으면 푸시 등록을 다시 시도(순환 import를 피하려고 주입). */
let onPermissionGranted: (() => void) | undefined;
export const setOnPermissionGranted = (f: () => void) => {
  onPermissionGranted = f;
};

let channelsReady = false;
async function ensureChannels() {
  if (channelsReady || Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("timers", {
    name: t("요리 타이머"),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
  });
  await Notifications.setNotificationChannelAsync("ferment", {
    name: t("발효 할 일"),
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  channelsReady = true;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    await ensureChannels();
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    if (!cur.canAskAgain) return false;
    const req = await Notifications.requestPermissionsAsync();
    if (req.granted) onPermissionGranted?.();
    return req.granted;
  } catch {
    return false;
  }
}

export async function scheduleTimer(label: string, seconds: number, recipeTitle: string): Promise<string | null> {
  if (!(await ensureNotificationPermission())) return null;
  try {
    return await Notifications.scheduleNotificationAsync({
      content: { title: t("{label} 끝났어요", { label }), body: t("{recipeTitle} — 앱으로 돌아와 다음 단계를 해요.", { recipeTitle }), data: { kind: "timer" }, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(seconds)), channelId: "timers" },
    });
  } catch {
    return null;
  }
}

export function cancelNotification(id: string | null | undefined) {
  if (id) Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
}

/** 발효 타임라인의 남은 할 일마다 알림을 건다. 같은 병은 다시 걸기 전에 지운다. */
export async function syncBatchNotifications(batches: FermentBatch[], askPermission = false) {
  const map = await readJson<Record<string, string[]>>(keys.batchNotifs, {});
  const granted = askPermission ? await ensureNotificationPermission() : (await Notifications.getPermissionsAsync()).granted;
  if (!granted) return;
  await ensureChannels();
  const now = Date.now();
  const next: Record<string, string[]> = {};
  for (const b of batches) {
    for (const id of map[String(b.id)] ?? []) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
    if (b.status !== "ACTIVE") continue;
    const ids: string[] = [];
    for (const item of b.timeline) {
      const at = new Date(item.at).getTime();
      if (item.done || !(at > now)) continue;
      try {
        ids.push(
          await Notifications.scheduleNotificationAsync({
            content: { title: t("{name} — 오늘 할 일", { name: b.name }), body: item.text, data: { kind: "batch", batchId: b.id } },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: "ferment" },
          }),
        );
      } catch {
        // 일정 등록 실패는 화면 흐름을 막지 않는다.
      }
    }
    // 사워도우 스타터: 다음 먹이 시간
    if (b.nextFeedAt && new Date(b.nextFeedAt).getTime() > now) {
      try {
        ids.push(
          await Notifications.scheduleNotificationAsync({
            content: { title: t("{name} — 먹이 줄 시간이에요", { name: b.name }), body: t("스타터에 가루와 물을 줘요."), data: { kind: "batch", batchId: b.id } },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(b.nextFeedAt), channelId: "ferment" },
          }),
        );
      } catch {
        // 무시
      }
    }
    next[String(b.id)] = ids;
  }
  // 목록에 없는(끝났거나 지워진) 병의 알림도 정리
  for (const [id, ids] of Object.entries(map)) {
    if (!batches.some((b) => String(b.id) === id)) for (const n of ids) await Notifications.cancelScheduledNotificationAsync(n).catch(() => undefined);
  }
  await writeJson(keys.batchNotifs, next);
}
