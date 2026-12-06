import type { Upload, UploadPurpose } from "@sotdam/shared";
import { t } from "@sotdam/shared";
import { api } from "./api";

const IMAGE_MAX = 10 * 1024 * 1024;
const VIDEO_MAX = 500 * 1024 * 1024;

/** 파일 하나를 올리고 Upload(id·url)를 돌려준다. 크기·형식은 서버도 검사하지만 먼저 쉬운 말로 막는다. */
export async function uploadFile(file: File, purpose: UploadPurpose): Promise<Upload> {
  const isVideo = file.type.startsWith("video/");
  if (isVideo && file.size > VIDEO_MAX) throw new Error(t("영상은 500MB까지 올릴 수 있어요."));
  if (!isVideo && file.size > IMAGE_MAX) throw new Error(t("사진은 10MB까지 올릴 수 있어요."));
  const form = new FormData();
  form.append("file", file);
  form.append("purpose", purpose);
  return api.uploads.create(form);
}
