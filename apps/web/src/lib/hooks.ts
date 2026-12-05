"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AsyncState<T> { data: T | undefined; error: unknown; loading: boolean; reload: () => void }

/** 간단한 데이터 불러오기 훅. enabled=false면 부르지 않는다. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], enabled = true): AsyncState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(enabled);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    let alive = true;
    setLoading(true); setError(null);
    fnRef.current().then(
      (d) => { if (alive) { setData(d); setLoading(false); } },
      (e) => { if (alive) { setError(e); setLoading(false); } },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

/** localStorage 변경을 구독한다(같은 탭 + 다른 탭). */
export function useStorageTick(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const on = () => setN((x) => x + 1);
    window.addEventListener("sotdam-storage", on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener("sotdam-storage", on); window.removeEventListener("storage", on); };
  }, []);
  return n;
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
