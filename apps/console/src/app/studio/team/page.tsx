"use client";
import { useState } from "react";
import type { Team } from "@sotdam/shared";
import { BusinessOnly } from "@/components/business-only";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Field, Notice, PageHeader, SplitLayout, Stat, TableWrap, cx } from "@/components/ui";
import { api, errorCode, errorMessage } from "@/lib/api";
import { startCheckout } from "@/lib/checkout";
import { dateLabel, dateTimeLabel, num, won } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

const SEAT_KRW = 19_900;
const MONTHS = [1, 3, 6, 12] as const;
type Months = (typeof MONTHS)[number];
const DISCOUNT: Record<Months, number> = { 1: 0, 3: 0.05, 6: 0.1, 12: 0.15 };
const MAX_SEATS = 200;

/** 서버(B2b.teamSeatsGross)와 같은 계산: 좌석 × 월 × 단가 × (1 − 할인), 원 단위 반올림 */
function seatsTotal(seats: number, months: Months, unit = SEAT_KRW) {
  const list = unit * seats * months;
  return { list, total: Math.round(list * (1 - DISCOUNT[months])) };
}

export default function TeamPage() {
  return <BusinessOnly><TeamInner /></BusinessOnly>;
}

function TeamInner() {
  const team = useLoad(() => api.studio.team(), []);
  return (
    <>
      <PageHeader title="팀 이용권" desc="직원 교육용이에요. 좌석마다 한 명이 마스터 패스와 같은 클래스를 모두 들을 수 있고, 진도와 수료를 여기서 봐요." />
      <Async state={team} rows={5}>
        {(t) => <TeamBody t={t} setTeam={team.setData} />}
      </Async>
    </>
  );
}

