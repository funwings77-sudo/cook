import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { usePrefs } from "@/lib/prefs";
import { CoachMarks } from "@/ui/CoachMarks";
import { FloatingTabBar } from "@/ui/TabBar";

export default function TabsLayout() {
  const onboarded = usePrefs((p) => p.onboarded);
  const coachSeen = usePrefs((p) => p.coachSeen);
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <>
      <Tabs screenOptions={{ headerShown: false, lazy: true }} tabBar={(props) => <FloatingTabBar {...props} />}>
        <Tabs.Screen name="index" options={{ title: "홈" }} />
        <Tabs.Screen name="search" options={{ title: "찾기" }} />
        <Tabs.Screen name="kitchen" options={{ title: "내 주방" }} />
        <Tabs.Screen name="me" options={{ title: "나" }} />
      </Tabs>
      {!coachSeen ? <CoachMarks /> : null}
    </>
  );
}
