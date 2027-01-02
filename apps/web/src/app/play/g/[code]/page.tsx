import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { tk } from "@sotdam/shared";
import { GAME_LOCALES, gameOf, gameWord } from "@sotdam/shared/games";
import { localeMeta, serverI18n } from "@/lib/serverLocale";
import { GameClient } from "./GameClient";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const g = gameOf((await params).code);
  const { locale } = await serverI18n();
  return g && GAME_LOCALES.includes(locale) ? { title: await gameWord(locale, g.title), description: await gameWord(locale, g.desc) } : localeMeta({ title: tk("놀이방") });
}

export default async function GamePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ quest?: string; dish?: string }> }) {
  const { code } = await params, { quest, dish } = await searchParams;
  if (!gameOf(code)) notFound();
  return <GameClient key={code} code={code} quest={quest && /^[0-5]$/.test(quest) ? +quest : undefined} want={dish} />;
}
