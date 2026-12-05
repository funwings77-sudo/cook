"use client";
import { useEffect, useState } from "react";
import type { Role, User } from "@sotdam/shared";
import { Async, Badge, Button, Card, ConfirmDialog, Empty, Modal, Notice, PageHeader, Pager, TableWrap } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { hasAny, roleLabel, useAuth } from "@/lib/auth";
import { dateLabel, planLabel } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";

type Row = User & { suspended: boolean };
const ROLES: Role[] = ["USER", "CREATOR", "BUSINESS", "ADMIN", "SUPER_MASTER"];

export default function UsersPage() {
  const { user: me } = useAuth();
  const isSuper = hasAny(me, ["SUPER_MASTER"]);
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [page, setPage] = useState(0);
  const list = useLoad(() => api.master.users({ q: q || undefined, role: role || undefined, page }), [q, role, page]);

  // 입력이 멈추면 검색(0.3초)
  useEffect(() => {
    const t = setTimeout(() => { setQ(qInput.trim()); setPage(0); }, 300);
    return () => clearTimeout(t);
  }, [qInput]);

  const [editing, setEditing] = useState<Row>();
  const [roles, setRoles] = useState<Role[]>([]);
  const [suspendTarget, setSuspendTarget] = useState<Row>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const replaceRow = (id: number, patch: Partial<Row>) =>
    list.setData((prev) => (prev ? { ...prev, items: prev.items.map((u) => (u.id === id ? { ...u, ...patch } : u)) } : prev!));

  async function saveRoles() {
    if (!editing) return;
    if (roles.length === 0) { setError("역할을 하나 이상 골라 주세요."); return; }
    setBusy(true); setError(undefined);
    try {
      const u = await api.master.updateUser(editing.id, { roles });
      replaceRow(editing.id, { roles: u?.roles ?? roles });
      setEditing(undefined);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  async function toggleSuspend() {
    if (!suspendTarget) return;
    setBusy(true); setError(undefined);
    try {
      await api.master.updateUser(suspendTarget.id, { suspended: !suspendTarget.suspended });
      replaceRow(suspendTarget.id, { suspended: !suspendTarget.suspended });
      setSuspendTarget(undefined);
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  // ADMIN은 운영 역할(ADMIN/SUPER_MASTER)을 줄 수 없게 한다.
  const assignable = (r: Role) => isSuper || (r !== "ADMIN" && r !== "SUPER_MASTER");

  return (
    <>
      <PageHeader title="회원" desc="이메일·이름으로 찾고, 역할을 바꾸거나 이용을 정지해요." />
      <Card pad={false}>
        <div className="flex flex-wrap gap-2 border-b border-line p-3">
          <input className="input max-w-sm" type="search" placeholder="이메일 또는 이름 검색" aria-label="회원 검색" value={qInput} onChange={(e) => setQInput(e.target.value)} />
          <select className="input w-auto" aria-label="역할 필터" value={role} onChange={(e) => { setRole(e.target.value as Role | ""); setPage(0); }}>
            <option value="">모든 역할</option>
            {ROLES.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
          </select>
        </div>
        <div className="p-3">
          <Async state={list} rows={8} empty={(d) => (d.items.length === 0 ? <Empty title="조건에 맞는 회원이 없어요" /> : null)}>
            {(d) => (
              <>
                <TableWrap>
                  <table className="tbl">
                    <thead><tr><th>회원</th><th>역할</th><th>구독</th><th>성인 인증</th><th>가입일</th><th>상태</th><th className="text-right">관리</th></tr></thead>
                    <tbody>
                      {d.items.map((u) => (
                        <tr key={u.id} className={u.suspended ? "opacity-60" : ""}>
                          <td><p className="font-semibold">{u.displayName}</p><p className="text-[12px] text-muted">{u.email}</p></td>
                          <td><div className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r} tone={r === "SUPER_MASTER" ? "ink" : r === "ADMIN" ? "olive" : r === "USER" ? "neutral" : "sage"}>{roleLabel[r]}</Badge>)}</div></td>
                          <td>{planLabel[u.plan] ?? u.plan}</td>
                          <td>{u.adultVerified ? "인증" : <span className="text-muted">미인증</span>}</td>
                          <td className="whitespace-nowrap text-muted">{dateLabel(u.createdAt)}</td>
                          <td>{u.suspended ? <Badge tone="ink">정지</Badge> : <Badge tone="sage">정상</Badge>}</td>
                          <td className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="outline" disabled={u.id === me?.id} onClick={() => { setEditing(u); setRoles(u.roles); setError(undefined); }}>역할</Button>
                              <Button size="sm" variant={u.suspended ? "outline" : "danger"} disabled={u.id === me?.id} onClick={() => { setSuspendTarget(u); setError(undefined); }}>
                                {u.suspended ? "정지 해제" : "정지"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
                <Pager page={d.page} size={d.size} total={d.total} onPage={setPage} />
              </>
            )}
          </Async>
        </div>
      </Card>

      <Modal open={!!editing} onClose={() => setEditing(undefined)} title={`역할 변경 · ${editing?.displayName ?? ""}`} footer={<>
        <Button variant="ghost" onClick={() => setEditing(undefined)}>취소</Button>
        <Button variant="dark" onClick={saveRoles} busy={busy}>저장</Button>
      </>}>
        <fieldset className="space-y-2">
          <legend className="sr-only">역할</legend>
          {ROLES.map((r) => (
            <label key={r} className={`flex items-center gap-3 rounded-[12px] border border-line p-3 ${assignable(r) ? "cursor-pointer" : "opacity-50"}`}>
              <input type="checkbox" className="size-4 accent-olive" disabled={!assignable(r)} checked={roles.includes(r)}
                onChange={(e) => setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r))} />
              <span className="font-semibold">{roleLabel[r]}</span>
              <span className="text-[12px] text-muted">{r}</span>
            </label>
          ))}
        </fieldset>
        {!isSuper && <p className="help mt-2">관리자·슈퍼 마스터 역할은 슈퍼 마스터만 줄 수 있어요.</p>}
        {error && <div className="mt-3"><Notice tone="neutral">{error}</Notice></div>}
      </Modal>

      <ConfirmDialog
        open={!!suspendTarget}
        title={suspendTarget?.suspended ? "정지를 해제할까요?" : "이 회원을 정지할까요?"}
        confirmLabel={suspendTarget?.suspended ? "정지 해제" : "정지"}
        danger={!suspendTarget?.suspended}
        busy={busy}
        error={error}
        onConfirm={toggleSuspend}
        onClose={() => setSuspendTarget(undefined)}
      >
        <p><b>{suspendTarget?.displayName}</b> ({suspendTarget?.email})</p>
        <p className="text-muted">{suspendTarget?.suspended ? "다시 로그인하고 서비스를 이용할 수 있게 돼요." : "로그인과 콘텐츠 노출이 막혀요. 구독·정산은 별도로 처리해야 해요."}</p>
      </ConfirmDialog>
    </>
  );
}
