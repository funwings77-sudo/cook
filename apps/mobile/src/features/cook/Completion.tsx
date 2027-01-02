import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, type Href } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { color, countryName, t, type RecipeDetail } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { track } from "@/lib/events";
import { haptic } from "@/lib/haptics";
import { updateLastCooked } from "@/lib/offline";
import { minutesLabel, visibleCards } from "@/lib/recipes";
import { isLoggedIn, useIsAdult } from "@/lib/session";
import { compressImage, uploadImage } from "@/lib/upload";
import { useAsync } from "@/lib/useAsync";
import { PrimaryButton, SecondaryButton } from "@/ui/Button";
import { Cover } from "@/ui/Cover";
import { AiHelperSheet } from "@/features/AiHelper";
import { Text } from "@/ui/Text";
import { radius, space } from "@/ui/theme";

type Photo = { localUri: string; uploadId?: string; state: "uploading" | "done" | "failed" | "local" };

/**
 * 완성: 축하 한 번 + 사진(선택, 압축 후 업로드) + 별점 한 번 + 비슷한 레시피 2개. 광고 없음.
 * 요리 기록(POST /me/cooks)은 화면을 떠날 때 한 번만 보낸다.
 */
export function Completion({ r }: { r: RecipeDetail }) {
  const insets = useSafeAreaInsets();
  const adult = useIsAdult();
  const [photo, setPhoto] = useState<Photo>();
  const [helper, setHelper] = useState(false);
  const [rating, setRating] = useState<number>();
  const [leaving, setLeaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const saved = useRef(false);
  const scale = useRef(new Animated.Value(0.85)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    haptic.success();
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) {
        scale.setValue(1);
        fade.setValue(1);
      } else {
        Animated.parallel([
          Animated.timing(fade, { toValue: 1, duration: 280, useNativeDriver: true }),
          Animated.spring(scale, { toValue: 1, useNativeDriver: true, friction: 5, tension: 80 }),
        ]).start();
      }
    });
    AccessibilityInfo.announceForAccessibility(t("완성했어요!"));
  }, [scale, fade]);

  const canStamp = isLoggedIn() && r.status === "PUBLISHED" && r.country !== "ZZ";
  const stamped = canStamp && photo?.state === "done";
  const next = useAsync(() => api.recipes.similar(r.id, 2), [r.id]);

  const pick = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.9, allowsEditing: true, aspect: [1, 1] };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = res.canceled ? undefined : res.assets[0];
    if (!a) return;
    setNote(null);
    try {
      const uri = await compressImage(a.uri, a.width, a.height);
      updateLastCooked(r.id, { photoUri: uri });
      if (!isLoggedIn()) return setPhoto({ localUri: uri, state: "local" });
      setPhoto({ localUri: uri, state: "uploading" });
      const up = await uploadImage(uri, "COOK_PHOTO");
      setPhoto({ localUri: uri, uploadId: up.id, state: "done" });
    } catch (e) {
      setPhoto((p) => (p ? { ...p, state: "failed" } : p));
      setNote(t("사진을 올리지 못했어요. 기기에는 남겨 둘게요. ({error})", { error: errorMessage(e) }));
    }
  };

  const rate = (n: number) => {
    if (rating) return;
    setRating(n);
    haptic.tap();
    updateLastCooked(r.id, { rating: n });
    track(r.id, "RATE", { rating: n });
  };

  /** 떠나기 전에 요리 기록을 한 번 저장(로그인했을 때). */
  const leave = async (href: Href, replace = false) => {
    if (!saved.current && isLoggedIn()) {
      saved.current = true;
      setLeaving(true);
      await api.cooks.create({ recipeId: r.id, rating, photoUploadId: photo?.uploadId }).catch(() => undefined);
      setLeaving(false);
    }
    if (replace) router.replace(href);
    else router.dismissTo(href);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: color.cookBg }} contentContainerStyle={{ padding: space.screenX, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32, gap: 18 }}>
      <Animated.View style={{ alignItems: "center", gap: 8, opacity: fade, transform: [{ scale }] }}>
        <Text style={{ fontSize: 64 }}>🎉</Text>
        <Text variant="serif" color={color.cookText} center accessibilityRole="header">
          {t("완성했어요!")}
        </Text>
        <Text variant="body" color={color.cookMuted} center>
          {t("{title}을(를) 끝까지 만들었어요.", { title: r.title })}
        </Text>
      </Animated.View>

      <View style={styles.box}>
        {photo ? (
          <View>
            <Image source={{ uri: photo.localUri }} style={styles.photo} contentFit="cover" accessibilityLabel={t("내가 만든 요리 사진")} />
            {photo.state === "uploading" ? (
              <View style={styles.photoBadge}>
                <ActivityIndicator color={color.cookText} />
                <Text variant="caption" color={color.cookText}>
                  {t("올리는 중")}
                </Text>
              </View>
            ) : photo.state === "done" ? (
              <View style={styles.photoBadge}>
                <Ionicons name="checkmark-circle" size={16} color={color.ok} />
                <Text variant="caption" color={color.cookText}>
                  {t("기록에 담겼어요")}
                </Text>
              </View>
            ) : null}
          </View>
        ) : (
          <Text variant="bodyBold" color={color.cookText}>
            {t("사진을 남길까요? (안 해도 돼요)")}
          </Text>
        )}
        {canStamp ? (
          <Text variant="body" color={color.cookText}>
            {stamped ? `🛂 ${t("{country} 도장을 받았어요!", { country: countryName[r.country] ?? r.country })}` : t("사진을 남기면 여권에 {country} 도장이 찍혀요.", { country: countryName[r.country] ?? r.country })}
          </Text>
        ) : null}
        {stamped ? <SecondaryButton label={t("내 여권 보기")} fg={color.cookText} onPress={() => leave("/passport", true)} /> : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <SecondaryButton label={t("사진 찍기")} icon="camera-outline" onPress={() => pick(true)} style={styles.btn} fg={color.cookText} />
          <SecondaryButton label={t("사진첩")} icon="images-outline" onPress={() => pick(false)} style={styles.btn} fg={color.cookText} />
        </View>
        {note ? (
          <Text variant="caption" color={color.cookMuted}>
            {note}
          </Text>
        ) : null}
        {!isLoggedIn() ? (
          <Text variant="caption" color={color.cookMuted}>
            {t("로그인하면 사진과 별점이 계정의 요리 기록에 남아요.")}
          </Text>
        ) : null}
      </View>

      <View style={styles.box}>
        <Text variant="bodyBold" color={color.cookText}>
          {rating ? t("별점 고마워요!") : t("어땠나요? 한 번만 눌러요")}
        </Text>
        <View style={styles.stars} accessibilityRole="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => rate(n)} accessibilityRole="radio" accessibilityLabel={t("별 {n}개", { n })} accessibilityState={{ checked: rating === n }} style={styles.star}>
              <Ionicons name={rating && n <= rating ? "star" : "star-outline"} size={34} color={rating && n <= rating ? "#b86a00" : color.cookMuted} />
            </Pressable>
          ))}
        </View>
      </View>

      {next.data && next.data.length ? (
        <View style={{ gap: 12 }}>
          <Text variant="h2" color={color.cookText}>
            {t("다음엔 이걸 만들어 볼까요?")}
          </Text>
          {visibleCards(next.data, adult, true)
            .slice(0, 2)
            .map((n) => (
              <Pressable
                key={n.id}
                onPress={() => leave({ pathname: "/recipe/[id]", params: { id: String(n.id) } }, true)}
                accessibilityRole="button"
                style={[styles.box, styles.nextRow]}
              >
                <Cover uri={n.coverUrl} category={n.category} style={styles.nextImg} rounded={14} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyBold" color={color.cookText} numberOfLines={2}>
                    {n.title}
                  </Text>
                  <Text variant="caption" color={color.cookMuted}>
                    {countryName[n.country] ?? n.country} · {minutesLabel(n.minutes)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color={color.cookMuted} />
              </Pressable>
            ))}
        </View>
      ) : null}

      <SecondaryButton label={t("✦ 다음 할 일 · 남은 음식 보관법 묻기")} fg={color.cookText} onPress={() => setHelper(true)} />
      <SecondaryButton label={t("이용후기 쓰기")} icon="create-outline" fg={color.cookText} onPress={() => leave({ pathname: "/recipe/[id]", params: { id: String(r.id), review: "1" } })} />
      <PrimaryButton label={t("홈으로")} tone="light" accent={false} loading={leaving || photo?.state === "uploading"} onPress={() => leave("/")} />
      <AiHelperSheet recipe={r} visible={helper} onClose={() => setHelper(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: color.cookLine, borderRadius: radius.card, padding: 16, gap: 12 },
  btn: { flex: 1, backgroundColor: "transparent", borderWidth: 1, borderColor: color.cookLine },
  photo: { width: "100%", aspectRatio: 1, borderRadius: radius.small },
  photoBadge: { position: "absolute", left: 10, bottom: 10, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  stars: { flexDirection: "row", justifyContent: "space-between" },
  star: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  nextRow: { flexDirection: "row", alignItems: "center" },
  nextImg: { width: 64, height: 64 },
});
