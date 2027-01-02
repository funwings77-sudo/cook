"use client";

import { t, type PlayTray } from "@sotdam/shared";
import { weekdayShort } from "@/lib/playDays";
import { Ic } from "@/components/Icons";

/** 이번 주 상차림: 놀이한 날 그릇 하나, 나온 요리를 그날 만들었으면 음식이 담긴 그릇. 쉬어도 사라지지 않는다 */
export function Tray({ tray, title }: { tray: PlayTray; title?: string }) {
  return (
    <section aria-label={title ?? t("이번 주 상차림")} className="rounded-[22px] bg-stone px-[18px] py-[17px]">
      <p className="flex items-center justify-between gap-2 text-[15px] leading-[22px]"><span className="font-semibold">{title ?? t("이번 주 상차림")}</span><span className="text-muted">{t("그릇 {n}개", { n: tray.count })}</span></p>
      <ol className="mt-[13px] grid grid-cols-7">
        {tray.days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1.5">
            <span role="img" aria-label={`${weekdayShort(d.date)}: ${d.filled ? t("만들어 먹은 날") : d.played ? t("놀이한 날") : t("빈자리")}`}
              className={`flex h-[34px] w-[34px] items-center justify-center rounded-full ${d.filled ? "bg-sage" : d.played ? "bg-white" : "border-[1.5px] border-dashed border-[#c9c5bc]"}`}>
              {(d.filled || d.played) && <Ic name={d.filled ? "bowl" : "rice"} size={18} exact />}
            </span>
            <span aria-hidden className="text-[13px] leading-[18px] text-muted">{weekdayShort(d.date)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
