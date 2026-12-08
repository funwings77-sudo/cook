import { memo, useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { serverWord, t, type AdSlot, type Short } from "@sotdam/shared";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { requireLogin, useIsAdult, useUser } from "@/lib/session";
import { PrimaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { color, radius, size, space } from "@/ui/theme";

type Item = Short | AdSlot;
const isAdItem = (x: Item): x is AdSlot => (x as AdSlot).kind === "AD";
const keyOf = (x: Item) => (isAdItem(x) ? `ad-${x.impressionId}` : x.id);

/** 숏폼: 세로 한 장씩 넘기기. 보이는 영상만 재생, 소리 끄기/켜기, 좋아요, 레시피 열기. 광고는 '광고' 표기. */
export default function Shorts() {
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const user = useUser();
  const adult = useIsAdult();
  const [items, setItems] = useState<Item[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [focused, setFocused] = useState(true);
  const loadingRef = useRef(false);

  const load = useCallback(
    async (reset = false) => {
      if (loadingRef.current || (!reset && done)) return;
      loadingRef.current = true;
      setLoading(true);
      setError(undefined);
      try {
        const page = await api.shorts.feed(reset ? undefined : cursor);
        const visible = page.items.filter((x) => isAdItem(x) || adult || !x.recipe.adultOnly);
        setItems((l) => {
          const base = reset ? [] : l;
          const seen = new Set(base.map(keyOf));
          return [...base, ...visible.filter((x) => !seen.has(keyOf(x)))];
        });
        setCursor(page.nextCursor);
        setDone(!page.nextCursor);
      } catch (e) {
        setError(e);
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [cursor, done, adult],
  );
  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const onViewable = useRef(({ viewableItems }: { viewableItems: { index?: number | null; isViewable: boolean }[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first && typeof first.index === "number") setActive(first.index);
  }).current;

  const like = useCallback(async (s: Short) => {
    if (!requireLogin(t("좋아요는 로그인하면 누를 수 있어요."))) return;
    haptic.tap();
    const on = !s.likedByMe;
    const patch = (liked: boolean, delta: number) => setItems((l) => l.map((x) => (!isAdItem(x) && x.id === s.id ? { ...x, likedByMe: liked, likes: x.likes + delta } : x)));
    patch(on, on ? 1 : -1);
    try {
      if (on) await api.shorts.like(s.id);
      else await api.shorts.unlike(s.id);
    } catch {
      patch(!on, on ? -1 : 1);
    }
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: Item; index: number }) => (
      <View style={{ width, height }}>
        {isAdItem(item) ? (
          <AdPage ad={item} />
        ) : (
          <ShortPage s={item} active={focused && index === active} near={Math.abs(index - active) <= 1} muted={muted} onLike={like} />
        )}
      </View>
    ),
    [width, height, active, muted, focused, like],
  );

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {items.length ? (
        <FlatList
          data={items}
          keyExtractor={keyOf}
          renderItem={renderItem}
          pagingEnabled
          snapToInterval={height}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
          onEndReached={() => load()}
          onEndReachedThreshold={2}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews
        />
      ) : (
        <View style={{ flex: 1, justifyContent: "center", padding: space.screenX }}>
          {loading ? (
            <Skeleton height={height * 0.6} />
          ) : error ? (
            <ErrorState error={error} onRetry={() => load(true)} />
          ) : (
            <Text variant="h2" color={color.cookText} center>
              {t("아직 숏폼이 없어요")}
            </Text>
          )}
        </View>
      )}
      <View style={[styles.topBar, { top: insets.top + 8 }]} pointerEvents="box-none">
        <RoundBtn icon="chevron-back" label={t("이전")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        <Text variant="bodyBold" color="#fff">
          {t("숏폼")}
        </Text>
        <RoundBtn icon={muted ? "volume-mute" : "volume-high"} label={muted ? t("소리 켜기") : t("소리 끄기")} onPress={() => setMuted((m) => !m)} />
      </View>
    </View>
  );
}

function RoundBtn({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.round} hitSlop={4}>
      <Ionicons name={icon} size={22} color="#fff" />
    </Pressable>
  );
}

const ShortPage = memo(function ShortPage({ s, active, near, muted, onLike }: { s: Short; active: boolean; near: boolean; muted: boolean; onLike: (s: Short) => void }) {
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.page} accessible={false}>
      {/* 포스터(또는 레시피 표지)를 깔고 그 위에 영상 — 영상이 늦거나 못 불러와도 빈 화면이 아니게 */}
      <View style={StyleSheet.absoluteFill}>
        {s.posterUrl ? <Image source={{ uri: s.posterUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Cover uri={s.recipe.coverUrl} category={s.recipe.category} style={StyleSheet.absoluteFill} />}
      </View>
      {near && !failed ? <ShortVideo url={s.videoUrl} active={active} muted={muted} onError={() => setFailed(true)} /> : null}
      {failed ? (
        <View style={styles.failed}>
          <Ionicons name="videocam-off-outline" size={28} color="#fff" />
          <Text variant="bodyBold" color="#fff" center>
            {t("영상을 불러오지 못했어요")}
          </Text>
          <Text variant="caption" color="#ddd" center>
            {t("레시피에서 사진과 단계로 볼 수 있어요")}
          </Text>
        </View>
      ) : null}
      <View style={styles.shade} pointerEvents="none" />
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text variant="caption" color="#e8e8e2">
            {s.kind === "COOK" ? t("{name}님의 조리 인증", { name: serverWord(s.author.displayName) }) : serverWord(s.author.displayName)}
          </Text>
          <Text variant="h2" color="#fff" numberOfLines={3} accessibilityRole="header">
            {s.caption}
          </Text>
          <Text variant="caption" color="#e8e8e2" numberOfLines={1}>
            {s.recipe.title}
          </Text>
          <PrimaryButton label={t("레시피 열기")} tone="light" onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: String(s.recipe.id) } })} style={{ marginTop: 6 }} />
        </View>
        <View style={styles.side}>
          <Pressable onPress={() => onLike(s)} accessibilityRole="button" accessibilityState={{ selected: s.likedByMe }} accessibilityLabel={t("좋아요 {n}개", { n: s.likes })} style={styles.sideBtn}>
            <Ionicons name={s.likedByMe ? "heart" : "heart-outline"} size={30} color="#fff" />
            <Text variant="caption" color="#fff">
              {s.likes}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
});

function ShortVideo({ url, active, muted, onError }: { url: string; active: boolean; muted: boolean; onError: () => void }) {
  const player = useVideoPlayer(url, (pl) => {
    pl.loop = true;
    pl.muted = true;
  });
  const errRef = useRef(onError);
  errRef.current = onError;
  useEffect(() => {
    const sub = player.addListener("statusChange", (e) => {
      if (e.status === "error") errRef.current();
    });
    return () => sub.remove();
  }, [player]);
  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);
  useEffect(() => {
    try {
      if (active) player.play();
      else player.pause();
    } catch {
      // 해제된 플레이어
    }
  }, [player, active]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} accessibilityLabel={t("조리 영상")} />;
}

