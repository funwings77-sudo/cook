/**
 * 처음 HTML에 내용(요리 이름 · 가격)이 들어가게 서버에서 미리 받아 두는 첫 응답.
 * 한국어 화면에서만 쓴다 — 서버는 화면 언어를 바꿀 수 없어(lib/serverLocale.ts) 다른 언어는 지금처럼 브라우저가 받는다.
 * 같은 응답은 1분 동안 다시 쓰고, 실패하거나 늦으면 undefined(화면이 스스로 받는다).
 */
import { serverLocale } from "./serverLocale";

const TTL = 60_000, WAIT = 1500;
const seen = new Map<string, { at: number; data: unknown }>();

export async function serverFirst<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
  if ((await serverLocale()) !== "ko") return undefined;
  const hit = seen.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data as T;
  try {
    const job = fn().then((data) => { seen.set(key, { at: Date.now(), data }); return data; });
    job.catch(() => undefined);
    return await Promise.race([job, new Promise<undefined>((r) => setTimeout(() => r(undefined), WAIT))]);
  } catch { return undefined; }
}
