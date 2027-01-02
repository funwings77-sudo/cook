"use client";

import { Cover } from "@/components/Cover";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AdSlot, Short } from "@sotdam/shared";
import { serverWord, t } from "@sotdam/shared";
import { api } from "@/lib/api";
import { askLogin } from "@/lib/askLogin";
import { useAuth } from "@/lib/auth";
import { EmptyState, ErrorState } from "@/components/states";
import { PageHead, useAction } from "@/components/v3ui";
import { BackCircle } from "@/components/TopBar";
import { HeartIcon, PlayIcon, SpeakerIcon } from "@/components/Icons";

type Item = Short | AdSlot;
const isAd = (x: Item): x is AdSlot => (x as AdSlot).kind === "AD";

/** 세로로 한 장씩 넘기는 숏폼. 화면에 60% 이상 보이면 소리 없이 자동 재생한다. */
export function ShortsClient() {
  const [items, setItems] = useState<Item[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [muted, setMuted] = useState(true);
  const [reduced, setReduced] = useState(false);
  const loadingRef = useRef(false);

  useEffect(() => { setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);

  const load = useCallback(async (c?: string) => {
    if (loadingRef.current) return;
    loadingRef.current = true; setLoading(true); setError(null);
    try {
      const p = await api.shorts.feed(c);
      setItems((xs) => {
        const key = (x: Item) => (isAd(x) ? `ad-${x.impressionId}` : x.id);
        const seen = new Set(xs.map(key));
        return [...xs, ...p.items.filter((x) => !seen.has(key(x)))];
      });
      setCursor(p.nextCursor);
      if (!p.nextCursor) setDone(true);
    } catch (e) { setError(e); } finally { loadingRef.current = false; setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const onNear = useCallback((i: number) => { if (!done && cursor && i >= items.length - 3) void load(cursor); }, [done, cursor, items.length, load]);

  if (!items.length) {
    return (
      <main className="mx-auto max-w-md px-5 pb-32 pt-3">
        <PageHead title={t("숏폼")} soft={t("짧게 보고")} strong={t("바로 따라 해요")} />
        <div className="mt-6">
          {loading || (!error && !done) ? <div className="skeleton aspect-[9/16] w-full rounded-[20px]" aria-busy="true" aria-label={t("불러오는 중이에요")} />
            : error ? <ErrorState error={error} onRetry={() => load()} />
            : <EmptyState emoji="🎬" title={t("아직 영상이 없어요")} body={t("요리 단계 영상과 인증 영상이 올라오면 여기서 볼 수 있어요.")} />}
        </div>
      </main>
    );
  }

  return (
    <div className="relative">
    <div className="absolute left-4 top-4 z-10"><BackCircle /></div>
    <main aria-label={t("숏폼")} className="mx-auto h-[calc(100dvh-104px)] max-w-md snap-y snap-mandatory overflow-y-auto overscroll-contain">
      <h1 className="sr-only">{t("숏폼")}</h1>
      {items.map((it, i) => (
        <section key={isAd(it) ? `ad-${it.impressionId}` : it.id} className="relative flex h-full snap-start snap-always items-center justify-center p-2">
          {isAd(it) ? <AdItem ad={it} /> : <ShortItem s={it} index={i} muted={muted} setMuted={setMuted} reduced={reduced} onVisible={onNear} />}
        </section>
      ))}
      <div className="flex h-24 snap-start items-center justify-center text-[14px] text-muted">
        {loading ? t("더 불러오는 중…") : error ? <button type="button" onClick={() => load(cursor)} className="min-h-12 font-bold underline">{t("다시 불러오기")}</button> : done ? t("다 봤어요") : ""}
      </div>
    </main>
    </div>
  );
}

function ShortItem({ s: initial, index, muted, setMuted, reduced, onVisible }: { s: Short; index: number; muted: boolean; setMuted: (m: boolean) => void; reduced: boolean; onVisible: (i: number) => void }) {
  const { user } = useAuth();
  const ref = useRef<HTMLVideoElement>(null);
  const [s, setS] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const act = useAction();

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.intersectionRatio >= 0.6) {
        onVisible(index);
        if (!reduced) void v.play().then(() => setPlaying(true), () => setPlaying(false));
      } else { v.pause(); setPlaying(false); }
    }, { threshold: [0, 0.6, 1] });
    io.observe(v);
    return () => io.disconnect();
  }, [index, reduced, onVisible]);
  useEffect(() => { if (ref.current) ref.current.muted = muted; }, [muted]);

  async function like() {
    if (!user) { askLogin(); return; }
    const next = !s.likedByMe;
    if (user) setS((x) => ({ ...x, likedByMe: next, likes: x.likes + (next ? 1 : -1) }));
    const ok = await act.run(async () => { if (next) await api.shorts.like(s.id); else await api.shorts.unlike(s.id); return true; });
    if (!ok && user) setS((x) => ({ ...x, likedByMe: !next, likes: x.likes + (next ? -1 : 1) }));
  }
  function togglePlay() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) void v.play().then(() => setPlaying(true), () => undefined); else { v.pause(); setPlaying(false); }
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[20px] bg-black text-white">
      <video ref={ref} src={s.videoUrl} poster={s.posterUrl} loop playsInline muted={muted} preload="metadata" onClick={togglePlay}
        className="h-full w-full object-cover" aria-label={s.caption} />
      {s.videoUrl?.endsWith("#ai") && <span className="absolute left-3 top-3 rounded-[9px] bg-black/55 px-3 py-1 text-[13px] font-semibold">{t("AI로 만든 영상")}</span>}
      {!playing && (
        <button type="button" onClick={togglePlay} aria-label={t("재생")} className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-[20px] bg-black/50 text-white"><PlayIcon size={24} /></button>
      )}
      <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? t("소리 켜기") : t("소리 끄기")} aria-pressed={!muted}
        className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-[14px] bg-black/45 text-xl"><SpeakerIcon on={!muted} size={22} /></button>
      <div className="absolute bottom-24 right-3 flex flex-col items-center gap-1">
        <button type="button" onClick={like} aria-pressed={s.likedByMe} aria-label={t("좋아요 {n}개", { n: s.likes })} className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-black/45">
          <HeartIcon size={24} filled={s.likedByMe} />
        </button>
        <span className="text-[13px] font-bold">{s.likes}</span>
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pt-16">
        <p className="text-[13px] font-semibold text-white/80">{s.kind === "COOK" ? t("만든 사람 인증") : t("요리 단계")}, {serverWord(s.author.displayName)}</p>
        <p className="mt-0.5 line-clamp-2 text-[16px] font-bold">{s.caption}</p>
        <Link href={`/recipes/${s.recipe.slug}`} className="mt-2 inline-flex min-h-12 items-center rounded-[15px] bg-white px-5 font-bold text-ink">{t("레시피 보기")}, {s.recipe.title}</Link>
        {act.error ? <p role="alert" className="mt-1 text-[13px]">{t("좋아요를 하지 못했어요.")}</p> : null}
      </div>
    </div>
  );
}

function AdItem({ ad }: { ad: AdSlot }) {
  const router = useRouter();
  function open() {
    void api.ads.click(ad.impressionId).catch(() => undefined);
    if (ad.landingRecipeId) router.push(`/recipes/${ad.landingRecipeId}`);
    else if (ad.landingProductId) router.push(`/shop#product-${ad.landingProductId}`);
  }
  return (
    <button type="button" onClick={open} className="relative h-full w-full overflow-hidden rounded-[20px] bg-stone text-left">
      <Cover src={ad.imageUrl} alt={ad.title} food={false} iconSize={72} dish={{ title: ad.title }} />
      <span className="absolute left-3 top-3 rounded-[9px] bg-white/90 px-3 py-1 text-[13px] font-bold text-ink">{ad.label ?? t("광고")}</span>
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pt-16 text-white">
        <span className="block text-[13px] text-white/80">{t("광고")}, {serverWord(ad.advertiser)}</span>
        <span className="block text-[17px] font-bold">{ad.title}</span>
      </span>
    </button>
  );
}
