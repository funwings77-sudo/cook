#!/usr/bin/env bash
# SOTDAM 운영 알림 한 줄 보내기 (백업 실패 · systemd OnFailure): 슬랙 등 웹훅(SOTDAM_ALERT_WEBHOOK_URL) · 텔레그램(SOTDAM_ALERT_TELEGRAM_BOT_TOKEN + SOTDAM_ALERT_TELEGRAM_CHAT_ID)
#  사용: bash notify.sh "보낼 글"   (값은 환경 변수, 없으면 /srv/sotdam-shared/.env 에서 읽는다 · 받는 곳이 없으면 로그에만 남기고 끝)
#  Frogs 와 같은 받는 곳을 써도 된다 (Frogs .env 의 KPI_WEBHOOK_URL 값을 그대로 복사) — 글 앞에 'SOTDAM' 이 붙어 구분된다
set -uo pipefail
ENV_FILE=${ENV_FILE:-/srv/sotdam-shared/.env}
envget() {
  local k=$1 v=${!1:-}
  if [ -z "$v" ] && [ -r "$ENV_FILE" ]; then
    v=$(grep -E "^${k}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/; s/^'"'"'(.*)'"'"'$/\1/')
  fi
  printf '%s' "$v"
}
MSG="🚨 SOTDAM [$(hostname)] ${1:-알림}"
echo "$MSG" >&2
WEBHOOK=$(envget SOTDAM_ALERT_WEBHOOK_URL)
TG_TOKEN=$(envget SOTDAM_ALERT_TELEGRAM_BOT_TOKEN)
TG_CHAT=$(envget SOTDAM_ALERT_TELEGRAM_CHAT_ID)
sent=0
if [ -n "$WEBHOOK" ]; then
  body=$(python3 -c 'import json,sys; print(json.dumps({"text": sys.argv[1]}))' "$MSG" 2>/dev/null || printf '{"text":"%s"}' "$(printf '%s' "$MSG" | sed 's/\/\\/g; s/"/\\"/g')")
  curl -fsS -m 15 -H 'Content-Type: application/json' -d "$body" "$WEBHOOK" >/dev/null && sent=1 || echo "notify: 웹훅 실패" >&2
fi
if [ -n "$TG_TOKEN" ] && [ -n "$TG_CHAT" ]; then
  curl -fsS -m 15 "https://api.telegram.org/bot${TG_TOKEN}/sendMessage" --data-urlencode "chat_id=${TG_CHAT}" --data-urlencode "text=${MSG}" >/dev/null && sent=1 || echo "notify: 텔레그램 실패" >&2
fi
[ "$sent" = 1 ] || echo "notify: 받는 곳이 없거나 모두 실패 (SOTDAM_ALERT_* 확인)" >&2
exit 0
