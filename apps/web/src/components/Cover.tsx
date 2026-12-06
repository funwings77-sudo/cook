"use client";

import { useEffect, useRef, useState } from "react";
import type { Category } from "@sotdam/shared";
import { BreadIcon, JarIcon, PotIcon } from "./Icons";

/**
 * 사진 칸(DESIGN §11.2). API가 준 사진을 쓰고, 불러오는 동안은 따뜻한 갈색(또는 dominantColor)으로 채운 뒤
 * 0.3초 서서히 나타낸다. 없거나 깨지면 분류 그림 + 어두운 따뜻한 그라데이션(빈 회색 칸 금지).
 * food: 음식 사진이면 아주 약한 색 보정 + 가장자리 비네트(사람 얼굴·상품 사진에는 끈다). 기본은 category를 줬을 때 켠다.
 */
export function Cover({ src, alt, category, className = "", iconSize = 40, food, placeholder, eager }: {
  src?: string | null; alt: string; category?: Category; className?: string; iconSize?: number;
  food?: boolean; placeholder?: string | null; eager?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const isFood = food ?? category !== undefined;
  useEffect(() => { setBroken(false); setLoaded(false); }, [src]);
  // 서버 렌더 뒤 하이드레이션 전에 이미 다 받은 사진은 onLoad가 안 오므로 직접 확인한다.
  useEffect(() => { const el = ref.current; if (el?.complete && el.naturalWidth > 0) setLoaded(true); }, [src]);

  if (src && !broken) {
    return (
      <span className={`relative block h-full w-full overflow-hidden ${className}`} style={{ backgroundColor: placeholder || "var(--photo-placeholder)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={ref} src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async"
          onLoad={() => setLoaded(true)} onError={() => setBroken(true)}
          className={`photo-in h-full w-full object-cover ${isFood ? "food-photo" : ""} ${loaded ? "is-loaded" : ""}`} />
        {isFood && <span aria-hidden className="photo-vignette pointer-events-none absolute inset-0" />}
      </span>
    );
  }
  const Icon = category === "BAKING" ? BreadIcon : category === "FERMENTATION" ? JarIcon : PotIcon;
  return (
    <span role="img" aria-label={alt || undefined} aria-hidden={alt ? undefined : true}
      className={`food-glyph flex h-full w-full items-center justify-center text-[#d9b98a] ${className}`}>
      <Icon size={iconSize} strokeWidth={1.4} />
    </span>
  );
}
