import { useSyncExternalStore } from "react";
import { readJson, writeJson } from "./storage";

/**
 * 아주 작은 영속 스토어(구독형). 화면은 필요한 조각만 골라 쓰므로
 * 큰 Context 하나로 앱 전체가 다시 그려지는 일을 막는다.
 */
export function createPersistedStore<T>(key: string, initial: T) {
  let state = initial;
  let hydrated = false;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  return {
    get: () => state,
    isHydrated: () => hydrated,
    async hydrate() {
      if (hydrated) return state;
      const stored = await readJson<T>(key, initial);
      state = Array.isArray(initial) ? stored : ({ ...initial, ...stored } as T);
      hydrated = true;
      emit();
      return state;
    },
    set(next: T | ((prev: T) => T)) {
      state = typeof next === "function" ? (next as (p: T) => T)(state) : next;
      emit();
      void writeJson(key, state);
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export type PersistedStore<T> = ReturnType<typeof createPersistedStore<T>>;

export function useStore<T, S>(store: PersistedStore<T>, select: (s: T) => S): S {
  return useSyncExternalStore(store.subscribe, () => select(store.get()), () => select(store.get()));
}
