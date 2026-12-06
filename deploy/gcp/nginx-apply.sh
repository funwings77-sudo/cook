#!/usr/bin/env bash
# SOTDAM nginx 설정 넣기 (root) — setup.sh 가 처음에, release.sh 가 배포마다 부른다. 바뀐 파일이 없으면 아무것도 안 한다
#  사용: bash nginx-apply.sh            (값은 /srv/sotdam-shared/nginx.env — setup.sh 가 만든다)
#  넣는 파일 (모두 sotdam 이름 · Frogs 파일은 읽지도 고치지도 않는다):
#    nginx-sotdam.conf           → /etc/nginx/sites-available/sotdam (+ sites-enabled/sotdam 링크)
#    nginx-sotdam-{api,web,console,headers}.conf → /etc/nginx/snippets/sotdam-*.conf
#    nginx-sotdam-ratelimit.conf → /etc/nginx/conf.d/sotdam-ratelimit.conf
#  순서: 지금 nginx -t 가 되는지 먼저 본다(이미 깨져 있으면 손대지 않고 멈춤) → 바꾸기 → nginx -t → 되면 reload, 안 되면 모두 되돌리고 실패
#  nginx 는 restart 하지 않는다 (reload 는 접속을 끊지 않는다 — Frogs 도 그대로 돈다)
set -Eeuo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
CONF=${SOTDAM_NGINX_ENV:-/srv/sotdam-shared/nginx.env}
log() { echo "[nginx] $*"; }
die() { echo "❌ [nginx] $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "root 로 실행해 주세요"
[ -r "$CONF" ] || die "$CONF 가 없어요 (setup.sh 를 먼저)"
# shellcheck disable=SC1090
set -a; . "$CONF"; set +a
: "${SOTDAM_DOMAIN:?nginx.env 에 SOTDAM_DOMAIN}" "${SOTDAM_CONSOLE_DOMAIN:?nginx.env 에 SOTDAM_CONSOLE_DOMAIN}"
SOTDAM_CERT_NAME=${SOTDAM_CERT_NAME:-sotdam}
SOTDAM_MAX_UPLOAD=${SOTDAM_MAX_UPLOAD:-100m}
export SOTDAM_DOMAIN SOTDAM_CONSOLE_DOMAIN SOTDAM_CERT_NAME SOTDAM_MAX_UPLOAD
VARS='${SOTDAM_DOMAIN} ${SOTDAM_CONSOLE_DOMAIN} ${SOTDAM_CERT_NAME} ${SOTDAM_MAX_UPLOAD}'
command -v envsubst >/dev/null || die "envsubst 가 없어요 (apt-get install gettext-base)"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# 1) 만들 파일 (임시 폴더) — 저장소 파일 · 설치 위치
declare -A DEST=(
  [site]=/etc/nginx/sites-available/sotdam
  [api]=/etc/nginx/snippets/sotdam-api.conf
  [web]=/etc/nginx/snippets/sotdam-web.conf
  [console]=/etc/nginx/snippets/sotdam-console.conf
  [headers]=/etc/nginx/snippets/sotdam-headers.conf
  [ratelimit]=/etc/nginx/conf.d/sotdam-ratelimit.conf
)
declare -A SRC=(
  [site]=nginx-sotdam.conf [api]=nginx-sotdam-api.conf [web]=nginx-sotdam-web.conf
  [console]=nginx-sotdam-console.conf [headers]=nginx-sotdam-headers.conf [ratelimit]=nginx-sotdam-ratelimit.conf
)
for k in "${!SRC[@]}"; do
  [ -f "$HERE/${SRC[$k]}" ] || die "$HERE/${SRC[$k]} 가 없어요"
  tr -d '\r' < "$HERE/${SRC[$k]}" | envsubst "$VARS" > "$TMP/$k"
done
# 인증서가 있으면 https 줄을 살리고, 없으면 http 만
if [ -f "/etc/letsencrypt/live/$SOTDAM_CERT_NAME/fullchain.pem" ]; then
  sed -i -E 's/^([[:space:]]*)#HTTPS /\1/; /#HTTPONLY /d' "$TMP/site"
  # certbot nginx 플러그인이 만든 공통 TLS 설정이 없으면(Frogs 를 다른 방법으로 받은 서버) 그 두 줄은 뺀다
  [ -f /etc/letsencrypt/options-ssl-nginx.conf ] || sed -i '/options-ssl-nginx.conf; #SSLOPT/d' "$TMP/site"
  [ -f /etc/letsencrypt/ssl-dhparams.pem ] || sed -i '/ssl-dhparams.pem; #SSLOPT/d' "$TMP/site"
  MODE=https
else
  sed -i -E '/#HTTPS /d; s/^([[:space:]]*)#HTTPONLY /\1/' "$TMP/site"
  MODE=http
fi

changed=0
for k in "${!DEST[@]}"; do cmp -s "$TMP/$k" "${DEST[$k]}" || changed=1; done
[ -L /etc/nginx/sites-enabled/sotdam ] || changed=1
if [ "$changed" = 0 ]; then log "바뀐 것 없음 ($MODE)"; exit 0; fi

# 2) 지금 설정이 멀쩡한지 (Frogs 쪽이 이미 깨져 있으면 우리 탓이 되지 않게 손대지 않는다)
nginx -t 2>/dev/null || { nginx -t || true; die "지금 nginx 설정이 이미 nginx -t 를 통과하지 못해요 — 아무것도 바꾸지 않았어요"; }

# 3) 바꾸기 (바꾸기 전 파일은 $TMP/bak 에)
mkdir -p "$TMP/bak" /etc/nginx/snippets /etc/nginx/conf.d /etc/nginx/sites-available /etc/nginx/sites-enabled /var/www/sotdam-acme
for k in "${!DEST[@]}"; do if [ -f "${DEST[$k]}" ]; then cp -p "${DEST[$k]}" "$TMP/bak/$k"; fi; done
had_link=0; [ -L /etc/nginx/sites-enabled/sotdam ] && had_link=1
for k in "${!DEST[@]}"; do install -m 644 "$TMP/$k" "${DEST[$k]}"; done
ln -sfn /etc/nginx/sites-available/sotdam /etc/nginx/sites-enabled/sotdam

if nginx -t 2>/dev/null; then
  systemctl reload nginx
  log "적용 ($MODE) · reload 완료"
else
  echo "⚠️ [nginx] nginx -t 실패 → SOTDAM 설정을 바꾸기 전으로 되돌려요:" >&2
  nginx -t || true
  for k in "${!DEST[@]}"; do
    if [ -f "$TMP/bak/$k" ]; then install -m 644 "$TMP/bak/$k" "${DEST[$k]}"; else rm -f "${DEST[$k]}"; fi
  done
  [ "$had_link" = 1 ] || rm -f /etc/nginx/sites-enabled/sotdam
  nginx -t 2>/dev/null && log "되돌린 설정은 nginx -t 통과 (reload 하지 않음 — 돌던 그대로)" || echo "⚠️ 되돌린 뒤에도 nginx -t 실패 — sudo nginx -t 로 확인해 주세요 (reload 하지 않았으니 돌던 nginx 는 그대로예요)" >&2
  exit 1
fi
