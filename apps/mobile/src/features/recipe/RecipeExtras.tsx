import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Switch } from "@/ui/Switch";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Ic, Ionicons, StarRow } from "@/ui/Icon";
import type { AiSubstituteResult, PublicCook, RecipeDetail, ReportTarget } from "@sotdam/shared";
import { nutritionSourceLabel, t } from "@sotdam/shared";
import { api, errorKind, errorMessage } from "@/lib/api";
import { badgeLabel, dayLabel } from "@/lib/labels";
import { haptic } from "@/lib/haptics";
import { pickMedia, VIDEO_MAX_BYTES, type PickedMedia } from "@/lib/media";
import { requireLogin, useUser } from "@/lib/session";
import { uploadImage, uploadVideo } from "@/lib/upload";
import { useAsync } from "@/lib/useAsync";
import { IconButton, PrimaryButton, SecondaryButton, TextButton } from "@/ui/Button";
import { ConfirmCard } from "@/ui/Confirm";
import { Field } from "@/ui/Field";
import { ResultCard } from "@/ui/ResultCard";
import { Sheet } from "@/ui/Sheet";
import { EmptyState, ErrorState, Skeleton } from "@/ui/States";
import { Text } from "@/ui/Text";
import { color, ember, glass, radius, size, usePalette } from "@/ui/theme";

// ───────── 1인분 영양(추정) ─────────
export function NutritionCard({ r }: { r: RecipeDetail }) {
  const p = usePalette();
  const n = r.perServing ?? (r.nutrition ? { kcal: r.nutrition.kcal, carbs: r.nutrition.carbs, protein: r.nutrition.protein, fat: r.nutrition.fat, sodiumMg: r.nutrition.sodiumMg } : null);
  if (!n) return null;
  const est = r.nutritionAuto || !r.nutrition;
  const cells: [string, string][] = [
    [t("열량"), `${Math.round(n.kcal)}kcal`],
    [t("탄수화물"), `${Math.round(n.carbs)}g`],
    [t("단백질"), `${Math.round(n.protein)}g`],
    [t("지방"), `${Math.round(n.fat)}g`],
    [t("나트륨"), `${Math.round(n.sodiumMg)}mg`],
  ];
  return (
    <View style={[styles.card, glass(p)]} accessibilityLabel={`${est ? t("1인분 영양 추정") : t("1인분 영양")}, ${cells.map((c) => c.join(" ")).join(", ")}`}>
      <View style={styles.rowBetween}>
        <Text variant="bodyBold">{t("1인분 영양")}</Text>
        {est ? (
          <Text variant="caption" color={p.muted}>
            {t("추정")}
          </Text>
        ) : null}
      </View>
      <View style={styles.nutriRow}>
        {cells.map(([k, v]) => (
          <View key={k} style={styles.nutriCell}>
            <Text variant="bodyBold">{v}</Text>
            <Text variant="caption" color={p.muted}>
              {k}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="caption" color={p.muted}>
        {est ? t("재료 그램으로 계산한 근사값이에요(USDA·식약처 기준).") : nutritionSourceLabel(r.nutrition?.source)}
      </Text>
    </View>
  );
}

// ───────── 나만 보는 메모 ─────────
export function NoteCard({ recipeId }: { recipeId: number }) {
  const p = usePalette();
  const user = useUser();
  const note = useAsync(() => api.notes.get(recipeId), [recipeId, user?.id], !!user);
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const value = text ?? note.data?.text ?? "";
  const dirty = text !== null && text !== (note.data?.text ?? "");
  if (!user) return null;
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.notes.save(recipeId, value);
      note.reload();
      setText(null);
      haptic.tap();
      setMsg(t("저장했어요"));
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[styles.card, glass(p)]}>
      <View style={styles.rowBetween}>
        <Text variant="bodyBold">
          <Ionicons name="lock-closed-outline" size={14} /> {t("나만 보는 메모")}
        </Text>
        {dirty ? <TextButton label={busy ? t("저장 중…") : t("저장")} onPress={save} /> : null}
      </View>
      <Field placeholder={t("예: 소금은 반만 넣었더니 딱 좋았어요")} value={value} onChangeText={setText} multiline maxLength={2000} />
      {msg ? (
        <Text variant="caption" color={p.muted} accessibilityLiveRegion="polite">
          {msg}
        </Text>
      ) : null}
    </View>
  );
}

// ───────── 재료 시트: 대체 재료 + 재료 사전 ─────────
export function IngredientSheet({ recipeId, ingredient, onClose }: { recipeId: number; ingredient: { name: string; slug?: string } | null; onClose: () => void }) {
  const p = usePalette();
  const [res, setRes] = useState<AiSubstituteResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setRes(null);
    setErr(null);
  }, [ingredient?.name]);
  const ask = async () => {
    if (!ingredient) return;
    setBusy(true);
    setErr(null);
    try {
      setRes(await api.ai.substitute(recipeId, ingredient.name));
    } catch (e) {
      if (errorKind(e) === "limit") {
        onClose();
        router.push({ pathname: "/paywall", params: { reason: "ai" } });
        return;
      }
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={!!ingredient} onClose={onClose}>
      <Text variant="h2">{ingredient?.name}</Text>
      <ScrollView style={{ maxHeight: 380 }}>
        <View style={{ gap: 10 }}>
          {res ? (
            res.options.length ? (
              res.options.map((o) => (
                <View key={o.name} style={[styles.card, glass(p)]}>
                  <View style={styles.rowBetween}>
                    <Text variant="bodyBold">{o.name}</Text>
                    <Text variant="caption" color={p.muted}>
                      {o.ratio}
                    </Text>
                  </View>
                  {o.note ? (
                    <Text variant="body" color={p.muted}>
                      {o.note}
                    </Text>
                  ) : null}
                </View>
              ))
            ) : (
              <Text variant="body" color={p.muted}>
                {t("마땅한 대체 재료를 찾지 못했어요.")}
              </Text>
            )
          ) : busy ? (
            <Skeleton height={80} />
          ) : (
            <Text variant="body" color={p.muted}>
              {t("이 재료가 없나요? 대신 쓸 수 있는 재료를 찾아 드려요.")}
            </Text>
          )}
          {res ? (
            <Text variant="caption" color={p.muted}>
              {res.engine === "AI" ? t("AI가 고른 제안이에요. 맛과 식감은 조금 달라질 수 있어요.") : t("재료 사전 기준 제안이에요.")}
            </Text>
          ) : null}
          {err ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {err}
            </Text>
          ) : null}
        </View>
      </ScrollView>
      {!res ? <PrimaryButton label={t("대체 재료 찾기")} onPress={ask} loading={busy} /> : null}
      {ingredient?.slug ? (
        <SecondaryButton
          label={t("손질·보관·가격 보기")}
          icon="book-outline"
          onPress={() => {
            onClose();
            router.push({ pathname: "/ingredients/[slug]", params: { slug: ingredient.slug! } });
          }}
        />
      ) : null}
    </Sheet>
  );
}