function TeamBody({ t, setTeam }: { t: Team; setTeam: (t: Team) => void }) {
  const active = !!t.expiresAt && new Date(t.expiresAt).getTime() > Date.now();
  const [email, setEmail] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<{ ok: boolean; text: string }>();
  const [removing, setRemoving] = useState<Team["members"][number]>();
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string>();

  async function invite() {
    const e = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { setInviteMsg({ ok: false, text: "이메일 주소를 확인해 주세요." }); return; }
    setInviteBusy(true); setInviteMsg(undefined);
    try {
      setTeam(await api.studio.invite(e));
      setEmail("");
      setInviteMsg({ ok: true, text: `${e}에 초대를 보냈어요. 가입한 사람이면 알림이 가고, 아직이면 그 이메일로 가입하면 초대가 보여요.` });
    } catch (err) {
      setInviteMsg({ ok: false, text: errorCode(err) === "PAYMENT_REQUIRED" ? "팀 이용권을 먼저 구매해 주세요." : errorMessage(err) });
    } finally { setInviteBusy(false); }
  }

  async function remove() {
    if (!removing) return;
    setRemoveBusy(true); setRemoveError(undefined);
    try {
      setTeam(await api.studio.removeMember(removing.id));
      setRemoving(undefined);
    } catch (e) { setRemoveError(errorMessage(e)); }
    finally { setRemoveBusy(false); }
  }

  const full = t.used >= t.seats;

  return (
    <SplitLayout asideLabel="좌석 구매" aside={<BuySeats t={t} active={active} />}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat tone={active ? "olive" : undefined} label="이용 기간" value={active ? `${dateLabel(t.expiresAt)}까지` : t.expiresAt ? "끝났어요" : "없음"} />
        <Stat label="좌석" value={`${num(t.used)} / ${num(t.seats)}석`} sub={full && t.seats > 0 ? "모두 찼어요" : undefined} />
        <Stat label="수료 확인서" value={`${num(t.members.reduce((a, m) => a + m.certificates, 0))}장`} sub="팀 전체" />
      </div>

      {!active && (
        <Notice tone="info" title={t.expiresAt ? "팀 이용권 기간이 끝났어요" : "아직 팀 이용권이 없어요"}>
          오른쪽에서 좌석 수와 기간을 골라 구매하면 바로 직원을 초대할 수 있어요.
        </Notice>
      )}

      <Card title="직원 초대" desc="초대받은 사람이 앱·웹에서 수락하면 좌석이 활성화돼요.">
        <div className="flex flex-wrap gap-2">
          <input className="input min-h-12 flex-1" type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") invite(); }} placeholder="staff@example.com" aria-label="초대할 이메일" disabled={!active || full} />
          <Button variant="dark" size="lg" onClick={invite} busy={inviteBusy} disabled={!active || full}>초대 보내기</Button>
        </div>
        {active && full && <p className="help">좌석이 모두 찼어요. 좌석을 늘리거나 멤버를 빼 주세요.</p>}
        {inviteMsg && <p role="status" className={cx("mt-2 text-[13px]", inviteMsg.ok ? "font-semibold text-olive" : "text-ink")}>{inviteMsg.text}</p>}
      </Card>

      <Card pad={false} title="멤버와 진도">
        {t.members.length === 0 ? <div className="p-4"><Empty title="아직 멤버가 없어요" desc="이메일로 직원을 초대해 보세요." /></div> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>멤버</th><th>상태</th><th className="num">끝낸 강의</th><th className="num">수료</th><th>최근 활동</th><th /></tr></thead>
              <tbody>
                {t.members.map((m) => (
                  <tr key={m.id}>
                    <td><p className="font-semibold">{m.displayName ?? m.email}</p>{m.displayName && <p className="text-[12px] text-muted">{m.email}</p>}</td>
                    <td>{m.status === "ACTIVE" ? <Badge tone="olive">참여 중</Badge> : <Badge tone="saffron">수락 대기</Badge>}{m.joinedAt && <span className="block text-[12px] text-muted">{dateLabel(m.joinedAt)} 참여</span>}</td>
                    <td className="num">{num(m.completedLessons)}</td>
                    <td className="num">{num(m.certificates)}</td>
                    <td className="text-[13px] text-muted">{m.lastActiveAt ? dateTimeLabel(m.lastActiveAt) : "–"}</td>
                    <td className="text-right"><Button variant="ghost" className="min-h-12" onClick={() => { setRemoveError(undefined); setRemoving(m); }}>빼기</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <ConfirmDialog open={!!removing} title="팀에서 뺄까요?" danger confirmLabel="빼기" busy={removeBusy} error={removeError} onConfirm={remove} onClose={() => setRemoving(undefined)}
        effects={["이 사람은 팀 이용권으로 클래스를 더 볼 수 없어요.", "이미 받은 수료 확인서는 그대로 남아요.", "좌석 1석이 비어 다른 사람을 초대할 수 있어요."]}>
        <p><b>{removing?.displayName ?? removing?.email}</b></p>
      </ConfirmDialog>
    </SplitLayout>
  );
}

function BuySeats({ t, active }: { t: Team; active: boolean }) {
  const minSeats = Math.max(1, t.used);
  const [seats, setSeats] = useState(String(Math.max(minSeats, t.seats || 5)));
  const [months, setMonths] = useState<Months>(3);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();

  const n = Math.floor(Number(seats));
  const valid = Number.isFinite(n) && n >= minSeats && n <= MAX_SEATS;
  const unit = t.pricePerSeatMonthlyKrw || SEAT_KRW;
  const { list, total } = valid ? seatsTotal(n, months, unit) : { list: 0, total: 0 };
  const extending = active;

  async function buy() {
    setBusy(true); setError(undefined);
    try {
      const intent = await startCheckout({ kind: "TEAM_SEATS", seats: n, months });
      if (intent.status === "DONE") { setConfirm(false); setDone("결제가 끝났어요. 새로고침하면 반영돼요."); }
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <Card title={extending ? "좌석·기간 늘리기" : "팀 이용권 구매"} desc={`좌석당 월 ${won(unit)} · 1~${MAX_SEATS}석`}>
      <div className="space-y-4">
        <Field label="좌석 수" help={t.used > 0 ? `지금 멤버 ${t.used}명보다 적게 줄일 수 없어요.` : "직원 수만큼 골라 주세요."}>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="lg" className="w-12 px-0" aria-label="좌석 하나 줄이기" onClick={() => setSeats(String(Math.max(minSeats, (n || minSeats) - 1)))}>−</Button>
            <input className="input min-h-12 text-center tabular-nums" type="number" inputMode="numeric" min={minSeats} max={MAX_SEATS} value={seats} onChange={(e) => setSeats(e.target.value)} aria-label="좌석 수" />
            <Button variant="outline" size="lg" className="w-12 px-0" aria-label="좌석 하나 늘리기" onClick={() => setSeats(String(Math.min(MAX_SEATS, (n || 0) + 1)))}>+</Button>
          </div>
        </Field>
        <div>
          <span className="label">기간</span>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="기간">
            {MONTHS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={months === m} onClick={() => setMonths(m)}
                className={cx("min-h-12 rounded-[14px] border px-3 text-[14px] font-semibold", months === m ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-stone")}>
                {m}개월{DISCOUNT[m] > 0 && <span className={cx("ml-1 text-[12px]", months === m ? "text-white/80" : "text-muted")}>−{DISCOUNT[m] * 100}%</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-[14px] border border-line p-3 text-[13px]">
          {valid ? (
            <>
              <div className="flex justify-between"><span className="text-muted">{n}석 × {months}개월 × {won(unit)}</span><span className="tabular-nums">{won(list)}</span></div>
              {DISCOUNT[months] > 0 && <div className="flex justify-between"><span className="text-muted">기간 할인 {DISCOUNT[months] * 100}%</span><span className="tabular-nums">−{won(list - total)}</span></div>}
              <div className="mt-2 flex justify-between border-t border-line pt-2 text-[15px] font-bold"><span>결제 금액</span><span className="tabular-nums">{won(total)}</span></div>
              <p className="mt-1 text-muted">부가세 포함 · 좌석당 월 {won(Math.round(total / n / months))}</p>
            </>
          ) : <p className="text-ink">좌석은 {minSeats}~{MAX_SEATS}석 사이로 골라 주세요.</p>}
        </div>
        {done && <Notice tone="ok">{done}</Notice>}
        <Button variant="primary" size="lg" className="w-full" disabled={!valid} onClick={() => { setError(undefined); setConfirm(true); }}>
          {won(total)} 결제하기
        </Button>
      </div>
      <ConfirmDialog open={confirm} title="팀 이용권을 결제할까요?" confirmLabel="결제 페이지로" busy={busy} error={error} onConfirm={buy} onClose={() => setConfirm(false)}
        effects={[
          `${n}석 × ${months}개월, ${won(total)}(부가세 포함)을 웹 결제 페이지에서 결제해요.`,
          extending ? `기간은 지금 끝나는 날(${dateLabel(t.expiresAt)}) 뒤로 ${months}개월 이어 붙고, 좌석 수는 ${n}석으로 바뀌어요.` : `결제가 끝나면 오늘부터 ${months}개월 동안 ${n}석을 쓸 수 있어요.`,
          "공급가의 50%는 그 달 팀원이 본 시간만큼 클래스 크리에이터에게 나눠요.",
        ]} />
    </Card>
  );
}
