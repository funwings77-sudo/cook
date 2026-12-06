import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { usePrefs } from "@/lib/prefs";
import { CoachMarks } from "@/ui/CoachMarks";
import { FloatingTabBar } from "@/ui/TabBar";
import { t } from "@sotdam/shared";

export default function TabsLayout() {
  const onboarded = usePrefs((p) => p.onboarded);
  const coachSeen = usePrefs((p) => p.coachSeen);
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <>
      <Tabs screenOptions={{ headerShown: false, lazy: true }} tabBar={(props) => <FloatingTabBar {...props} />}>
        <Tabs.Screen name="index" options={{ title: t("홈") }} />
        <Tabs.Screen name="search" options={{ title: t("찾기") }} />
        <Tabs.Screen name="fridge" options={{ title: t("냉장고털기") }} />
        <Tabs.Screen name="plan" options={{ title: t("식단") }} />
        <Tabs.Screen name="me" options={{ title: t("나") }} />
        {/* 내 주방: 탭 막대에는 없지만 /kitchen 경로는 그대로(홈·나에서 연다) */}
        <Tabs.Screen name="kitchen" options={{ title: t("내 주방") }} />
      </Tabs>
      {!coachSeen ? <CoachMarks /> : null}
    </>
  );
}
