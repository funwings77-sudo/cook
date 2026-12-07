import type { AppLocale } from "@sotdam/shared";
import { keys } from "./storage";
import { createPersistedStore, useStore } from "./store";

export type TextScale = 1 | 1.15 | 1.3;
export type Prefs = {
  onboarded: boolean;
  coachSeen: boolean;
  avoidIngredients: string[];
  unit: "HOUSEHOLD" | "METRIC";
  textScale: TextScale;
  guardian: boolean; // 보호자 모드: 위험 단계에서 "어른이 옆에 있나요?"
  autoRead?: boolean; // 요리 모드: 단계가 바뀌면 소리 내어 읽기
  cookVoiceLang?: "ui" | "home"; // 요리 모드 읽는 언어: 화면 언어 · 요리 나라 말
  locale?: AppLocale; // 화면 언어(없으면 기기 언어에서 고른다)
};

export const prefsStore = createPersistedStore<Prefs>(keys.prefs, {
  onboarded: false,
  coachSeen: false,
  avoidIngredients: [],
  unit: "HOUSEHOLD",
  textScale: 1,
  guardian: false,
});

export const usePrefs = <S,>(select: (p: Prefs) => S) => useStore(prefsStore, select);
export const setPrefs = (patch: Partial<Prefs>) => prefsStore.set((p) => ({ ...p, ...patch }));
