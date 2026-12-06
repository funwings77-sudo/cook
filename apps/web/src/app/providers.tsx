"use client";

import { useEffect } from "react";
import { AuthProvider } from "@/lib/auth";
import { readSettings } from "@/lib/storage";
import { useStorageTick } from "@/lib/hooks";
import { LocaleGate } from "@/lib/locale";

function TextScale() {
  const tick = useStorageTick();
  useEffect(() => {
    document.documentElement.style.setProperty("--text-scale", String(readSettings().textScale));
  }, [tick]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return <AuthProvider><TextScale /><LocaleGate>{children}</LocaleGate></AuthProvider>;
}
