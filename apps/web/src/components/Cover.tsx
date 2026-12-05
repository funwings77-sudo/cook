"use client";

import { useState } from "react";
import type { Category } from "@sotdam/shared";
import { BreadIcon, JarIcon, PotIcon } from "./Icons";

const tone: Record<Category, string> = {
  COOKING: "bg-tile-cream",
  BAKING: "bg-tile-butter",
  FERMENTATION: "bg-tile-sage",
};

/** API가 준 사진(coverUrl)을 쓰고, 없거나 깨지면 차분한 그림 자리표시로 바꾼다. */
export function Cover({ src, alt, category = "COOKING", className = "", iconSize = 40 }: { src?: string | null; alt: string; category?: Category; className?: string; iconSize?: number }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} className={`h-full w-full object-cover ${className}`} />
    );
  }
  const Icon = category === "BAKING" ? BreadIcon : category === "FERMENTATION" ? JarIcon : PotIcon;
  return (
    <div role="img" aria-label={alt} className={`flex h-full w-full items-center justify-center ${tone[category]} text-muted ${className}`}>
      <Icon size={iconSize} strokeWidth={1.4} />
    </div>
  );
}
