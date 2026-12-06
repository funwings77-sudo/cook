import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { t } from "@sotdam/shared";
import type { ImportRequest } from "@sotdam/shared";
import { api, errorCode, errorKind, errorMessage } from "@/lib/api";
import { setPendingImport } from "@/lib/draft";
import { haptic } from "@/lib/haptics";
import { pickMedia } from "@/lib/media";
import { useOnline } from "@/lib/network";
import { uploadImage } from "@/lib/upload";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { glass, radius, usePalette } from "@/ui/theme";

type Tab = "URL" | "TEXT" | "IMAGE";

/** 가져오기: 링크(구조화 데이터) · 글 붙여넣기(규칙) · 사진(AI). 결과는 초안 → 편집 화면. */
export default function ImportRecipe() {
  const p = usePalette();
  const online = useOnline();
  const [tab, setTab] = useState<Tab>("URL");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const usage = useAsync(() => api.ai.usage(), []);

  const ready = tab === "URL" ? /^https?:\/\/\S+\.\S+/.test(url.trim()) : tab === "TEXT" ? text.trim().length >= 10 : !!photo;

  const run = async () => {
    setBusy(true);
    setMsg(null);
    try {
      let req: ImportRequest;
      if (tab === "URL") req = { url: url.trim() };
      else if (tab === "TEXT") req = { text: text.trim() };
      else req = { imageUploadId: (await uploadImage(photo!, "IMPORT_IMAGE")).id };
      const res = await api.myRecipes.import(req);
      haptic.success();
      setPendingImport(res);
      router.replace("/my-recipes/edit");
    } catch (e) {
      const code = errorCode(e);
      const k = errorKind(e);
      if (k === "aiUnavailable") setMsg(t("사진으로 가져오기는 지금 쉬고 있어요. 링크나 글로 가져와 볼까요?"));
      else if (k === "limit") {
        router.push({ pathname: "/paywall", params: { reason: "import" } });
      } else if (code === "URL_BLOCKED") setMsg(t("이 주소는 가져올 수 없어요. 공개된 레시피 페이지 주소인지 확인해 주세요."));
      else setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const imgLeft = usage.data ? Math.max(0, usage.data.import.limit - usage.data.import.used) : undefined;
  return (
    <Screen back title={t("가져오기")} headline={{ soft: t("링크·글·사진에서"), strong: t("레시피를 가져와요") }} subtitle={t("가져온 레시피는 나만 볼 수 있어요. 공개하거나 팔 수 없어요.")} footer={<PrimaryButton label={t("가져오기")} onPress={run} disabled={!ready || !online} loading={busy} />}>
      <View style={styles.tabs}>
        <View style={{ flex: 1 }}>
          <Chip label={t("링크")} selected={tab === "URL"} onPress={() => setTab("URL")} />
        </View>
        <View style={{ flex: 1 }}>
          <Chip label={t("글")} selected={tab === "TEXT"} onPress={() => setTab("TEXT")} />
        </View>
        <View style={{ flex: 1 }}>
          <Chip label={t("사진")} selected={tab === "IMAGE"} onPress={() => setTab("IMAGE")} />
        </View>
      </View>

      {tab === "URL" ? (
        <View style={{ gap: 8 }}>
          <Field label={t("레시피 페이지 주소")} placeholder="https://" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="go" onSubmitEditing={() => ready && run()} />
          <Text variant="caption" color={p.muted}>
            {t("페이지에 들어 있는 레시피 정보(재료·분량·순서)만 읽어요. 사진은 가져오지 않고 원문 링크를 남겨요.")}
          </Text>
        </View>
      ) : tab === "TEXT" ? (
        <View style={{ gap: 8 }}>
          <Field label={t("레시피 글")} placeholder={t("제목\n재료: 두부 1모, 대파 1대…\n1. 두부를 썰어요…")} value={text} onChangeText={setText} multiline maxLength={10000} style={{ minHeight: 220 }} />
          <Text variant="caption" color={p.muted}>
            {t("메모나 메신저에 적어 둔 레시피를 붙여 넣으면 재료와 순서를 나눠 드려요.")}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {photo ? (
            <Image source={{ uri: photo }} style={[styles.photo, { backgroundColor: p.surface }]} contentFit="contain" accessibilityLabel={t("고른 레시피 사진")} />
          ) : (
            <View style={[styles.photo, styles.empty, { borderColor: p.line }]}>
              <Ionicons name="book-outline" size={32} color={p.muted} />
              <Text variant="body" color={p.muted} center>
                {t("손글씨 메모나 요리책 한 쪽을 찍어요")}
              </Text>
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <SecondaryButton label={t("찍기")} icon="camera-outline" onPress={async () => setPhoto((await pickMedia({ camera: true }))?.uri ?? photo)} style={{ flex: 1 }} />
            <SecondaryButton label={t("사진첩")} icon="images-outline" onPress={async () => setPhoto((await pickMedia())?.uri ?? photo)} style={{ flex: 1 }} />
          </View>
          <Text variant="caption" color={p.muted}>
            {imgLeft !== undefined ? t("AI가 사진 속 글을 읽어요 · 이번 달 {n}번 남았어요. 틀린 곳은 다음 화면에서 고칠 수 있어요.", { n: imgLeft }) : t("AI가 사진 속 글을 읽어요. 틀린 곳은 다음 화면에서 고칠 수 있어요.")}
          </Text>
        </View>
      )}

      {!online ? (
        <Text variant="body" color={p.muted}>
          {t("인터넷이 연결되면 가져올 수 있어요.")}
        </Text>
      ) : null}
      {msg ? (
        <View style={[styles.msg, glass(p)]} accessibilityRole="alert">
          <Ionicons name="information-circle-outline" size={20} color={p.muted} />
          <Text variant="body" color={p.muted} style={{ flex: 1 }}>
            {msg}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 8 },
  photo: { width: "100%", aspectRatio: 1.2, borderRadius: radius.card },
  empty: { borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center", gap: 8, padding: 16 },
  msg: { flexDirection: "row", gap: 8, borderWidth: 1, borderRadius: radius.small, padding: 12 },
});
