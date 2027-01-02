import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { serverWord, t } from "@sotdam/shared";
import type { Board, Thread } from "@sotdam/shared";
import { CookPhotos } from "@/features/play/PlayMore";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { BOARDS, boardLabel, dateTimeLabel } from "@/lib/labels";
import { requireLogin, useUser } from "@/lib/session";
import { PrimaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { useScrollTop } from "@/ui/ScrollTop";
import { ScreenHeader } from "@/ui/Screen";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { glass, radius, skyBg, space, usePalette } from "@/ui/theme";

/** 커뮤니티 Q&A: 게시판 · 전문가 상담 · 내 질문. */
export default function Community() {
  const p = usePalette();
  const top = useScrollTop();
  const insets = useSafeAreaInsets();
  const user = useUser();
  const [board, setBoard] = useState<Board>();
  const [expert, setExpert] = useState(false);
  const [mine, setMine] = useState(false);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Thread[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    const tm = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(tm);
  }, [text]);

  const load = useCallback(
    async (pg: number) => {
      setLoading(true);
      setError(undefined);
      try {
        const r = await api.community.threads({ board, q: q || undefined, expert: expert || undefined, mine: mine || undefined, page: pg });
        setItems((l) => (pg === 0 ? r.items : [...l, ...r.items]));
        setPage(pg);
        setTotal(r.total);
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [board, q, expert, mine],
  );
  useFocusEffect(
    useCallback(() => {
      load(0);
    }, [load]),
  );

  const photos = useAsync(() => api.puzzles.photos(6), []).data ?? [];
  const plain = !board && !q && !expert && !mine;

  const renderItem = useCallback(
    ({ item: th }: { item: Thread }) => (
      <Pressable
        onPress={() => router.push({ pathname: "/community/[id]", params: { id: String(th.id) } })}
        accessibilityRole="button"
        accessibilityLabel={`${t("{board} 게시판, {title}, 답변 {n}개", { board: boardLabel[th.board], title: th.title, n: th.answerCount })}${th.acceptedAnswerId ? `, ${t("채택됨")}` : ""}`}
        style={({ pressed }) => [styles.row, glass(p), { opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={styles.meta}>
          <Text variant="caption" color={p.muted}>
            {boardLabel[th.board]}
            {th.expertRequested ? ` · ${t("전문가 상담")}` : ""}
          </Text>
          {th.acceptedAnswerId ? (
            <View style={styles.flag}>
              <Ionicons name="checkmark-circle" size={14} color={p.success} />
              <Text variant="caption">{t("채택")}</Text>
            </View>
          ) : null}
        </View>
        <Text variant="bodyBold" numberOfLines={2}>
          {th.title}
        </Text>
        <Text variant="caption" color={p.muted} numberOfLines={2}>
          {th.body}
        </Text>
        <Text variant="caption" color={p.muted}>
          {serverWord(th.author.displayName)} · {dateTimeLabel(th.createdAt)} · {t("답변 {n}", { n: th.answerCount })}
          {th.photoUrls.length ? ` · ${t("사진 {n}", { n: th.photoUrls.length })}` : ""}
        </Text>
      </Pressable>
    ),
    [p],
  );

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <ScreenHeader back title={t("커뮤니티")} headline={{ soft: t("요리·제빵·발효를"), strong: t("서로 묻고 답해요") }} subtitle={t("구독 회원은 전문가에게 물을 수 있어요.")} />
      <Field placeholder={t("질문 찾기")} value={text} onChangeText={setText} returnKeyType="search" accessibilityLabel={t("질문 찾기")} />
      <View style={styles.wrap}>
        <Chip label={t("전체")} selected={!board} onPress={() => setBoard(undefined)} />
        {BOARDS.map((b) => (
          <Chip key={b} label={boardLabel[b]} selected={board === b} onPress={() => setBoard(board === b ? undefined : b)} />
        ))}
      </View>
      <View style={styles.wrap}>
        <Chip label={t("전문가 상담")} selected={expert} onPress={() => setExpert(!expert)} check />
        {user ? <Chip label={t("내 질문")} selected={mine} onPress={() => setMine(!mine)} check /> : null}
      </View>
      {loading && !items.length ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={96} />
          <Skeleton height={96} />
        </View>
      ) : error && !items.length ? (
        <ErrorState error={error} onRetry={() => load(0)} />
      ) : !items.length && plain ? (
        <EmptyState icon="restaurant-outline" title={t("오늘의 한 솥을 풀고 이야기해요")} body={t("문제를 풀면 아래에 한 줄을 남길 수 있어요.")} action={<PrimaryButton label={t("문제 풀러 가기")} onPress={() => router.push("/play-pot")} />} />
      ) : !items.length ? (
        <EmptyState icon="chatbubbles-outline" title={t("아직 질문이 없어요")} body={t("처음으로 물어볼까요?")} />
      ) : null}
    </View>
  );

  return (
    <View style={[{ flex: 1, paddingTop: insets.top }, skyBg(p)]}>
      <OfflineBanner />
      <FlashList
        ref={top.ref}
        {...top.scrollProps}
        data={items}
        renderItem={renderItem}
        keyExtractor={(th) => String(th.id)}
        ListHeaderComponent={header}
        ListFooterComponent={plain && photos.length ? (
          <View style={{ gap: 12, paddingTop: 24 }}>
            <Text variant="h2" accessibilityRole="header">{t("방금 완성한 요리")}</Text>
            <CookPhotos items={photos} />
          </View>
        ) : null}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: 120 + insets.bottom }}
        onEndReached={() => !loading && items.length < total && load(page + 1)}
        onEndReachedThreshold={0.4}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
      {top.button(insets.bottom + 96)}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: p.bgBottom }]}>
        <PrimaryButton label={t("질문하기")} onPress={() => requireLogin(t("질문하려면 로그인이 필요해요.")) && router.push("/community/ask")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 4 },
  meta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  flag: { flexDirection: "row", alignItems: "center", gap: 4 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.screenX, paddingTop: 10 },
});
