import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { Upload, UploadPurpose } from "@sotdam/shared";
import { api } from "./api";

/** 긴 변이 2000px를 넘으면 줄이고 JPEG(0.8)로 압축한다. */
export async function compressImage(uri: string, width?: number, height?: number): Promise<string> {
  const MAX = 2000;
  const ctx = ImageManipulator.manipulate(uri);
  if (width && height && Math.max(width, height) > MAX) {
    ctx.resize(width >= height ? { width: MAX } : { height: MAX });
  } else if (!width || !height) {
    ctx.resize({ width: MAX });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return out.uri;
}

/** RN FormData: file은 { uri, name, type } 객체. */
export async function uploadImage(uri: string, purpose: UploadPurpose): Promise<Upload> {
  const form = new FormData();
  form.append("file", { uri, name: `${purpose.toLowerCase()}-${Date.now()}.jpg`, type: "image/jpeg" } as unknown as Blob);
  form.append("purpose", purpose);
  return api.uploads.create(form);
}

/** 영상(mp4) 업로드 — COOK_VIDEO는 100MB까지. */
export async function uploadVideo(uri: string, purpose: UploadPurpose, mime = "video/mp4"): Promise<Upload> {
  const form = new FormData();
  form.append("file", { uri, name: `${purpose.toLowerCase()}-${Date.now()}.mp4`, type: mime } as unknown as Blob);
  form.append("purpose", purpose);
  return api.uploads.create(form);
}
