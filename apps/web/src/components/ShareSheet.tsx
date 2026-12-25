"use client";

import { useState } from "react";
import { t } from "@sotdam/shared";
import { Sheet } from "./Sheet";
import { CheckIcon, ShareIcon } from "./Icons";

/**
 * 공유 시트: X · Meta(Facebook) · 카카오톡 · LINE · Instagram · 링크 복사 (+ 기기 공유가 되면 '기기 공유').
 * - X · Facebook · LINE 은 각 서비스가 공개한 '공유 주소'로 새 창을 연다(로그인·글쓰기는 그 서비스 화면에서 사람이 한다).
 * - 카카오톡: NEXT_PUBLIC_KAKAO_JS_KEY 가 있으면 카카오 공유 SDK로 보내고, 없으면 기기 공유(휴대폰) → 링크 복사 순.
 * - Instagram 은 웹에서 글을 바로 넘기는 주소가 없어 기기 공유(휴대폰) → 링크 복사 + 안내.
 * 서비스 로고는 각 회사의 상표라 쓰지 않고, 이름과 글자 원으로 보여 준다.
 */
export type ShareTarget = { url: string; title: string; text?: string; imageUrl?: string | null };

const KAKAO_KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
const KAKAO_SDK = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js";

type KakaoSdk = {
  isInitialized: () => boolean;
  init: (key: string) => void;
  Share: { sendDefault: (o: unknown) => void };
};

function loadKakao(): Promise<KakaoSdk | null> {
  if (!KAKAO_KEY || typeof window === "undefined") return Promise.resolve(null);
  const w = window as unknown as { Kakao?: KakaoSdk };
  const ready = () => {
    if (w.Kakao && !w.Kakao.isInitialized()) w.Kakao.init(KAKAO_KEY);
    return w.Kakao ?? null;
  };
  if (w.Kakao) return Promise.resolve(ready());
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = KAKAO_SDK;
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onload = () => resolve(ready());
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}

const enc = encodeURIComponent;

export function ShareSheet({ open, onClose, target, onToast }: { open: boolean; onClose: () => void; target: ShareTarget; onToast: (msg: string) => void }) {
  const [copied, setCopied] = useState(false);
  const text = target.text ? `${target.title} — ${target.text}` : target.title;
  const canNative = typeof navigator !== "undefined" && typeof navigator.share === "function";

  function openWindow(href: string) {
    window.open(href, "_blank", "noopener,noreferrer,width=600,height=640");
    onClose();
  }
  async function copy(after?: string) {
    try {
      await navigator.clipboard.writeText(target.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      onToast(after ?? t("주소를 복사했어요."));
    } catch {
      onToast(t("복사하지 못했어요. 주소창의 주소를 길게 눌러 복사해 주세요."));
    }
  }
  /** 기기 공유 창(휴대폰) — 없거나 실패하면 링크 복사 + 안내 */
  async function nativeOr(after: string) {
    if (canNative) {
      try { await navigator.share({ title: target.title, text: target.text, url: target.url }); onClose(); return; }
      catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    await copy(after);
  }
  async function kakao() {
    const k = await loadKakao();
    if (k) {
      try {
        k.Share.sendDefault({
          objectType: "feed",
          content: {
            title: target.title,
            description: target.text ?? "",
            imageUrl: target.imageUrl ?? undefined,
            link: { mobileWebUrl: target.url, webUrl: target.url },
          },
          buttons: [{ title: t("레시피 보기"), link: { mobileWebUrl: target.url, webUrl: target.url } }],
        });
        onClose();
        return;
      } catch { /* 아래로 */ }
    }
    await nativeOr(t("링크를 복사했어요. 카카오톡 대화방에 붙여 넣어 주세요."));
  }

  const items: { key: string; label: string; glyph: string; bg: string; fg: string; onPress: () => void }[] = [
    { key: "x", label: "X", glyph: "X", bg: "#1f1810", fg: "#ffffff", onPress: () => openWindow(`https://x.com/intent/post?text=${enc(text)}&url=${enc(target.url)}`) },
    { key: "meta", label: "Facebook", glyph: "f", bg: "#f4ede2", fg: "#1f1810", onPress: () => openWindow(`https://www.facebook.com/sharer/sharer.php?u=${enc(target.url)}`) },
    { key: "kakao", label: t("카카오톡"), glyph: "K", bg: "#f4ede2", fg: "#1f1810", onPress: () => void kakao() },
    { key: "line", label: "LINE", glyph: "L", bg: "#f4ede2", fg: "#1f1810", onPress: () => openWindow(`https://social-plugins.line.me/lineit/share?url=${enc(target.url)}&text=${enc(text)}`) },
    { key: "ig", label: "Instagram", glyph: "I", bg: "#f4ede2", fg: "#1f1810", onPress: () => void nativeOr(t("링크를 복사했어요. 인스타그램 스토리나 DM에 붙여 넣어 주세요.")) },
  ];

  return (
    <Sheet open={open} onClose={onClose} title={t("공유하기")}>
      <ul className="grid grid-cols-3 gap-y-4">
        {items.map((it) => (
          <li key={it.key}>
            <button type="button" onClick={it.onPress} aria-label={t("{name}(으)로 공유", { name: it.label })}
              className="group flex w-full flex-col items-center gap-2 py-1 text-t3 font-medium">
              <span aria-hidden className="sd-press-inner flex h-14 w-14 items-center justify-center rounded-full border border-sd-stroke text-[22px] font-extrabold" style={{ backgroundColor: it.bg, color: it.fg }}>{it.glyph}</span>
              {it.label}
            </button>
          </li>
        ))}
        {canNative && (
          <li>
            <button type="button" onClick={() => void nativeOr(t("주소를 복사했어요."))} aria-label={t("기기 공유 열기")}
              className="group flex w-full flex-col items-center gap-2 py-1 text-t3 font-medium">
              <span aria-hidden className="sd-press-inner flex h-14 w-14 items-center justify-center rounded-full border border-sd-stroke bg-sd-neutral-weak"><ShareIcon size={22} /></span>
              {t("더 보기")}
            </button>
          </li>
        )}
      </ul>

      {/* 링크 복사: 주소 + 복사 버튼 */}
      <div className="mt-6 flex items-center gap-2 rounded-r4 border border-sd-stroke bg-sd-floating p-2 pl-4">
        <span className="min-w-0 flex-1 truncate text-t4 text-sd-fg-muted">{target.url}</span>
        <button type="button" onClick={() => void copy()} className="sd-press-sm inline-flex h-12 shrink-0 items-center gap-1.5 rounded-full bg-sd-brand-solid px-4 text-t4 font-bold text-sd-fg-on-brand">
          {copied ? <><CheckIcon size={16} /> {t("복사됨")}</> : t("URL 복사")}
        </button>
      </div>
    </Sheet>
  );
}
