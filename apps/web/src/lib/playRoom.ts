import { useEffect, useState } from "react";
import { getLocale } from "@sotdam/shared";
import { GAME_LOCALES, loadGameWords, type PlayStore } from "@sotdam/shared/games";
import { readJson, writeJson } from "./storage";

export const playStore: PlayStore = { get: readJson, set: writeJson };
export const PLAY_URL = "https://sotdam.vercel.app/play";
export const newId = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""));
export const isCalm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 놀이 글이 준비됐나: null = 불러오는 중, false = 이 언어에서는 아직 안 연다 */
export function useGameLocale(): string | null | false {
  const l = getLocale(), open = GAME_LOCALES.includes(l);
  const [got, setGot] = useState("ko"); // 글을 불러온 언어
  useEffect(() => { if (open) void loadGameWords(l).then(() => setGot(l), () => setGot(l)); }, [l, open]);
  return !open ? false : got === l ? l : null;
}
