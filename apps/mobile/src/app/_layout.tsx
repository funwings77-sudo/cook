import { useEffect, useState } from "react";
import { Stack } from "expo-router/stack";
import { router, SplashScreen } from "expo-router";
import * as Notifications from "expo-notifications";
import * as WebBrowser from "expo-web-browser";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SystemUI from "expo-system-ui";
import { useFonts } from "expo-font";
import { NotoSansKR_400Regular, NotoSansKR_500Medium, NotoSansKR_600SemiBold, NotoSansKR_700Bold } from "@expo-google-fonts/noto-sans-kr";
import { Roboto_400Regular, Roboto_500Medium, Roboto_600SemiBold, Roboto_700Bold } from "@expo-google-fonts/roboto";
import { color, ember, onLocaleChange, pickLocale, setLocale, type AppLocale } from "@sotdam/shared";
import { prefsStore } from "@/lib/prefs";
import { hydrateOffline } from "@/lib/offline";
import { hydrateSession, isLoggedIn } from "@/lib/session";
import { hydrateCart } from "@/lib/cart";
import { refreshUnread } from "@/lib/inbox";
import { openNotification } from "@/lib/links";
import { setOnPermissionGranted } from "@/lib/notifications";
import { registerPush } from "@/lib/push";
import { initPurchases } from "@/lib/purchases";
import { hydrateShopping, useShoppingSync } from "@/lib/shopping";
import "@/lib/notifications";

SplashScreen.preventAutoHideAsync().catch(() => undefined);
// 결제 창(인증 세션)이 sotdam://checkout-result 로 돌아올 때 웹 브라우저 세션을 정리
WebBrowser.maybeCompleteAuthSession();
// 타이머·발효 알림 권한을 새로 받으면 그때 푸시도 등록
setOnPermissionGranted(() => {
  if (isLoggedIn()) registerPush();
});

/** 알림을 눌렀을 때: 발효 로컬 알림 → 내 주방, 서버 푸시 → data.link 화면. */
function handleResponse(resp: Notifications.NotificationResponse | null) {
  if (!resp) return;
  const data = (resp.notification.request.content.data ?? {}) as { kind?: string; type?: string; link?: string; url?: string; batchId?: number | string };
  if (data.kind === "batch") return data.batchId ? router.push({ pathname: "/batch/[id]", params: { id: String(data.batchId) } }) : router.push("/kitchen");
  if (data.kind === "timer") return;
  refreshUnread(isLoggedIn());
  if (!openNotification(data.type, data.link ?? data.url) && isLoggedIn()) router.push("/inbox");
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  // 한국어 글꼴(DESIGN §19): 웹과 같은 조합 — 한글 Noto Sans KR + 영문 · 숫자 Roboto(둘 다 SIL OFL), 400 · 500 · 600 · 700 네 벌씩
  const [fontsLoaded, fontError] = useFonts({
    NotoSansKR_400Regular,
    NotoSansKR_500Medium,
    NotoSansKR_600SemiBold,
    NotoSansKR_700Bold,
    Roboto_400Regular,
    Roboto_500Medium,
    Roboto_600SemiBold,
    Roboto_700Bold,
  });

  useEffect(() => {
    initPurchases();
    Promise.all([
      // 화면 언어: 고른 언어(없으면 기기 언어)의 번역을 먼저 불러 둔다
      prefsStore.hydrate().then(() => {
        const saved = prefsStore.get().locale;
        let device: string | undefined;
        try { device = Intl.DateTimeFormat().resolvedOptions().locale; } catch { device = undefined; }
        const want = saved ?? pickLocale([device]);
        return want === "ko" ? undefined : setLocale(want);
      }),
      hydrateOffline().then(hydrateShopping),
      hydrateCart(),
      hydrateSession(),
    ])
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  // v6.1: 시스템 설정과 상관없이 늘 따뜻한 갈색 식탁(DESIGN.md 12.1)
  const bg = ember.bg;
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(bg).catch(() => undefined);
  }, [bg]);

  const done = ready && (fontsLoaded || !!fontError);
  // 푸시를 누르면 화면 이동. 앱이 꺼져 있다가 알림으로 열린 경우도 처리.
  useEffect(() => {
    if (!done) return;
    Notifications.getLastNotificationResponseAsync().then(handleResponse).catch(() => undefined);
    const tap = Notifications.addNotificationResponseReceivedListener(handleResponse);
    const recv = Notifications.addNotificationReceivedListener(() => refreshUnread(isLoggedIn()));
    return () => {
      tap.remove();
      recv.remove();
    };
  }, [done]);
  useEffect(() => {
    if (done) SplashScreen.hideAsync().catch(() => undefined);
  }, [done]);
  if (!done) return null;
  return <App bg={bg} />;
}

function App({ bg }: { bg: string }) {
  // 장보기 대기열: 온라인이 되면 서버로
  useShoppingSync();
  // 언어를 바꾸면 화면 전체를 새로 그린다(t()는 그릴 때 읽는 그냥 함수)
  const [loc, setLoc] = useState<AppLocale | null>(null);
  useEffect(() => onLocaleChange(setLoc), []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Stack key={loc ?? "init"} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false, animation: "fade" }} />
          <Stack.Screen name="recipe/[id]" />
          <Stack.Screen
            name="cook/[id]"
            options={{ gestureEnabled: false, animation: "fade", contentStyle: { backgroundColor: color.cookBg }, statusBarStyle: "light" }}
          />
          <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
          <Stack.Screen name="login" options={{ presentation: "modal" }} />
          <Stack.Screen name="adult-verify" options={{ presentation: "modal" }} />
          <Stack.Screen name="delete-account" options={{ presentation: "modal" }} />
          <Stack.Screen name="batch/new" options={{ presentation: "modal" }} />
          <Stack.Screen name="checkout-result" options={{ gestureEnabled: false, animation: "fade" }} />
          <Stack.Screen name="classes/[id]/lesson/[lessonId]" options={{ contentStyle: { backgroundColor: color.cookBg }, statusBarStyle: "light" }} />
          <Stack.Screen name="shorts" options={{ animation: "fade", contentStyle: { backgroundColor: "#000" }, statusBarStyle: "light" }} />
          <Stack.Screen name="community/ask" options={{ presentation: "modal" }} />
          <Stack.Screen name="my-recipes/import" options={{ presentation: "modal" }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
