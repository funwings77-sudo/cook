import { router } from "expo-router";
import { PrimaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { EmptyState } from "@/ui/States";
import { t } from "@sotdam/shared";

export default function NotFound() {
  return (
    <Screen back title={t("없는 화면")} headline={{ soft: t("앗, 길을"), strong: t("잃었어요") }}>
      <EmptyState icon="compass-outline" title={t("이 화면은 없어요")} body={t("홈에서 다시 시작해요.")} />
      <PrimaryButton label={t("홈으로")} onPress={() => router.replace("/")} />
    </Screen>
  );
}
