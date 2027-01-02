import { Screen, PrimaryButton } from "@/components/ui";
import { t } from "@sotdam/shared";
import { PotIcon } from "@/components/Icons";

export default function NotFound() {
  return (
    <Screen>
      <div className="pb-5 pt-[110px] text-center">
        <div aria-hidden className="mx-auto mb-6 flex h-[104px] w-[104px] items-center justify-center rounded-full bg-sd-brand-weak"><PotIcon size={44} /></div>
        <h1 className="text-[25px] font-semibold leading-[35px] tracking-[-0.9px]">{t("찾는 페이지가 없어요")}</h1>
        <p className="mt-1.5 text-[15px] leading-[23px] text-muted">{t("주소가 바뀌었거나 지워졌을 수 있어요.")}</p>
        <div className="mt-[42px]"><PrimaryButton href="/">{t("홈으로 가기")}</PrimaryButton></div>
      </div>
    </Screen>
  );
}
