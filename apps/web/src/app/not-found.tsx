import { Screen, PrimaryButton } from "@/components/ui";
import { t } from "@sotdam/shared";

export default function NotFound() {
  return (
    <Screen>
      <div className="py-16 text-center">
        <div aria-hidden className="text-5xl">🍽️</div>
        <h1 className="screen-title mt-4">{t("찾는 페이지가 없어요")}</h1>
        <p className="mt-2 text-muted">{t("주소가 바뀌었거나 지워졌을 수 있어요.")}</p>
        <div className="mx-auto mt-6 max-w-xs"><PrimaryButton href="/">{t("홈으로 가기")}</PrimaryButton></div>
      </div>
    </Screen>
  );
}
