"use client";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "./api";

export type Loaded<T> = {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  reload: () => void;
  setData: (updater: T | ((prev: T | undefined) => T)) => void;
};

/** 화면 데이터 불러오기: 로딩·오류·다시 시도를 한 곳에서. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = [], enabled = true): Loaded<T> {
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    let alive = true;
    setLoading(true);
    setError(undefined);
    fn()
      .then((d) => { if (alive) { setDataState(d); setLoading(false); } })
      .catch((e) => { if (alive) { setError(errorMessage(e)); setLoading(false); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, enabled]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((u: T | ((prev: T | undefined) => T)) => {
    setDataState((prev) => (typeof u === "function" ? (u as (p: T | undefined) => T)(prev) : u));
  }, []);
  return { data, error, loading, reload, setData };
}
