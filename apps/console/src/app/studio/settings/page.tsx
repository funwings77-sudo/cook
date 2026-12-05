"use client";
import { useEffect, useState } from "react";
import type { StudioSettings } from "@sotdam/shared";
import { Button, Card, ErrorState, Field, Loading, Notice, PageHeader, Toggle } from "@/components/ui";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { DEFAULT_RATES, pct, won } from "@/lib/format";
import { useStudio } from "@/lib/studio";

type Form = {
  handle: string; bio: string; payoutBank: string; payoutAccount: string;
  businessRegNo: string; liquorLicense: string; dataLicenseOptIn: boolean; partnerPro: boolean;
};
const toForm = (s: StudioSettings): Form => ({
  handle: s.handle ?? "", bio: s.bio ?? "", payoutBank: s.payoutBank ?? "", payoutAccount: "",
  businessRegNo: s.businessRegNo ?? "", liquorLicense: s.liquorLicense ?? "",
  dataLicenseOptIn: !!s.dataLicenseOptIn, partnerPro: !!s.partnerPro,
});

export default function SettingsPage() {
  const { settings, settingsError, setSettings, kind } = useStudio();
  const [f, setF] = useState<Form>();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [fe, setFe] = useState<Record<string, string>>({});

  useEffect(() => { if (settings && !f) setF(toForm(settings)); }, [settings, f]);

  if (settingsError && !settings) return <><PageHeader title="설정" /><ErrorState message={settingsError} onRetry={() => location.reload()} /></>;
  if (!settings || !f) return <><PageHeader title="설정" /><Loading rows={6} /></>;

  const business = kind === "BUSINESS";
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF({ ...f, [k]: v });

  async function save() {
    if (!f) return;
    setMsg(undefined); setFe({});
    if (!/^[a-z0-9_.]{2,30}$/.test(f.handle)) { setFe({ handle: "영문 소문자·숫자·밑줄·점 2~30자로 써 주세요." }); return; }
    if (business && f.businessRegNo && !/^\d{3}-?\d{2}-?\d{5}$/.test(f.businessRegNo)) { setFe({ businessRegNo: "사업자등록번호 10자리(000-00-00000)를 확인해 주세요." }); return; }
    setBusy(true);
    // 계좌번호는 새로 입력한 경우에만 보낸다(응답에는 가린 번호만 온다).
    const body: Partial<StudioSettings> & { payoutAccount?: string } = {
      handle: f.handle, bio: f.bio, payoutBank: f.payoutBank || undefined,
      dataLicenseOptIn: f.dataLicenseOptIn,
      ...(f.payoutAccount.trim() ? { payoutAccount: f.payoutAccount.replace(/\s/g, "") } : {}),
      // 파트너 프로 켜기는 결제가 끝나야 반영된다 → 끄기만 설정으로 보내고, 켜기는 아래에서 결제로 진행
      ...(business ? { businessRegNo: f.businessRegNo || undefined, liquorLicense: f.liquorLicense || undefined, ...(f.partnerPro ? {} : { partnerPro: false }) } : {}),
    };
    const startPartnerPro = business && f.partnerPro && !settings?.partnerPro;
    try {
      const s = await api.studio.saveSettings(body);
      setSettings(s);
      if (startPartnerPro) {
        const intent = await api.payments.checkout({ kind: "PARTNER_PRO" });
        if (intent.status === "DONE") {
          const fresh = await api.studio.settings();
          setSettings(fresh); setF(toForm(fresh));
          setMsg({ ok: true, text: "파트너 프로가 켜졌어요." });
        } else {
          setMsg({ ok: true, text: "설정을 저장했어요. 결제 페이지로 이동해요…" });
          window.location.href = intent.checkoutUrl; // 결제가 끝나면 파트너 프로가 켜져요
        }
        return;
      }
      setF(toForm(s));
      setMsg({ ok: true, text: "저장했어요." });
    } catch (e) {
      setFe(fieldErrors(e));
      setMsg({ ok: false, text: errorMessage(e) });
    } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="설정" desc="프로필·정산 계좌·사업자 정보와 수익 옵션을 관리해요." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="프로필">
          <div className="space-y-3">
            <Field label="핸들" error={fe.handle} help="프로필 주소에 쓰여요. 예: sotdam.kr/@handle">
              <div className="flex items-center gap-1"><span className="text-muted">@</span><input className="input" value={f.handle} onChange={(e) => set("handle", e.target.value.toLowerCase())} /></div>
            </Field>
            <Field label="소개" error={fe.bio}><textarea className="input min-h-24" maxLength={300} value={f.bio} onChange={(e) => set("bio", e.target.value)} /></Field>
          </div>
        </Card>

        <Card title="정산 계좌" desc={`매달 ${DEFAULT_RATES.payoutDay}일 지급 · 최소 ${won(DEFAULT_RATES.minPayout)}`}>
          <div className="space-y-3">
            <Field label="은행" error={fe.payoutBank}><input className="input" value={f.payoutBank} onChange={(e) => set("payoutBank", e.target.value)} placeholder="예: 국민은행" /></Field>
            <Field label="계좌번호" error={fe.payoutAccount} help={settings.payoutAccountMasked ? `등록된 계좌: ${settings.payoutAccountMasked} · 바꿀 때만 입력하세요.` : "예금주는 가입자 본인(사업자는 사업자 명의)이어야 해요."}>
              <input className="input" inputMode="numeric" autoComplete="off" value={f.payoutAccount} onChange={(e) => set("payoutAccount", e.target.value)} placeholder={settings.payoutAccountMasked ?? "숫자만"} />
            </Field>
            <p className="help">{business ? "사업자는 정산 금액에 대해 세금계산서를 발행해 주세요." : `개인은 지급 시 ${pct(DEFAULT_RATES.withholdingRate)} 원천징수 후 입금돼요.`}</p>
          </div>
        </Card>

        {business && (
          <Card title="사업자 정보">
            <div className="space-y-3">
              <Field label="사업자등록번호" error={fe.businessRegNo}><input className="input" value={f.businessRegNo} onChange={(e) => set("businessRegNo", e.target.value)} placeholder="000-00-00000" /></Field>
              <Field label="주류 통신판매 자격(전통주)" error={fe.liquorLicense} help="전통주를 판매하려면 필요해요. 없으면 전통주 상품을 올릴 수 없어요.">
                <input className="input" value={f.liquorLicense} onChange={(e) => set("liquorLicense", e.target.value)} placeholder="면허·승인 번호" />
              </Field>
            </div>
          </Card>
        )}

        <Card title="수익 옵션">
          <div className="space-y-5">
            <Toggle
              checked={f.dataLicenseOptIn}
              onChange={(v) => set("dataLicenseOptIn", v)}
              label="데이터 라이선스 참여"
              desc={`내 레시피의 재료·분량·시간 같은 사실 데이터(문장·사진 제외, 개인정보 없음)를 연구·기업에 라이선스할 때 포함해요. 그 수익의 ${pct(DEFAULT_RATES.dataLicenseCreatorShare)}를 참여한 크리에이터에게 기여도대로 나눠요. 언제든 끌 수 있어요.`}
            />
            {business && (
              <Toggle
                checked={f.partnerPro}
                onChange={(v) => set("partnerPro", v)}
                label={`파트너 프로 (${won(DEFAULT_RATES.partnerProMonthly)}/월)`}
                desc={`상품 판매 수수료 −${DEFAULT_RATES.partnerProDiscount * 100}%p, 체험 예약 관리 도구(슬롯 일괄 등록·노쇼 관리)를 쓸 수 있어요. 월 매출이 약 ${won(Math.round(DEFAULT_RATES.partnerProMonthly / DEFAULT_RATES.partnerProDiscount))} 이상이면 이득이에요.`}
              />
            )}
          </div>
        </Card>
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        {msg && <span role="status" className={msg.ok ? "text-[14px] font-semibold text-olive" : "text-[14px] text-ink"}>{msg.text}</span>}
        <Button variant="primary" onClick={save} busy={busy}>저장</Button>
      </div>
      {business && !settings.liquorLicense && (
        <div className="mt-4"><Notice tone="info">주류 통신판매 자격이 없으면 전통주 상품 등록이 막혀요.</Notice></div>
      )}
    </>
  );
}
