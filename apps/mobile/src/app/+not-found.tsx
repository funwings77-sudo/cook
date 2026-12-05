import { router } from "expo-router";
import { PrimaryButton } from "@/ui/Button";
import { Screen } from "@/ui/Screen";
import { EmptyState } from "@/ui/States";

export default function NotFound() {
  return (
    <Screen back title="없는 화면" headline={{ soft: "앗, 길을", strong: "잃었어요" }}>
      <EmptyState icon="compass-outline" title="이 화면은 없어요" body="홈에서 다시 시작해요." />
      <PrimaryButton label="홈으로" onPress={() => router.replace("/")} />
    </Screen>
  );
}
