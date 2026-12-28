"use client";

import { useEffect } from "react";
import { LoginGate } from "@/components/LoginGate";
import { AuthProvider } from "@/lib/auth";
import { readSettings } from "@/lib/storage";
import { useStorageTick } from "@/lib/hooks";
import { LocaleGate } from "@/lib/locale";
import { useHorizontalScroll } from "@/lib/hscroll";

function TextScale() {
  const tick = useStorageTick();
  useEffect(() => {
    document.documentElement.style.setProperty("--text-scale", String(readSettings().textScale));
  }, [tick]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  useHorizontalScroll();
  return <AuthProvider><TextScale /><LoginGate /><LocaleGate>{children}</LocaleGate></AuthProvider>;
}
