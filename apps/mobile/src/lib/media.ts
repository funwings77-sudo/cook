import * as ImagePicker from "expo-image-picker";
import { compressImage } from "./upload";

export type PickedMedia = { uri: string; kind: "image" | "video"; mime: string; bytes?: number; durationMs?: number };

/**
 * 사진(또는 영상)을 고른다. 권한이 없거나 취소하면 null.
 * 사진은 긴 변 2000px·JPEG로 줄여서 돌려준다.
 */
export async function pickMedia(opts: { camera?: boolean; video?: boolean; square?: boolean } = {}): Promise<PickedMedia | null> {
  const perm = opts.camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const o: ImagePicker.ImagePickerOptions = {
    mediaTypes: opts.video ? ["images", "videos"] : ["images"],
    quality: 0.9,
    allowsEditing: !!opts.square && !opts.video,
    aspect: opts.square ? [1, 1] : undefined,
    videoMaxDuration: 60,
  };
  const res = opts.camera ? await ImagePicker.launchCameraAsync(o) : await ImagePicker.launchImageLibraryAsync(o);
  const a = res.canceled ? undefined : res.assets[0];
  if (!a) return null;
  if (a.type === "video") {
    return { uri: a.uri, kind: "video", mime: a.mimeType ?? "video/mp4", bytes: a.fileSize, durationMs: a.duration ?? undefined };
  }
  const uri = await compressImage(a.uri, a.width, a.height);
  return { uri, kind: "image", mime: "image/jpeg" };
}

export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
