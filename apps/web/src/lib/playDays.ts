import { intlLocale } from "@sotdam/shared";

/** 요일 한 글자(날짜는 이미 한국 날짜라 UTC 로 읽는다) */
export const weekdayShort = (d: string) => new Intl.DateTimeFormat(intlLocale(), { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
export const weekRange = (a: string, b: string) => { const f = new Intl.DateTimeFormat(intlLocale(), { month: "short", day: "numeric", timeZone: "UTC" }), x = (d: string) => f.format(new Date(`${d}T00:00:00Z`)); return `${x(a)} ~ ${x(b)}`; };
