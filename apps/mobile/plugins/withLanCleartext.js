/**
 * 시험용 APK가 같은 와이파이의 PC 서버(http://192.168.x.x:8080)에 붙을 수 있게,
 * EXPO_PUBLIC_API_URL 이 http:// 일 때만 안드로이드 평문 통신을 허용한다.
 * 출시용(https://sotdam.kr)에는 아무것도 바꾸지 않는다.
 */
const { withAndroidManifest } = require("expo/config-plugins");

module.exports = function withLanCleartext(config) {
  const url = process.env.EXPO_PUBLIC_API_URL || "";
  if (!url.startsWith("http://")) return config;
  return withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) app.$["android:usesCleartextTraffic"] = "true";
    return c;
  });
};
