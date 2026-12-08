import type { Metadata } from "next";
import { localeMeta } from "@/lib/serverLocale";
import { Screen } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { t, tk } from "@sotdam/shared";

export async function generateMetadata(): Promise<Metadata> {
  return localeMeta({ title: tk("담금주·발효 안전 수칙") });
}

const rules = [
  tk("식약처가 먹어도 된다고 알려 준 원료만 써요. 백선피·만병초·초오·자리공 같은 독성 원료는 절대 쓰지 않아요."),
  tk("집에서 증류하는 방법은 다루지 않아요. 메탄올 중독 위험이 있어요."),
  tk("병과 도구는 끓는 물이나 소독용 알코올로 깨끗하게 씻어요."),
  tk("곰팡이가 피거나 이상한 냄새가 나면 아까워도 버려요."),
  tk("술은 만 19세 이상 성인만 만들고 마실 수 있어요."),
  tk("판매하려면 주류 제조면허가 필요해요. 집에서 만든 술은 나눠 마시는 것까지만 해요."),
];

export default function SafetyPage() {
  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("안전 수칙")} soft={t("담금주·발효,")} strong={t("꼭 지킬 안전 수칙")} sub={t("안전하게 만들려면 꼭 지켜요.")} />
      <ol className="mt-6 space-y-3">
        {rules.map((r, i) => (
          <li key={i} className="flex gap-3 rounded-[18px] bg-stone p-4">
            <span aria-hidden className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-tomato" />
            <span className="text-[16px]">{t(r)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-[13px] text-muted">{t("자세한 기준은 식품의약품안전처 안내를 따라요.")}</p>
    </Screen>
  );
}