function AdPage({ ad }: { ad: AdSlot }) {
  const insets = useSafeAreaInsets();
  const open = () => {
    api.ads.click(ad.impressionId).catch(() => undefined);
    if (ad.landingRecipeId) router.push({ pathname: "/recipe/[id]", params: { id: String(ad.landingRecipeId) } });
  };
  return (
    <View style={styles.page}>
      {ad.imageUrl ? (
        <Image source={{ uri: ad.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={t("광고 이미지, {advertiser}", { advertiser: serverWord(ad.advertiser) })} />
      ) : (
        <Cover style={StyleSheet.absoluteFill} dish={{ title: ad.title }} emojiSize={64} />
      )}
      <View style={styles.shade} pointerEvents="none" />
      <View style={[styles.adLabel, { top: insets.top + 64 }]}>
        <Text variant="caption" color={color.ink}>
          {ad.label ?? t("광고")}
        </Text>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text variant="caption" color="#e8e8e2">
            {t("광고")} · {serverWord(ad.advertiser)}
          </Text>
          <Text variant="h2" color="#fff" numberOfLines={3}>
            {ad.title}
          </Text>
          {ad.landingRecipeId ? <PrimaryButton label={t("자세히 보기")} tone="light" accent={false} onPress={open} style={{ marginTop: 6 }} /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  page: { flex: 1, backgroundColor: "#000" },
  shade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.18)" },
  topBar: { position: "absolute", left: space.screenX, right: space.screenX, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  round: { width: size.touchMin, height: size.touchMin, borderRadius: size.touchMin / 2, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "flex-end", gap: 12, paddingHorizontal: space.screenX },
  side: { alignItems: "center", gap: 16, paddingBottom: 72 },
  sideBtn: { minWidth: size.touchMin, minHeight: size.touchMin + 12, alignItems: "center", justifyContent: "center" },
  failed: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.45)", padding: 24 },
  adLabel: { position: "absolute", left: space.screenX, backgroundColor: "#ffffffdd", borderRadius: radius.small, paddingHorizontal: 10, paddingVertical: 3 },
});
