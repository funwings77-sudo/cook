"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { dateText } from "@/lib/format";
import { Glyph } from "./Icons";
import { t } from "@sotdam/shared";

/** GET /me/team — 팀이 없으면 null, 초대만 받았으면 status=INVITED (FEATURES §5). */
type MyTeam = { studio: string; expiresAt: string; status?: "INVITED" | "ACTIVE" } | null;

/** 회사 팀 이용권 초대·이용 안내. 로그인했을 때만, 실패하면 조용히 숨긴다. */
export function TeamBanner({ className = "mt-5" }: { className?: string }) {
  const { user, ready } = useAuth();
  const [team, setTeam] = useState<MyTeam>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !user) { setTeam(null); return; }
    let alive = true;
    api.team.mine().then((tm) => { if (alive) setTeam((tm as MyTeam) ?? null); }, () => undefined);
    return () => { alive = false; };
  }, [ready, user]);

  if (!team) return null;

  async function accept() {
    setBusy(true); setMsg(null);
    try { await api.team.accept(); setTeam((tm) => (tm ? { ...tm, status: "ACTIVE" } : tm)); setMsg(t("팀에 들어왔어요. 이제 클래스를 볼 수 있어요.")); }
    catch (e) { setMsg(errorMessage(e)); }
    finally { setBusy(false); }
  }

  if (team.status === "INVITED") {
    return (
      <div className={`anim-fade flex flex-wrap items-center gap-3 rounded-[22px] bg-sd-brand-weak p-[18px] ${className}`}>
        <span aria-hidden className="icon-tile is-warm !bg-white"><Glyph e="🏢" size={21} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{t("‘{studio}’에서 팀 이용권 초대를 보냈어요", { studio: team.studio })}</p>
          <p className="text-[14px] text-muted">{t("받으면 회사가 낸 이용권으로 클래스를 볼 수 있어요.")}</p>
          {msg && <p role="status" className="mt-1 text-[14px] font-semibold">{msg}</p>}
        </div>
        <button type="button" onClick={accept} disabled={busy} className="min-h-12 rounded-[15px] bg-sage px-5 font-bold text-on-sage disabled:opacity-50">{busy ? t("받는 중…") : t("초대 받기")}</button>
      </div>
    );
  }
  return (
    <p className={`text-[14px] text-muted ${className}`}>
      {t("‘{studio}’ 팀 이용권으로 클래스를 볼 수 있어요", { studio: team.studio })}{team.expiresAt ? `, ${t("{date}까지", { date: dateText(team.expiresAt) })}` : ""}, <Link href="/classes" className="font-semibold underline">{t("클래스 보기")}</Link>
      {msg && <span role="status" className="ml-1">{msg}</span>}
    </p>
  );
}
