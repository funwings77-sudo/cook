import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { serverWord, t } from "@sotdam/shared";
import type { Answer, ReportTarget, ThreadDetail } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { badgeLabel, boardLabel, dateTimeLabel } from "@/lib/labels";
import { requireLogin, useUser } from "@/lib/session";
import { useAsync } from "@/lib/useAsync";
import { ReportSheet } from "@/features/ReportSheet";
import { IconButton, TextButton } from "@/ui/Button";
import { ConfirmSheet } from "@/ui/Confirm";
import { ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { Headline, IconCircle, TopBar } from "@/ui/V5";
import { fonts, glass, radius, size, skyBg, space, usePalette } from "@/ui/theme";

/** 질문 상세: 답변 · 채택(확인 카드) · 도움돼요 · 답변 쓰기 · 신고. */
export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const user = useUser();
  const res = useAsync(() => api.community.thread(Number(id)), [id, user?.id]);
  const [d, setD] = useState<ThreadDetail | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [accept, setAccept] = useState<Answer | null>(null);
  const [report, setReport] = useState<{ type: ReportTarget; id: number } | null>(null);
  useEffect(() => setD(res.data ?? null), [res.data]);

  const send = async () => {
    if (!requireLogin(t("답변하려면 로그인이 필요해요."))) return;
    setBusy(true);
    setMsg(null);
    try {
      const a = await api.community.answer(Number(id), text.trim());
      setD((x) => (x ? { ...x, answers: [...x.answers, a], thread: { ...x.thread, answerCount: x.thread.answerCount + 1 } } : x));
      setText("");
      haptic.success();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const helpful = async (a: Answer) => {
    if (!requireLogin(t("로그인하면 누를 수 있어요.")) || a.helpfulByMe) return;
    haptic.tap();
    setD((x) => (x ? { ...x, answers: x.answers.map((y) => (y.id === a.id ? { ...y, helpful: y.helpful + 1, helpfulByMe: true } : y)) } : x));
    api.community.helpful(a.id).catch(() => res.reload());
  };
  const doAccept = async () => {
    if (!accept) return;
    try {
      await api.community.accept(accept.id);
      haptic.success();
      setAccept(null);
      res.reload();
    } catch (e) {
      setMsg(errorMessage(e));
      setAccept(null);
    }
  };

  if (!d) {
    return (
      <View style={[{ flex: 1, paddingTop: insets.top + 4, paddingHorizontal: space.screenX, gap: 12 }, skyBg(p)]}>
        <TopBar back title={t("질문")} />
        {res.loading ? <Skeleton height={200} /> : <ErrorState error={res.error} onRetry={res.reload} />}
      </View>
    );
  }
  const th = d.thread;
  const answers = [...d.answers].sort((a, b) => Number(b.accepted) - Number(a.accepted));
  return (
    <KeyboardAvoidingView style={[{ flex: 1 }, skyBg(p)]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ paddingTop: insets.top }}>
        <OfflineBanner />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.screenX, paddingTop: 4, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <TopBar
          back={() => (router.canGoBack() ? router.back() : router.replace("/community"))}
          title={t("질문")}
          right={<IconCircle icon="flag-outline" label={t("이 질문 신고")} onPress={() => setReport({ type: "THREAD", id: th.id })} />}
        />
        <Headline soft={`${boardLabel[th.board]}${th.expertRequested ? ` · ${t("전문가 상담")}` : ""}`} strong={th.title} />
        <Text variant="caption" color={p.muted}>
          {th.status === "OPEN" ? t("답변을 기다려요") : th.status === "ANSWERED" ? t("채택됨") : t("닫힘")}
        </Text>
        <Text variant="caption" color={p.muted}>
          {serverWord(th.author.displayName)}
          {th.author.badge ? ` · ${badgeLabel[th.author.badge]}` : ""} · {dateTimeLabel(th.createdAt)}
        </Text>
        <Text variant="body">{th.body}</Text>
        {th.photoUrls.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {th.photoUrls.map((u) => (
              <Image key={u} source={{ uri: u }} style={styles.photo} contentFit="cover" accessibilityLabel={t("질문 사진")} />
            ))}
          </ScrollView>
        ) : null}
        {th.recipe ? (
          <Pressable onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(th.recipe!.id) } })} accessibilityRole="link" style={[styles.recipe, glass(p)]}>
            <Ionicons name="book-outline" size={18} color={p.text} />
            <Text variant="body" style={{ flex: 1 }} numberOfLines={1}>
              {th.recipe.title}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={p.muted} />
          </Pressable>
        ) : null}
        {th.expertRequested && !th.acceptedAnswerId ? (
          <Text variant="caption" color={p.muted}>
            {t("검수 크리에이터가 48시간 안에 답해요.")}
          </Text>
        ) : null}

        <Text variant="h2" style={{ marginTop: 8 }}>
          {t("답변 {n}", { n: answers.length })}
        </Text>
        {answers.length ? (
          answers.map((a) => (
            <View key={a.id} style={[styles.answer, { borderColor: a.accepted ? p.olive : p.line }]}>
              {a.accepted ? (
                <View style={styles.flag}>
                  <Ionicons name="checkmark-circle" size={16} color={p.success} />
                  <Text variant="caption">{t("질문한 사람이 채택했어요")}</Text>
                </View>
              ) : null}
              <Text variant="bodyBold">
                {serverWord(a.author.displayName)}
                {a.author.badge ? <Text variant="caption" color={p.muted}>{`  ${badgeLabel[a.author.badge]}`}</Text> : null}
              </Text>
              <Text variant="body">{a.body}</Text>
              <View style={styles.answerFoot}>
                <Text variant="caption" color={p.muted} style={{ flex: 1 }}>
                  {dateTimeLabel(a.createdAt)}
                </Text>
                <Pressable onPress={() => helpful(a)} accessibilityRole="button" accessibilityState={{ selected: a.helpfulByMe }} accessibilityLabel={t("도움돼요 {n}", { n: a.helpful })} style={[styles.pill, glass(p)]}>
                  <Ionicons name={a.helpfulByMe ? "thumbs-up" : "thumbs-up-outline"} size={16} color={p.text} />
                  <Text variant="caption">{t("도움돼요 {n}", { n: a.helpful })}</Text>
                </Pressable>
                {d.canAccept && !th.acceptedAnswerId ? (
                  <Pressable onPress={() => setAccept(a)} accessibilityRole="button" accessibilityLabel={t("이 답변 채택")} style={[styles.pill, glass(p)]}>
                    <Text variant="caption">{t("채택")}</Text>
                  </Pressable>
                ) : null}
                <IconButton icon="flag-outline" label={t("이 답변 신고")} onPress={() => setReport({ type: "ANSWER", id: a.id })} />
              </View>
            </View>
          ))
        ) : (
          <Text variant="body" color={p.muted}>
            {t("아직 답변이 없어요. 아는 것이 있다면 먼저 알려 주세요.")}
          </Text>
        )}
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
      {th.status !== "CLOSED" ? (
        <View style={[styles.composer, { borderTopColor: p.divider, paddingBottom: insets.bottom + 8, backgroundColor: p.bgBottom }]}>
          <View style={[styles.inputWrap, { borderColor: p.line, backgroundColor: p.surface2 }]}>
            <TextInputLike value={text} onChange={setText} />
          </View>
          <IconButton icon={busy ? "hourglass-outline" : "send"} label={t("답변 보내기")} onPress={() => text.trim() && !busy && send()} bg={p.primaryBg} fg={p.primaryText} />
        </View>
      ) : null}
      <ConfirmSheet
        visible={!!accept}
        title={t("이 답변을 채택할까요?")}
        points={[t("채택하면 바꿀 수 없어요."), t("답한 사람에게 알림이 가고, 질문은 '채택됨'으로 바뀌어요.")]}
        confirmLabel={t("채택하기")}
        onConfirm={doAccept}
        onCancel={() => setAccept(null)}
      />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </KeyboardAvoidingView>
  );
}


function TextInputLike({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const p = usePalette();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={t("답변 쓰기")}
      placeholderTextColor={p.muted}
      multiline
      maxLength={3000}
      accessibilityLabel={t("답변 쓰기")}
      style={{ color: p.text, fontFamily: fonts.regular, fontSize: 16, maxHeight: 120, minHeight: size.touchMin, paddingVertical: 12 }}
    />
  );
}

const styles = StyleSheet.create({
  photo: { width: 160, height: 160, borderRadius: radius.small },
  recipe: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: radius.small, padding: 12, minHeight: size.touchMin },
  answer: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 6 },
  flag: { flexDirection: "row", alignItems: "center", gap: 4 },
  answerFoot: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: radius.chip, paddingHorizontal: 12, minHeight: size.touchMin },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: space.screenX, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  inputWrap: { flex: 1, borderWidth: 1, borderRadius: radius.small, paddingHorizontal: 14 },
});
