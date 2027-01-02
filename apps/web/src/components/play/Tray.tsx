"use client";

import { t, type PlayTray } from "@sotdam/shared";
import { weekdayShort } from "@/lib/playDays";

/** 이번 주 상차림: 놀이한 날 그릇 하나, 나온 요리를 그날 만들었으면 음식이 담긴 그릇. 쉬어도 사라지지 않는다 */
export function Tray({ tray, title }: { tray: PlayTray; title?: string }) {
  return (
    <section aria-label={title ?? t("이번 주 상차림")}>
      <p className="flex items-baseline justify-between gap-2"><span className="text-[17px] font-bold">{title ?? t("이번 주 상차림")}</span><span className="text-[14px] text-muted">{t("그릇 {n}개", { n: tray.count })}</span></p>
      <ol className="mt-2 grid grid-cols-7 gap-1 rounded-[18px] border-b-[6px] border-[#6d4319] bg-[#8a5a2b] p-2">
        {tray.days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1">
            <span role="img" aria-label={`${weekdayShort(d.date)}: ${d.filled ? t("만들어 먹은 날") : d.played ? t("놀이한 날") : t("빈자리")}`} className="block aspect-square w-full">
              <Bowl kind={d.filled ? 2 : d.played ? 1 : 0} />
            </span>
            <span aria-hidden className="text-[14px] font-bold text-white">{weekdayShort(d.date)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
function Bowl({ kind }: { kind: 0 | 1 | 2 }) {
  if (!kind) return <svg viewBox="0 0 48 48" aria-hidden><circle cx="24" cy="24" r="17" fill="none" stroke="#d9b483" strokeWidth="2" strokeDasharray="4 4" /></svg>;
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      <ellipse cx="24" cy="21" rx="19" ry="8" fill={kind === 2 ? "#e8633a" : "#eee7da"} /><path d="M5 21h38c0 13-8 20-19 20S5 34 5 21z" fill="#fff" /><path d="M6 27c12 4 24 4 36 0" stroke="#bcd3e6" strokeWidth="2.5" fill="none" />
      {kind === 2 && <><ellipse cx="18" cy="20" rx="5" ry="2.4" fill="#ffd23f" /><ellipse cx="30" cy="21" rx="5" ry="2.2" fill="#5f9e3b" /><path d="M17 11q-3-4 0-8M25 11q-3-4 0-8M33 11q-3-4 0-8" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" /></>}
    </svg>
  );
}
