"use client";
import { createContext, useContext } from "react";
import type { StudioSettings } from "@sotdam/shared";

export type StudioCtx = {
  kind: "INDIVIDUAL" | "BUSINESS";
  settings: StudioSettings | undefined;
  settingsError: string | undefined;
  setSettings: (s: StudioSettings) => void;
};
export const StudioContext = createContext<StudioCtx | null>(null);
export function useStudio(): StudioCtx {
  const c = useContext(StudioContext);
  if (!c) throw new Error("StudioContext가 필요해요");
  return c;
}
