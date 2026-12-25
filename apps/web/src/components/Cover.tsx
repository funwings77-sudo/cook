"use client";

import { useEffect, useRef, useState } from "react";
import { ACCENT_SPOTS, dishArt, dishPattern, type Category, type DishInfo } from "@sotdam/shared";
import { BreadIcon, JarIcon, PotIcon } from "./Icons";

/**
 * 사진 칸(DESIGN §11.2). API가 준 사진을 쓰고, 불러오는 동안은 따뜻한 크림색(또는 dominantColor)으로 채운 뒤
 * 0.3초 서서히 나타낸다. 없거나 깨지면 분류 그림 + 밝은 따뜻한 그라데이션(빈 회색 칸 금지).
 * food: 음식 사진이면 아주 약한 색 보정 + 가장자리 비네트(사람 얼굴·상품 사진에는 끈다). 기본은 category를 줬을 때 켠다.
 */
export function Cover({ src, alt, category, className = "", iconSize = 40, food, placeholder, eager, dish }: {
  src?: string | null; alt: string; category?: Category; className?: string; iconSize?: number;
  food?: boolean; placeholder?: string | null; eager?: boolean;
  /** 레시피면 넘긴다: 사진이 없을 때 요리 이름·종류에 맞춘 그림 표지(dishArt)를 그린다 */
  dish?: DishInfo;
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
  // 사진이 없으면 늘 그림 표지(레시피가 아니어도 이름(alt)으로 그림을 고른다) — 빈 칸·밋밋한 아이콘 금지
  if (dish || alt || category) {
    const art = dishArt({ ...(dish ?? { title: alt || null }), category: dish?.category ?? category });
    return (
      <span role="img" aria-label={alt || undefined} aria-hidden={alt ? undefined : true}
        className={`dish-art relative flex h-full w-full items-center justify-center overflow-hidden ${className}`}
        style={{ background: [dishPattern(art.pattern), `radial-gradient(circle at 50% 42%, ${art.from} 0%, ${art.to} 78%)`].filter(Boolean).join(", ") }}>
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(255,255,255,0.55),transparent_55%)]" />
        <span aria-hidden className="relative select-none leading-none drop-shadow-[0_6px_14px_rgba(90,50,10,0.25)]" style={{ fontSize: Math.round(iconSize * 1.5) }}>{art.emoji}</span>
        {art.accents.map((e, i) => (
          <span key={e} aria-hidden className="pointer-events-none absolute select-none leading-none opacity-90 drop-shadow-[0_4px_8px_rgba(90,50,10,0.25)]"
            style={{ left: ACCENT_SPOTS[i].left, top: ACCENT_SPOTS[i].top, fontSize: Math.round(iconSize * 0.62), transform: `translate(-50%,-50%) rotate(${ACCENT_SPOTS[i].rotate})` }}>{e}</span>
        ))}
      </span>
    );
  }
  const Icon = category === "BAKING" ? BreadIcon : category === "FERMENTATION" ? JarIcon : PotIcon;
  return (
    <span role="img" aria-label={alt || undefined} aria-hidden={alt ? undefined : true}
      className={`food-glyph flex h-full w-full items-center justify-center text-[#8a5200] ${className}`}>
      <Icon size={iconSize} strokeWidth={1.4} />
    </span>
  );
}
