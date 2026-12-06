"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ImportResult, RecipeDraft } from "@sotdam/shared";
import { t, localized } from "@sotdam/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { uploadFile } from "@/lib/upload";
import { PrimaryButton, Screen, SecondaryButton, inputCls } from "@/components/ui";
import { LoginPrompt, Skeleton } from "@/components/states";
import { ResultCard } from "@/components/Cards";
import { ActionError, FilePick, PageHead, useAction } from "@/components/v3ui";
import { RecipeEditor, emptyDraft } from "../RecipeEditor";

type Tab = "URL" | "TEXT" | "IMAGE";
const tabLabel: Record<Tab, string> = localized({ URL: "링크", TEXT: "글 붙여넣기", IMAGE: "사진" });
const engineLabel: Record<ImportResult["engine"], string> = localized({ STRUCTURED_DATA: "웹페이지 정보로 읽었어요", RULES: "규칙으로 읽었어요", AI: "AI가 읽었어요" });

export function ImportClient() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("URL");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const imp = useAction();
  const save = useAction();
  const usage = useAsync(() => api.ai.usage(), [user?.id], ready && !!user);

  async function run() {
    const res = await imp.run(async () => {
      if (tab === "URL") return api.myRecipes.import({ url: url.trim() });
      if (tab === "TEXT") return api.myRecipes.import({ text: text.trim() });
      if (!file) throw new Error(t("사진을 먼저 골라요."));
      const up = await uploadFile(file, "IMPORT_IMAGE");
      return api.myRecipes.import({ imageUploadId: up.id });
    });
    if (res) { setResult(res); setDraft(res.draft); usage.reload(); }
  }
  async function onSave(d: RecipeDraft) {
    const r = await save.run(() => api.myRecipes.create(d));
    if (r) router.push(`/recipes/${r.slug}`);
  }

  const canRun = tab === "URL" ? /^https?:\/\/\S+$/.test(url.trim()) : tab === "TEXT" ? text.trim().length > 10 : !!file;
  const u = usage.data?.import;

  return (
    <Screen className="max-w-2xl">
      <PageHead title={t("가져오기")} back="/me/recipes" soft={t("링크·글·사진에서")} strong={t("레시피 가져오기")} sub={t("링크, 복사한 글, 손글씨·책 사진에서 재료와 순서를 읽어 와요.")} />
      {!ready ? <Skeleton className="mt-6 h-64" /> : !user ? <div className="mt-6"><LoginPrompt what={t("레시피를 가져올 수 있어요")} next="/me/recipes/new" /></div>
        : draft ? (
          <div className="mt-6">
            {result && (
              <ResultCard emoji="📥" title={t("읽어 왔어요. 맞는지 확인하고 고쳐요")} summary={engineLabel[result.engine]} className="mb-6">
                {result.warnings.length > 0 && <ul className="list-disc space-y-1 pl-5 text-[14px]">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
              </ResultCard>
            )}
            <RecipeEditor initial={draft} onSave={onSave} busy={save.busy} error={save.error} />
            <button type="button" onClick={() => { setDraft(null); setResult(null); }} className="mt-3 min-h-12 w-full font-bold text-muted">{t("처음부터 다시")}</button>
          </div>
        ) : (
          <div className="mt-6">
            <div className="grid grid-cols-3 gap-2" role="tablist" aria-label={t("가져올 곳")}>
              {(Object.keys(tabLabel) as Tab[]).map((tb) => (
                <button key={tb} type="button" role="tab" aria-selected={tab === tb} onClick={() => { setTab(tb); imp.clear(); }}
                  className={`min-h-12 rounded-full text-[15px] font-bold ${tab === tb ? "bg-sage text-on-sage" : "bg-stone"}`}>{tabLabel[tb]}</button>
              ))}
            </div>
            <div className="mt-4 space-y-3" role="tabpanel">
              {tab === "URL" && (
                <>
                  <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("레시피 주소")}</span>
                    <input className={inputCls} type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></label>
                  <p className="text-[13px] text-muted">{t("웹페이지에 담긴 재료·분량·순서 정보만 읽어요. 사진은 가져오지 않고 원문 링크를 남겨요.")}</p>
                </>
              )}
              {tab === "TEXT" && (
                <label className="block"><span className="mb-1 block text-[15px] font-bold">{t("레시피 글")}</span>
                  <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("재료\n두부 1모\n된장 2큰술\n\n만드는 법\n1. 물을 끓여요")}
                    className="w-full rounded-[14px] border border-line bg-stone p-4 text-[16px] outline-none focus:border-fg" /></label>
              )}
              {tab === "IMAGE" && (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <FilePick accept="image/jpeg,image/png,image/webp,image/heic" label={file ? t("다른 사진 고르기") : `📷 ${t("사진 고르기")}`} onPick={(fs) => setFile(fs[0])} />
                    {file && <span className="text-[14px] text-muted">{file.name}</span>}
                  </div>
                  <p className="text-[13px] text-muted">{t("손글씨 메모나 요리책 사진을 AI가 읽어요.")}{u ? ` ${t("이번 달 {left}번 더 쓸 수 있어요({used}/{limit}).", { left: Math.max(0, u.limit - u.used), used: u.used, limit: u.limit })}` : ""}</p>
                </>
              )}
              <ActionError error={imp.error} limitText={t("사진 가져오기를 이번 달에 쓸 수 있는 만큼 다 썼어요.")} planReason={t("사진으로 가져오기는 구독하면 더 많이 쓸 수 있어요.")} />
              <PrimaryButton onClick={run} disabled={imp.busy || !canRun}>{imp.busy ? t("읽는 중…") : t("가져오기")}</PrimaryButton>
              <SecondaryButton onClick={() => { setResult(null); setDraft(emptyDraft()); }} className="w-full">{t("직접 쓰기")}</SecondaryButton>
            </div>
            <p className="mt-6 text-[13px] text-muted">{t("가져온 레시피는 나만 볼 수 있어요. 공개하거나 판매할 수 없어요.")}</p>
          </div>
        )}
    </Screen>
  );
}
