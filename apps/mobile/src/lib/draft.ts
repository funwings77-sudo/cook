import type { ImportResult } from "@sotdam/shared";

/** 가져오기 결과 → 편집 화면으로 넘기는 한 번짜리 상자(라우트 파라미터로 넘기기엔 크다). */
let pending: ImportResult | null = null;
export const setPendingImport = (r: ImportResult | null) => {
  pending = r;
};
export const takePendingImport = (): ImportResult | null => {
  const r = pending;
  pending = null;
  return r;
};
