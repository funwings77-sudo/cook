"use client";

import { useState } from "react";
import type { Category, DishInfo } from "@sotdam/shared";
import { Cover } from "./Cover";

/**
 * 요리하기의 실제 사진(DESIGN §22.1): 자르지 않고 원본 비율 그대로, 색 보정 · 비네트 없이.
 * 원본이 작은 사진은 두 배까지만 키운다(그 이상은 흐려진다). 못 여는 사진은 그림 표지로.
 */
export function StepPhoto({ src, alt, category, dish, caption, eager, className = "" }: {
  src: string; alt: string; category: Category; dish: DishInfo; caption?: string; eager?: boolean; className?: string;
}) {
  const [width, setWidth] = useState<number>();
  const [broken, setBroken] = useState(false);
  const read = (el: HTMLImageElement | null) => { if (el?.complete && el.naturalWidth > 0) setWidth(el.naturalWidth); };
  return (
    <figure className={`relative flex w-full justify-center overflow-hidden rounded-[20px] bg-cook-card ${broken ? "aspect-video" : width ? "" : "aspect-[3/2]"} ${className}`}>
      {broken ? <Cover alt={alt} category={category} dish={dish} iconSize={48} /> : (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={read} src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async"
          onLoad={(e) => read(e.currentTarget)} onError={() => setBroken(true)}
          className="block h-auto max-h-[52dvh] w-full object-contain" style={{ maxWidth: width ? width * 2 : undefined }} />
      )}
      {caption && <figcaption className="absolute bottom-2 left-2 rounded-[9px] bg-black/55 px-3 py-1 text-[13px] font-semibold text-white">{caption}</figcaption>}
    </figure>
  );
}
