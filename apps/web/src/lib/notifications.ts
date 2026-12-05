"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

const EVENT = "sotdam-notifications";

/** 알림을 읽었을 때 종 숫자를 다시 받게 알린다. */
export function notifyUnreadChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** 안 읽은 알림 수. 로그인했을 때만, 1분마다·창으로 돌아올 때·읽었을 때 다시 받는다. 서버가 아직 없으면 0. */
export function useUnreadCount(enabled: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) { setCount(0); return; }
    let alive = true;
    const load = () => { api.notifications.unread().then((r) => { if (alive) setCount(r?.count ?? 0); }, () => undefined); };
    load();
    const iv = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener(EVENT, load);
    return () => { alive = false; clearInterval(iv); document.removeEventListener("visibilitychange", onVis); window.removeEventListener(EVENT, load); };
  }, [enabled]);
  return count;
}
