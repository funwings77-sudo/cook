import { useNetInfo } from "@react-native-community/netinfo";

/** null(아직 모름)은 온라인으로 본다 — 첫 화면에서 괜히 오프라인 배너가 깜빡이지 않게. */
export function useOnline(): boolean {
  const n = useNetInfo();
  if (n.isConnected === false) return false;
  if (n.isInternetReachable === false) return false;
  return true;
}
