"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import { useStorageTick } from "./hooks";
import { readSavedIds, readToken, writeSavedIds } from "./storage";

/** 이 기기가 기억하는 찜 번호를 서버 목록에 맞춘다(로그인할 때 · 앱을 열 때). 받는 동안 찜을 눌렀거나 계정이 바뀌었으면 덮어쓰지 않는다. */
export async function syncSavedIds() {
  const token = readToken();
  const before = JSON.stringify(readSavedIds());
  const ids = (await api.recipes.saved()).map((r) => r.id);
  if (readToken() === token && JSON.stringify(readSavedIds()) === before) writeSavedIds(ids);
}

/** 찜 상태. 다른 카드 · 다른 탭에서 바뀌어도 따라간다. */
export function useSavedState(id: number) {
  const tick = useStorageTick();
  const [saved, setSaved] = useState(false);
  useEffect(() => setSaved(readSavedIds().includes(id)), [id, tick]);
  return [saved, setSaved] as const;
}

/** 서버가 저장 · 해제를 마친 뒤 이 기기의 기록에 반영한다. */
export function markSaved(id: number, on: boolean) {
  const ids = readSavedIds().filter((x) => x !== id);
  writeSavedIds(on ? [...ids, id] : ids);
}
