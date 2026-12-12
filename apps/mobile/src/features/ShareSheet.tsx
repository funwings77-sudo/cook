import { useState } from "react";
import { Linking, Pressable, Share, StyleSheet, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import { API_URL } from "@/lib/config";
import { haptic } from "@/lib/haptics";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { fonts, press, usePalette } from "@/ui/theme";

/** 웹 주소(API 와 같은 주소에 화면이 있다): https://…/api/v1 → https://… */
export const WEB_URL = API_URL.replace(/\/api\/v1\/?$/, "");
export const recipeWebUrl = (slug: string) => `${WEB_URL}/recipes/${encodeURIComponent(slug)}`;

/**
 * 공유 시트(웹 ShareSheet 와 같은 칸): X · Facebook · 카카오톡 · LINE · Instagram · 기기 공유 + URL 복사.
 * - X · Facebook · LINE: 공개 '공유 주소'를 연다(앱이 있으면 앱으로 열린다).
 * - 카카오톡 · Instagram: 바로 넘기는 공개 주소가 없어 기기 공유 창을 연다(목록에서 그 앱을 고른다).
 * 서비스 로고는 각 회사의 상표라 쓰지 않고, 이름과 글자 원으로 보여 준다.
 */
export function ShareSheet({ visible, onClose, url, title, text }: { visible: boolean; onClose: () => void; url: string; title: string; text?: string }) {
  const p = usePalette();
  const [copied, setCopied] = useState(false);
  const body = text ? `${title} — ${text}` : title;
  const enc = encodeURIComponent;

  const open = (href: string) => {
    haptic.tap();
    onClose();
    Linking.openURL(href).catch(() => undefined);
  };
  const system = () => {
    haptic.tap();
    onClose();
    Share.share({ title, message: `${body}\n${url}`, url }).catch(() => undefined);
  };
  const copy = async () => {
    await Clipboard.setStringAsync(url);
    haptic.success();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const items: { key: string; label: string; glyph?: string; icon?: keyof typeof Ionicons.glyphMap; light?: boolean; onPress: () => void }[] = [
    { key: "x", label: "X", glyph: "X", light: true, onPress: () => open(`https://x.com/intent/post?text=${enc(body)}&url=${enc(url)}`) },
    { key: "meta", label: "Facebook", glyph: "f", onPress: () => open(`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`) },
    { key: "kakao", label: t("카카오톡"), glyph: "K", onPress: system },
    { key: "line", label: "LINE", glyph: "L", onPress: () => open(`https://social-plugins.line.me/lineit/share?url=${enc(url)}&text=${enc(body)}`) },
    { key: "ig", label: "Instagram", glyph: "I", onPress: system },
    { key: "more", label: t("더 보기"), icon: "share-outline", onPress: system },
  ];

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="title" accessibilityRole="header" style={{ marginBottom: 16 }}>
        {t("공유하기")}
      </Text>
      <View style={styles.grid}>
        {items.map((it) => (
          <Pressable key={it.key} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={t("{name}(으)로 공유", { name: it.label })} style={({ pressed }) => [styles.item, press(pressed, "sm")]}>
            <View style={[styles.circle, { backgroundColor: it.light ? p.text : p.surface2, borderColor: p.line }]}>
              {it.icon ? (
                <Ionicons name={it.icon} size={22} color={p.text} />
              ) : (
                <Text variant="h2" color={it.light ? "#111111" : p.text} style={{ fontFamily: fonts.heavy, fontSize: 22 }}>
                  {it.glyph}
                </Text>
              )}
            </View>
            <Text variant="caption" numberOfLines={1}>
              {it.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={[styles.copyRow, { backgroundColor: p.surface, borderColor: p.line }]}>
        <Text variant="caption" color={p.muted} numberOfLines={1} style={{ flex: 1 }}>
          {url}
        </Text>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={t("URL 복사")} style={({ pressed }) => [styles.copyBtn, { backgroundColor: p.accent }, press(pressed, "sm")]}>
          {copied ? <Ionicons name="checkmark" size={16} color={p.onAccent} /> : null}
          <Text variant="bodyBold" color={p.onAccent} style={{ fontSize: 14 }}>
            {copied ? t("복사됨") : t("URL 복사")}
          </Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 16 },
  item: { width: "33.33%", alignItems: "center", gap: 8, minHeight: 48 },
  circle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  copyRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 24, borderWidth: 1, borderRadius: 16, paddingLeft: 16, padding: 6 },
  copyBtn: { flexDirection: "row", alignItems: "center", gap: 4, height: 48, borderRadius: 24, paddingHorizontal: 16 },
});
