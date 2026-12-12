import { useEffect } from "react";
import { router } from "expo-router";

/**
 * SNS 로그인이 앱으로 돌아오는 주소(sotdam://auth?code=…). 실제 처리는 loginWithSns 가 앱 안 브라우저 결과로 한다.
 * 안드로이드에서는 이 주소가 화면 이동으로도 들어올 수 있어, 아무것도 보이지 않고 바로 이전 화면으로 돌아간다.
 */
export default function AuthReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  return null;
}