// ───────── 공개 조리 인증(후기) ─────────
export function CookReviews({ r, onReport, openWrite = 0 }: { r: RecipeDetail; onReport: (t: { type: ReportTarget; id: number }) => void; /** 값이 커질 때마다 쓰기 창을 연다(위쪽 '후기 쓰기' · AI 도우미) */ openWrite?: number }) {
  const p = usePalette();
  const user = useUser();
  const list = useAsync(() => api.recipes.cooks(r.id), [r.id, user?.id]);
  const [items, setItems] = useState<PublicCook[] | null>(null);
  const [write, setWrite] = useState(false);
  const [editing, setEditing] = useState<PublicCook | undefined>();
  const [removing, setRemoving] = useState<PublicCook | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const mine = list.data?.mine ?? undefined;
  const startWrite = (c?: PublicCook) => {
    if (!requireLogin(t("후기를 남기려면 로그인이 필요해요."))) return;
    setEditing(c);
    setWrite(true);
  };
  const opened = useRef(0);
  useEffect(() => {
    if (!openWrite || opened.current === openWrite || list.loading) return; // 내 후기가 있는지 안 다음에 연다
    opened.current = openWrite;
    startWrite(mine);
  }, [openWrite, list.loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async () => {
    if (!removing) return;
    setDelBusy(true);
    setDelMsg(null);
    try {
      await api.cooks.remove(removing.id);
      haptic.success();
      setRemoving(null);
      list.reload();
    } catch (e) {
      setDelMsg(errorMessage(e));
    } finally {
      setDelBusy(false);
    }
  };
  const [video, setVideo] = useState<string | null>(null);
  useEffect(() => {
    if (list.data) setItems(list.data.items);
  }, [list.data]);

  const like = async (c: PublicCook) => {
    if (!requireLogin(t("좋아요는 로그인하면 누를 수 있어요."))) return;
    haptic.tap();
    const on = !c.likedByMe;
    setItems((l) => l?.map((x) => (x.id === c.id ? { ...x, likedByMe: on, likes: x.likes + (on ? 1 : -1) } : x)) ?? l);
    try {
      if (on) await api.cooks.like(c.id);
      else await api.cooks.unlike(c.id);
    } catch {
      setItems((l) => l?.map((x) => (x.id === c.id ? c : x)) ?? l);
    }
  };

  return (
    <View style={{ gap: 12, marginTop: 8 }}>
      <View style={styles.rowBetween}>
        <Text variant="h2" accessibilityRole="header">{t("이용후기")}{list.data ? ` ${list.data.total}` : ""}</Text>
        <TextButton label={mine ? t("내 후기 고치기") : t("후기 쓰기")} onPress={() => startWrite(mine)} />
      </View>
      {list.data?.ratingCount ? (
        <Text variant="body" color={p.muted}>
          <Ic name="starFill" size={14} color={p.star} />
          <Text variant="bodyBold">{list.data.rating.toFixed(1)}</Text>
          {`, ${t("{n}명이 별점을 남겼어요", { n: list.data.ratingCount })}`}
        </Text>
      ) : null}
      {list.loading && !items ? (
        <Skeleton height={120} />
      ) : list.error && !items ? (
        <ErrorState error={list.error} onRetry={list.reload} compact />
      ) : items && items.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {items.map((c) => (
            <View key={c.id} style={[styles.review, glass(p)]}>
              {c.photoUrl || c.videoUrl ? (
                <Pressable
                  onPress={() => (c.videoUrl ? setVideo(c.videoUrl) : undefined)}
                  disabled={!c.videoUrl}
                  accessibilityRole={c.videoUrl ? "button" : "image"}
                  accessibilityLabel={c.videoUrl ? t("후기 영상 보기") : t("{name}님의 요리 사진", { name: c.user.displayName })}
                  style={[styles.reviewMedia, { backgroundColor: p.surface }]}
                >
                  {c.photoUrl ? <Image source={{ uri: c.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                  {c.videoUrl ? (
                    <View style={styles.play}>
                      <Ionicons name="play" size={22} color="#fff" />
                    </View>
                  ) : null}
                </Pressable>
              ) : null}
              <View style={styles.rowBetween}>
                <Text variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
                  {c.user.displayName}
                  {c.user.badge ? <Text variant="caption" color={p.muted}>{`  ${badgeLabel[c.user.badge]}`}</Text> : null}
                </Text>
                {c.rating ? <StarRow n={c.rating} /> : null}
              </View>
              {c.comment ? (
                <Text variant="body" numberOfLines={8}>
                  {c.comment}
                </Text>
              ) : null}
              {c.creatorReply ? (
                <View style={[styles.reply, { backgroundColor: p.surface }]}>
                  <Text variant="caption" color={p.muted}>
                    {t("크리에이터 답글")}
                  </Text>
                  <Text variant="caption" numberOfLines={3}>
                    {c.creatorReply.text}
                  </Text>
                </View>
              ) : null}
              <View style={styles.reviewFoot}>
                <Text variant="caption" color={p.muted} style={{ flex: 1 }}>
                  {dayLabel(c.createdAt, false)}
                </Text>
                <Pressable onPress={() => like(c)} accessibilityRole="button" accessibilityState={{ selected: c.likedByMe }} accessibilityLabel={t("좋아요 {n}개", { n: c.likes })} style={styles.small}>
                  <Ionicons name={c.likedByMe ? "heart" : "heart-outline"} size={20} color={p.text} />
                  <Text variant="caption">{c.likes}</Text>
                </Pressable>
                {c.mine ? (
                  <>
                    <Pressable onPress={() => startWrite(c)} accessibilityRole="button" accessibilityLabel={t("내 후기 고치기")} style={styles.small}>
                      <Ionicons name="create-outline" size={19} color={p.text} />
                    </Pressable>
                    <Pressable onPress={() => (setDelMsg(null), setRemoving(c))} accessibilityRole="button" accessibilityLabel={t("내 후기 지우기")} style={styles.small}>
                      <Ionicons name="trash-outline" size={18} color={p.muted} />
                    </Pressable>
                  </>
                ) : (
                  <Pressable onPress={() => onReport({ type: "COOK", id: c.id })} accessibilityRole="button" accessibilityLabel={t("이 후기 신고")} style={styles.small}>
                    <Ionicons name="flag-outline" size={18} color={p.muted} />
                  </Pressable>
                )}
              </View>
            </View>
          ))}
        </ScrollView>
      ) : (
        <EmptyState icon="camera-outline" title={t("아직 후기가 없어요")} body={t("만들어 봤다면 맛은 어땠는지 첫 후기를 남겨 주세요.")} />
      )}
      <WriteReviewSheet
        recipeId={r.id}
        initial={editing}
        visible={write}
        onClose={() => setWrite(false)}
        onDone={() => {
          setWrite(false);
          list.reload();
        }}
      />
      <VideoSheet url={video} onClose={() => setVideo(null)} />
      <Sheet visible={!!removing} onClose={() => setRemoving(null)}>
        <ConfirmCard
          title={t("이 후기를 지울까요?")}
          points={[t("글과 별점, 사진과 영상이 함께 사라져요."), t("지운 뒤에는 되돌릴 수 없어요.")]}
          confirmLabel={t("지우기")}
          onConfirm={remove}
          onCancel={() => setRemoving(null)}
          busy={delBusy}
          note={delMsg}
        />
      </Sheet>
    </View>
  );
}

function VideoSheet({ url, onClose }: { url: string | null; onClose: () => void }) {
  return (
    <Sheet visible={!!url} onClose={onClose}>
      {url ? <InlineVideo url={url} /> : null}
      <SecondaryButton label={t("닫기")} onPress={onClose} />
    </Sheet>
  );
}

function InlineVideo({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const player = useVideoPlayer(url, (pl) => {
    pl.loop = true;
    pl.play();
  });
  useEffect(() => {
    const sub = player.addListener("statusChange", (e) => {
      if (e.status === "error") setFailed(true);
    });
    return () => sub.remove();
  }, [player]);
  if (failed) return <EmptyState icon="videocam-off-outline" title={t("영상을 불러오지 못했어요")} body={t("잠시 뒤에 다시 볼 수 있어요.")} />;
  return <VideoView player={player} style={{ width: "100%", aspectRatio: 9 / 12, borderRadius: radius.small, backgroundColor: "#000" }} nativeControls contentFit="contain" />;
}

export function WriteReviewSheet({ recipeId, initial, visible, onClose, onDone }: { recipeId: number; initial?: PublicCook; visible: boolean; onClose: () => void; onDone: () => void }) {
  const p = usePalette();
  const [rating, setRating] = useState<number>();
  const [comment, setComment] = useState("");
  const [media, setMedia] = useState<PickedMedia | null>(null);
  // 고칠 때: 전에 올린 사진 · 영상을 그대로 두는지
  const [keep, setKeep] = useState(false);
  const [isPublic, setPublic] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setRating(initial?.rating ?? undefined);
      setComment(initial?.comment ?? "");
      setKeep(!!(initial?.photoUrl || initial?.videoUrl));
      setMedia(null);
      setPublic(true);
      setMsg(null);
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (camera: boolean) => {
    const m = await pickMedia({ camera, video: true });
    if (!m) return;
    if (m.kind === "video" && m.bytes && m.bytes > VIDEO_MAX_BYTES) return setMsg(t("영상은 100MB까지 올릴 수 있어요. 더 짧게 찍어 주세요."));
    setMsg(null);
    setMedia(m);
  };

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      let photoUploadId: string | undefined;
      let videoUploadId: string | undefined;
      if (media?.kind === "image") photoUploadId = (await uploadImage(media.uri, "COOK_PHOTO")).id;
      if (media?.kind === "video") videoUploadId = (await uploadVideo(media.uri, "COOK_VIDEO", media.mime)).id;
      const b = { rating, comment: comment.trim() || undefined, photoUploadId, videoUploadId, public: isPublic };
      if (initial) await api.cooks.update(initial.id, { ...b, removeMedia: !keep });
      else await api.cooks.createV3({ recipeId, ...b });
      haptic.success();
      onDone();
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">{initial ? t("내 후기 고치기") : t("이용후기 쓰기")}</Text>
      <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={t("별점")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => setRating(n)} accessibilityRole="radio" accessibilityState={{ checked: rating === n }} accessibilityLabel={t("별 {n}개", { n })} style={styles.star}>
              <Ionicons name={rating && n <= rating ? "star" : "star-outline"} size={32} color={rating && n <= rating ? ember.star : p.muted} />
            </Pressable>
          ))}
        </View>
        <Field placeholder={t("맛은 어땠는지, 바꿔 본 재료나 알려 주고 싶은 점을 적어 주세요.")} value={comment} onChangeText={setComment} maxLength={500} multiline />
        {media ? (
          <View style={[styles.preview, { backgroundColor: p.surface }]}>
            {media.kind === "image" ? (
              <Image source={{ uri: media.uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={t("고른 사진")} />
            ) : (
              <View style={{ alignItems: "center", gap: 6 }}>
                <Ionicons name="videocam" size={32} color={p.text} />
                <Text variant="caption">{t("영상을 골랐어요")}{media.durationMs ? t(", {n}초", { n: Math.round(media.durationMs / 1000) }) : ""}</Text>
              </View>
            )}
            <View style={styles.removeMedia}>
              <IconButton icon="close" label={t("사진·영상 빼기")} onPress={() => setMedia(null)} bg="rgba(0,0,0,0.5)" fg="#fff" />
            </View>
          </View>
        ) : keep ? (
          <View style={[styles.preview, { backgroundColor: p.surface }]}>
            {initial?.photoUrl ? (
              <Image source={{ uri: initial.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={t("전에 올린 사진")} />
            ) : (
              <Ionicons name="videocam" size={32} color={p.text} />
            )}
            <View style={styles.removeMedia}>
              <IconButton icon="close" label={t("사진·영상 빼기")} onPress={() => setKeep(false)} bg="rgba(0,0,0,0.5)" fg="#fff" />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <SecondaryButton label={t("찍기")} icon="camera-outline" onPress={() => pick(true)} style={{ flex: 1 }} />
            <SecondaryButton label={t("사진·영상 고르기")} icon="images-outline" onPress={() => pick(false)} style={{ flex: 1 }} />
          </View>
        )}
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text variant="bodyBold">{t("모두에게 보여 주기")}</Text>
            <Text variant="caption" color={p.muted}>
              {t("끄면 내 요리 기록에만 남아요.")}
            </Text>
          </View>
          <Switch value={isPublic} onValueChange={setPublic} accessibilityLabel={t("후기 공개")} />
        </View>
        {msg ? (
          <Text variant="body" color={p.muted} accessibilityRole="alert">
            {msg}
          </Text>
        ) : null}
      </ScrollView>
      <PrimaryButton label={busy ? t("올리는 중") : initial ? t("고친 후기 저장하기") : t("후기 남기기")} onPress={submit} loading={busy} disabled={!rating && !comment.trim() && !media && !keep} />
      {busy && media?.kind === "video" ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator />
          <Text variant="caption" color={p.muted}>
            {t("영상은 조금 오래 걸려요")}
          </Text>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 16, gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nutriRow: { flexDirection: "row", justifyContent: "space-between" },
  nutriCell: { alignItems: "center", flex: 1 },
  review: { width: 240, borderRadius: radius.card, padding: 12, gap: 6 },
  reviewMedia: { width: "100%", aspectRatio: 1.3, borderRadius: radius.small, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  play: { width: 44, height: 44, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" },
  reply: { borderRadius: 10, padding: 8, gap: 2 },
  reviewFoot: { flexDirection: "row", alignItems: "center" },
  small: { minWidth: size.touchMin, minHeight: size.touchMin, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  stars: { flexDirection: "row", justifyContent: "space-between" },
  star: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  preview: { width: "100%", aspectRatio: 1.6, borderRadius: radius.small, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  removeMedia: { position: "absolute", top: 8, right: 8 },
});
