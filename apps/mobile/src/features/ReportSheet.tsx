import { useEffect, useState } from "react";
import { View } from "react-native";
import { t, tk, type ReportTarget } from "@sotdam/shared";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { requireLogin } from "@/lib/session";
import { PrimaryButton, TextButton } from "@/ui/Button";
import { Chip } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { Sheet } from "@/ui/Sheet";
import { Text } from "@/ui/Text";
import { usePalette } from "@/ui/theme";

const REASONS = [tk("광고·스팸"), tk("욕설·비방"), tk("위험한 내용"), tk("저작권 침해"), tk("개인정보 노출"), tk("기타")];

/** 신고: 이유 하나 고르고 보내기. 운영자가 확인하면 알림으로 알려 준다. */
export function ReportSheet({ target, onClose }: { target: { type: ReportTarget; id: number } | null; onClose: () => void }) {
  const p = usePalette();
  const [reason, setReason] = useState<string>();
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (target) {
      setReason(undefined);
      setDetail("");
      setDone(false);
      setMsg(null);
    }
  }, [target]);
  const send = async () => {
    if (!target || !reason) return;
    if (!requireLogin(t("신고하려면 로그인이 필요해요."))) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.reports.create({ targetType: target.type, targetId: target.id, reason: detail.trim() ? `${reason} · ${detail.trim()}` : reason });
      haptic.success();
      setDone(true);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={!!target} onClose={onClose}>
      {done ? (
        <View style={{ gap: 12 }}>
          <Text variant="h2">{t("신고를 받았어요")}</Text>
          <Text variant="body" color={p.muted}>
            {t("운영자가 확인하고 결과를 알림으로 알려 드려요. 고마워요.")}
          </Text>
          <PrimaryButton label={t("닫기")} accent={false} onPress={onClose} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Text variant="h2">{t("무엇이 문제인가요?")}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {REASONS.map((r) => (
              <Chip key={r} label={t(r)} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
          <Field placeholder={t("자세히 (안 써도 돼요)")} value={detail} onChangeText={setDetail} maxLength={200} />
          {msg ? (
            <Text variant="body" color={p.muted} accessibilityRole="alert">
              {msg}
            </Text>
          ) : null}
          <PrimaryButton label={t("신고 보내기")} onPress={send} disabled={!reason} loading={busy} />
          <View style={{ alignItems: "center" }}>
            <TextButton label={t("취소")} onPress={onClose} />
          </View>
        </View>
      )}
    </Sheet>
  );
}
