"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AsyncState<T> { data: T | undefined; error: unknown; loading: boolean; reload: () => void }

/** 화면을 오갈 때 같은 데이터를 다시 기다리지 않게 마지막 응답을 기억해 둔다(탭을 닫으면 사라짐) */
const lastData = new Map<string, unknown>();

/**
 * 간단한 데이터 불러오기 훅. enabled=false면 부르지 않는다. cacheKey 를 주면 전에 받은 응답을 곧바로 보여 주고(뼈대 없이)
 * 뒤에서 새로 받아 바꾼다(stale-while-revalidate). initial = 서버가 미리 그려 둔 첫 응답(처음 HTML에 내용이 들어가게).
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], enabled = true, cacheKey?: string, initial?: T): AsyncState<T> {
  const cached = cacheKey !== undefined && lastData.has(cacheKey) ? (lastData.get(cacheKey) as T) : initial;
  const [data, setData] = useState<T | undefined>(cached);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(enabled && cached === undefined);
  const firstRef = useRef(initial !== undefined);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const keyRef = useRef(cacheKey);
  keyRef.current = cacheKey;

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    let alive = true;
    const key = keyRef.current;
    const seeded = firstRef.current; // 서버가 준 첫 응답은 첫 요청에서만 쓴다(조건이 바뀌면 다시 기다린다)
    firstRef.current = false;
    const hit = seeded || (key !== undefined && lastData.has(key));
    if (key !== undefined && lastData.has(key)) { setData(lastData.get(key) as T); setLoading(false); } else setLoading(!seeded);
    setError(null);
    fnRef.current().then(
      (d) => { if (key !== undefined) lastData.set(key, d); if (alive) { setData(d); setLoading(false); } },
      (e) => { if (alive) { if (!hit) setError(e); setLoading(false); } },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled, tick, cacheKey]);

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
