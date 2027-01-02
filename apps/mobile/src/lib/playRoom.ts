import { useEffect, useState } from "react";
import { getLocale, t, type PlayEvent } from "@sotdam/shared";
import { GAME_LOCALES, loadGameWords, PLAY_KEYS, sendDone, type PlayStore } from "@sotdam/shared/games";
import { api } from "./api";
import { keys, readJson, writeJson } from "./storage";

/** 놀이 기억(기기 안). 놀이 엔진은 바로 읽히는 저장소를 쓰므로 한 번 읽어 두고, 바뀔 때마다 저장한다 */
const mem = new Map<string, unknown>();
let loading: Promise<void> | null = null;
export const loadPlayStore = () => (loading ??= readJson<Record<string, unknown>>(keys.playRoom, {}).then((all) => { for (const k of PLAY_KEYS) if (k in all) mem.set(k, all[k]); }));
export const playStore: PlayStore = {
  get: <T,>(k: string, f: T) => (mem.has(k) ? (mem.get(k) as T) : f),
  // 엔진이 들고 있는 값을 나중에 바꿔도 저장한 것은 그대로이게 베껴 둔다
  set: (k, v) => { mem.set(k, JSON.parse(JSON.stringify(v ?? null))); void writeJson(keys.playRoom, Object.fromEntries(mem)); },
};
export const PLAY_URL = "https://sotdam.vercel.app/play";
export const tellPlay = (game: string, e: PlayEvent, id?: string) => void api.play.event(game, e, id).catch(() => undefined);
/** 못 보낸 판이 있으면 다시 보낸다 */
export const flushPlay = () => void loadPlayStore().then(() => sendDone(playStore, api.play.finish));

/** 놀이 글이 준비됐나: null = 불러오는 중, false = 이 언어에서는 아직 안 연다 */
export function useGameLocale(): string | null | false {
  const l = getLocale(), open = GAME_LOCALES.includes(l);
  const [got, setGot] = useState("ko"); // 글을 불러온 언어
  useEffect(() => { if (open) void loadGameWords(l).then(() => setGot(l), () => setGot(l)); }, [l, open]);
  return !open ? false : got === l ? l : null;
}
export const usePlayStore = () => { const [ok, set] = useState(false); useEffect(() => { void loadPlayStore().then(() => set(true)); }, []); return ok; };
export const timeText = (m: number) => { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? t("{h}시간 {m}분", { h, m: r }) : t("{h}시간", { h })) : t("{n}분", { n: m }); };
