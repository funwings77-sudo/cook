import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { Board, Thread } from "@sotdam/shared";
import { api } from "@/lib/api";
import { BOARDS, boardLabel, dateTimeLabel } from "@/lib/labels";
import { requireLogin, useUser } from "@/lib/session";
import { IconButton, PrimaryButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { EmptyState, ErrorState, OfflineBanner, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { radius, space, usePalette } from "@/ui/theme";

/** 커뮤니티 Q&A: 게시판 · 전문가 상담 · 내 질문. */
export default function Community() {
  const p = usePalette();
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
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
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

  const renderItem = useCallback(
    ({ item: t }: { item: Thread }) => (
      <Pressable
        onPress={() => router.push({ pathname: "/community/[id]", params: { id: String(t.id) } })}
        accessibilityRole="button"
        accessibilityLabel={`${boardLabel[t.board]} 게시판, ${t.title}, 답변 ${t.answerCount}개${t.acceptedAnswerId ? ", 채택됨" : ""}`}
        style={({ pressed }) => [styles.row, { borderColor: p.line, opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={styles.meta}>
          <Text variant="caption" color={p.muted}>
            {boardLabel[t.board]}
            {t.expertRequested ? " · 전문가 상담" : ""}
          </Text>
          {t.acceptedAnswerId ? (
            <View style={styles.flag}>
              <Ionicons name="checkmark-circle" size={14} color={p.olive} />
              <Text variant="caption">채택</Text>
            </View>
          ) : null}
        </View>
        <Text variant="bodyBold" numberOfLines={2}>
          {t.title}
        </Text>
        <Text variant="caption" color={p.muted} numberOfLines={2}>
          {t.body}
        </Text>
        <Text variant="caption" color={p.muted}>
          {t.author.displayName} · {dateTimeLabel(t.createdAt)} · 답변 {t.answerCount}
          {t.photoUrls.length ? ` · 사진 ${t.photoUrls.length}` : ""}
        </Text>
      </Pressable>
    ),
    [p],
  );

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <View style={styles.top}>
        <IconButton icon="chevron-back" label="이전" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      </View>
      <Text variant="serif" accessibilityRole="header">
        커뮤니티
      </Text>
      <Text variant="body" color={p.muted}>
        요리·제빵·발효를 서로 묻고 답해요. 구독 회원은 전문가에게 물을 수 있어요.
      </Text>
      <Field placeholder="질문 찾기" value={text} onChangeText={setText} returnKeyType="search" accessibilityLabel="질문 찾기" />
      <View style={styles.wrap}>
        <Chip label="전체" selected={!board} onPress={() => setBoard(undefined)} />
        {BOARDS.map((b) => (
          <Chip key={b} label={boardLabel[b]} selected={board === b} onPress={() => setBoard(board === b ? undefined : b)} />
        ))}
      </View>
      <View style={styles.wrap}>
        <Chip label="전문가 상담" selected={expert} onPress={() => setExpert(!expert)} check />
        {user ? <Chip label="내 질문" selected={mine} onPress={() => setMine(!mine)} check /> : null}
      </View>
      {loading && !items.length ? (
        <View style={{ gap: 10 }}>
          <Skeleton height={96} />
          <Skeleton height={96} />
        </View>
      ) : error && !items.length ? (
        <ErrorState error={error} onRetry={() => load(0)} />
      ) : !items.length ? (
        <EmptyState icon="chatbubbles-outline" title="아직 질문이 없어요" body="처음으로 물어볼까요?" />
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top }}>
      <OfflineBanner />
      <FlashList
        data={items}
        renderItem={renderItem}
        keyExtractor={(t) => String(t.id)}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: 120 + insets.bottom }}
        onEndReached={() => !loading && items.length < total && load(page + 1)}
        onEndReachedThreshold={0.4}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: p.bg }]}>
        <PrimaryButton label="질문하기" onPress={() => requireLogin("질문하려면 로그인이 필요해요.") && router.push("/community/ask")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", paddingTop: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 4 },
  meta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  flag: { flexDirection: "row", alignItems: "center", gap: 4 },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.screenX, paddingTop: 10 },
});
