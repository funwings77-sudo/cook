#!/usr/bin/env bash
# Frogs 가 돌고 있는 가상서버(Google Cloud · Ubuntu 24.04)에 SOTDAM 을 같이 올릴 준비 — 한 번만 (다시 돌려도 된다)
#  사용 (서버에서 root 로 · 이 폴더째 올려서):
#    sudo SOTDAM_DOMAIN=sotdam.example.com SOTDAM_CONSOLE_DOMAIN=console.sotdam.example.com EMAIL=me@example.com bash setup.sh
#    이 PC 에서 한 번에: SOTDAM_DOMAIN=… SOTDAM_CONSOLE_DOMAIN=… EMAIL=… bash deploy/gcp/deploy.sh --setup
#  선택: SOTDAM_MAX_UPLOAD=100m (올리기 크기) · ADD_SWAP=2G (스왑이 하나도 없을 때만 만든다 — 서버 전체에 적용)
#
#  하는 일 (모두 sotdam 이름 · Frogs 의 서비스 · 파일 · node 는 그대로):
#   0) 먼저 확인(읽기만): 지금 nginx -t · 4100~4102 포트 · 같은 도메인이 다른 nginx 파일에 있는지 · 디스크 · 메모리
#   1) 시스템 사용자 sotdam · /srv/sotdam-releases · /srv/sotdam-shared(.env 640 root:sotdam — 비밀값은 여기서 만들어 넣는다) · /srv/sotdam-data
#   2) Java 25 (Temurin JRE) — 없을 때만. 기본 'java' 는 바꾸지 않는다: 쓰는 곳은 /opt/sotdam-jre 링크 하나
#   3) Node — 이미 있으면(Frogs 것) 그대로 쓴다 (올리지도 내리지도 않음). 없을 때만 Node 22 · ffmpeg(영상 레시피 추출) 없을 때만
#   4) systemd: sotdam-api · sotdam-web · sotdam-console · sotdam-backup(.timer) · sotdam-alert@ (켜기만 · 시작은 첫 배포)
#   5) nginx: 따로 파일 /etc/nginx/sites-available/sotdam · snippets/sotdam-* · conf.d/sotdam-ratelimit.conf (nginx-apply.sh — nginx -t 가 되면 reload, 안 되면 되돌림)
#   6) HTTPS 인증서 (EMAIL 이 있고 DNS 가 이 서버를 가리킬 때): certbot certonly --webroot (Frogs 인증서 · 설정은 건드리지 않는다)
#  하지 않는 것: Frogs 서비스 · nginx 재시작, apt upgrade, 방화벽 변경(80 · 443 은 Frogs 가 이미 열었다), Frogs 파일 수정
set -Eeuo pipefail
trap 'echo "❌ setup.sh ${BASH_COMMAND} (${LINENO}번째 줄) 에서 멈췄어요" >&2' ERR
HERE=$(cd "$(dirname "$0")" && pwd)
SOTDAM_DOMAIN=${SOTDAM_DOMAIN:?SOTDAM_DOMAIN 을 넣어 주세요 (예: sotdam.example.com)}
SOTDAM_CONSOLE_DOMAIN=${SOTDAM_CONSOLE_DOMAIN:-console.$SOTDAM_DOMAIN}
SOTDAM_MAX_UPLOAD=${SOTDAM_MAX_UPLOAD:-100m}
SOTDAM_CERT_NAME=sotdam
EMAIL=${EMAIL:-}
SHARED=/srv/sotdam-shared
DATA=/srv/sotdam-data
JRE=/opt/sotdam-jre
UNITS=(sotdam-api.service sotdam-web.service sotdam-console.service sotdam-backup.service sotdam-backup.timer sotdam-alert@.service)
# apt 가 설치 뒤 다른 서비스(Frogs 포함)를 저절로 재시작하지 않게 (Ubuntu 24.04 needrestart)
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1 NEEDRESTART_MODE=l

log() { echo "[setup] $*"; }
warn() { echo "⚠️ [setup] $*" >&2; }
die() { echo "❌ [setup] $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "root 로 실행해 주세요 (sudo bash setup.sh)"
for d in "$SOTDAM_DOMAIN" "$SOTDAM_CONSOLE_DOMAIN"; do
  [[ "$d" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || die "도메인 형식이 아니에요(소문자): $d"
done
[ "$SOTDAM_DOMAIN" != "$SOTDAM_CONSOLE_DOMAIN" ] || die "화면과 콘솔 도메인은 달라야 해요"
[[ "$SOTDAM_MAX_UPLOAD" =~ ^[0-9]+[mMgG]$ ]] || die "SOTDAM_MAX_UPLOAD 는 100m 같은 꼴이에요"
for f in "${UNITS[@]}" nginx-apply.sh nginx-sotdam.conf env.example; do [ -f "$HERE/$f" ] || die "$HERE/$f 가 없어요 (deploy/gcp 폴더째 올려 주세요)"; done

# ───────── 0) 먼저 확인 (읽기만) ─────────
log "0) 확인"
command -v nginx >/dev/null || die "nginx 가 없어요 — Frogs 서버가 맞나요? (이 스크립트는 nginx 를 새로 설치하지 않아요)"
nginx -t 2>/dev/null || { nginx -t || true; die "지금 nginx 설정이 nginx -t 를 통과하지 못해요 — 먼저 Frogs 쪽을 확인해 주세요 (아무것도 바꾸지 않았어요)"; }
sotdam_running=0
for s in sotdam-api sotdam-web sotdam-console; do systemctl is-active --quiet "$s" 2>/dev/null && sotdam_running=1; done
for p in 4100 4101 4102; do
  if ss -ltnH "sport = :$p" 2>/dev/null | grep -q .; then
    [ "$sotdam_running" = 1 ] || die "포트 $p 를 다른 프로그램이 쓰고 있어요: $(ss -ltnpH "sport = :$p" | head -n 1)"
  fi
done
# 같은 도메인을 다른(=Frogs 등) nginx 파일이 이미 쓰고 있으면 멈춘다
conflict=$(nginx -T 2>/dev/null | awk -v a="$SOTDAM_DOMAIN" -v b="$SOTDAM_CONSOLE_DOMAIN" '
  /^# configuration file / { file=$4; sub(/:$/, "", file); next }
  /^[[:space:]]*server_name[[:space:]]/ && file !~ /sotdam/ {
    line=$0; gsub(/;/, " ", line); n=split(line, w, /[[:space:]]+/)
    for (i=1; i<=n; i++) if (w[i]==a || w[i]==b) print file ": " $0
  }')
[ -z "$conflict" ] || die "이 도메인을 이미 다른 nginx 설정이 쓰고 있어요:
$conflict"
avail_kb=$(df -Pk /srv 2>/dev/null | awk 'NR==2{print $4}')
[ "${avail_kb:-0}" -gt $((3 * 1024 * 1024)) ] || warn "/srv 디스크 여유가 3GB 보다 적어요 ($(df -h /srv | awk 'NR==2{print $4}')) — 릴리스 3개 · 백업 14일을 두려면 늘려 주세요"
log "메모리 (MB):"; free -m | sed 's/^/    /'
swap_total=$(free -m | awk '/^Swap:/{print $2}')

# 스왑 (선택 · 없을 때만): 메모리가 순간적으로 몰려도 OOM 대신 조금 느려지게 — Frogs 에도 도움이 된다
if [ -n "${ADD_SWAP:-}" ]; then
  if [ "${swap_total:-0}" -gt 0 ]; then log "스왑이 이미 있어요 (${swap_total}MB) — 그대로"
  elif [ -e /swapfile-sotdam ]; then warn "/swapfile-sotdam 가 이미 있어요 — 손으로 확인 (swapon --show)"
  else
    [[ "$ADD_SWAP" =~ ^[0-9]+G$ ]] || die "ADD_SWAP 은 2G 같은 꼴이에요"
    fallocate -l "$ADD_SWAP" /swapfile-sotdam && chmod 600 /swapfile-sotdam && mkswap /swapfile-sotdam >/dev/null && swapon /swapfile-sotdam
    grep -q '^/swapfile-sotdam ' /etc/fstab || echo '/swapfile-sotdam none swap sw 0 0' >> /etc/fstab
    log "스왑 $ADD_SWAP 만듦 (/swapfile-sotdam)"
  fi
fi

# ───────── 1) 사용자 · 폴더 · .env ─────────
log "1) 사용자 · 폴더"
id sotdam >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --no-create-home --shell /usr/sbin/nologin sotdam
install -d -m 755 /srv/sotdam-releases
install -d -m 750 -o root -g sotdam "$SHARED"
install -d -m 750 -o sotdam -g sotdam "$DATA" "$DATA/db" "$DATA/uploads" "$DATA/cache" "$DATA/tmp"
install -d -m 700 -o sotdam -g sotdam "$DATA/backups"
install -d -m 755 /var/www/sotdam-acme
if [ ! -f "$SHARED/.env" ]; then
  command -v openssl >/dev/null || apt-get install -y --no-install-recommends openssl
  T=$(mktemp)
  tr -d '\r' < "$HERE/env.example" > "$T"
  setv() { local k=$1 v=$2; sed -i -E "s|^${k}=.*$|${k}=${v}|" "$T"; }
  setv SOTDAM_JWT_SECRET "$(openssl rand -hex 32)"
  setv SOTDAM_RC_WEBHOOK_SECRET "$(openssl rand -hex 32)"
  setv SOTDAM_PG_WEBHOOK_SECRET "$(openssl rand -hex 32)"
  setv SOTDAM_BACKUP_TOKEN "$(openssl rand -hex 32)"
  setv SOTDAM_WEB_URL "https://$SOTDAM_DOMAIN"
  setv SOTDAM_FILES_URL "https://$SOTDAM_DOMAIN"
  setv SOTDAM_CORS_ORIGINS "https://$SOTDAM_DOMAIN,https://$SOTDAM_CONSOLE_DOMAIN"
  install -m 640 -o root -g sotdam "$T" "$SHARED/.env"
  rm -f -- "$T"
  log "→ $SHARED/.env 를 만들었어요 (비밀값 4개는 무작위로 채움 · 결제 · AI · 알림 키는 비어 있음 — env.example 설명 보고 채우기)"
else
  chown root:sotdam "$SHARED/.env"; chmod 640 "$SHARED/.env"
  log "$SHARED/.env 는 이미 있어요 — 그대로 (도메인을 바꿨다면 SOTDAM_WEB_URL · SOTDAM_FILES_URL · SOTDAM_CORS_ORIGINS 를 손으로)"
fi
cat > "$SHARED/nginx.env" <<EOF
# setup.sh 가 쓴다 (nginx-apply.sh 가 읽는다) — 도메인을 바꾸려면 setup.sh 를 새 값으로 다시 돌린다
SOTDAM_DOMAIN=$SOTDAM_DOMAIN
SOTDAM_CONSOLE_DOMAIN=$SOTDAM_CONSOLE_DOMAIN
SOTDAM_CERT_NAME=$SOTDAM_CERT_NAME
SOTDAM_MAX_UPLOAD=$SOTDAM_MAX_UPLOAD
EOF
chmod 644 "$SHARED/nginx.env"

# ───────── 2) Java 25 (Temurin JRE) ─────────
have_java25() { [ -x "$JRE/bin/java" ] && "$JRE/bin/java" -version 2>&1 | grep -q 'version "25'; }
if have_java25; then
  log "2) Java 25 이미 있음: $(readlink -f "$JRE")"
else
  log "2) Java 25 설치 (Temurin JRE)"
  prev_java=$(readlink -f "$(command -v java 2>/dev/null || true)" 2>/dev/null || true)
  jhome=""
  codename=$(. /etc/os-release && echo "${VERSION_CODENAME:-noble}")
  if install -d -m 755 /etc/apt/keyrings \
     && curl -fsSL https://packages.adoptium.net/artifactory/api/gpg/key/public -o /etc/apt/keyrings/adoptium.asc \
     && echo "deb [signed-by=/etc/apt/keyrings/adoptium.asc] https://packages.adoptium.net/artifactory/deb $codename main" > /etc/apt/sources.list.d/adoptium.list \
     && apt-get update -o Dir::Etc::sourcelist=sources.list.d/adoptium.list -o Dir::Etc::sourceparts=- -o APT::Get::List-Cleanup=0 \
     && apt-get install -y --no-install-recommends temurin-25-jre; then
    jbin=$(dpkg -L temurin-25-jre | grep -E '/bin/java$' | head -n 1)
    [ -n "$jbin" ] && jhome=$(dirname "$(dirname "$jbin")")
  else
    warn "apt(Adoptium) 설치 실패 → 공식 tar.gz 로 /opt/sotdam-jre-25 에 풀어요"
  fi
  if [ -z "$jhome" ]; then
    case "$(uname -m)" in x86_64) arch=x64 ;; aarch64) arch=aarch64 ;; *) die "모르는 CPU: $(uname -m)" ;; esac
    T=$(mktemp)
    curl -fsSL "https://api.adoptium.net/v3/binary/latest/25/ga/linux/$arch/jre/hotspot/normal/eclipse" -o "$T"
    install -d -m 755 /opt/sotdam-jre-25
    tar -xzf "$T" -C /opt/sotdam-jre-25 --strip-components=1
    rm -f -- "$T"
    jhome=/opt/sotdam-jre-25
  fi
  ln -sfn "$jhome" "$JRE"
  # 다른 프로그램이 쓰던 기본 java 가 있었으면 그대로 되돌린다 (SOTDAM 은 /opt/sotdam-jre 만 쓴다)
  now_java=$(readlink -f "$(command -v java 2>/dev/null || true)" 2>/dev/null || true)
  if [ -n "$prev_java" ] && [ "$now_java" != "$prev_java" ]; then
    update-alternatives --set java "$prev_java" >/dev/null 2>&1 && log "기본 java 를 원래대로: $prev_java" || warn "기본 java 가 바뀌었어요 ($prev_java → $now_java) — update-alternatives --config java 로 확인"
  fi
  have_java25 || die "Java 25 확인 실패: $JRE/bin/java -version"
fi
log "   $("$JRE/bin/java" -version 2>&1 | head -n 1)"

# ───────── 3) Node ─────────
if command -v node >/dev/null; then
  nv=$(node -p 'process.versions.node'); nmaj=${nv%%.*}; npath=$(command -v node)
  [ "$nmaj" -ge 20 ] || die "이 서버의 node 는 $nv ($npath) — Next.js 16 은 20.9 이상이 필요해요. Frogs 가 쓰는 node 라 바꾸지 않았어요 (README '서버에서 먼저 확인할 것')"
  case "$npath" in /usr/bin/node|/usr/local/bin/node) ;; *) die "node 가 $npath 에 있어요 — systemd 에서 찾을 수 있게 /usr/bin 또는 /usr/local/bin 의 node 가 필요해요" ;; esac
  log "3) Node $nv 그대로 씀 ($npath — Frogs 와 같은 것)"
else
  log "3) Node 가 없어 Node 22 설치 (NodeSource)"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# 작은 도구들 (없을 때만): envsubst · curl · python3(백업 확인 · 알림) · ffmpeg(영상으로 레시피 가져오기 — 장면 · 소리 뽑기)
for pkg in gettext-base curl python3 ca-certificates ffmpeg; do
  dpkg -s "$pkg" >/dev/null 2>&1 || apt-get install -y --no-install-recommends "$pkg"
done

# ───────── 4) systemd ─────────
log "4) systemd"
changed=0
for u in "${UNITS[@]}"; do
  if ! cmp -s "$HERE/$u" "/etc/systemd/system/$u"; then install -m 644 "$HERE/$u" "/etc/systemd/system/$u"; changed=1; fi
done
[ "$changed" = 0 ] || systemctl daemon-reload
systemctl enable sotdam-api sotdam-web sotdam-console >/dev/null 2>&1
if [ -L /srv/sotdam ]; then systemctl enable --now sotdam-backup.timer >/dev/null 2>&1; else log "   백업 타이머는 첫 배포 뒤에 켠다 (release.sh)"; fi

# ───────── 5) nginx ─────────
log "5) nginx"
bash "$HERE/nginx-apply.sh"

# ───────── 6) HTTPS 인증서 ─────────
if [ -f "/etc/letsencrypt/live/$SOTDAM_CERT_NAME/fullchain.pem" ]; then
  log "6) 인증서 이미 있음 ($SOTDAM_CERT_NAME) — https 로 열려 있어요"
elif [ -z "$EMAIL" ]; then
  log "6) EMAIL 이 없어 인증서는 건너뛰어요 — DNS 를 이 서버로 돌린 뒤 setup.sh 를 EMAIL=… 과 함께 다시"
elif ! command -v certbot >/dev/null; then
  warn "6) certbot 이 없어요 (Frogs 서버라면 있어야 해요) — apt-get install certbot 뒤 다시"
else
  ext_ip=$(curl -fsS -m 3 -H 'Metadata-Flavor: Google' http://169.254.169.254/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip 2>/dev/null || true)
  dns_ok=1
  for d in "$SOTDAM_DOMAIN" "$SOTDAM_CONSOLE_DOMAIN"; do
    ip=$(getent ahostsv4 "$d" 2>/dev/null | awk 'NR==1{print $1}')
    if [ -z "$ip" ]; then warn "$d 가 아직 DNS 에 없어요"; dns_ok=0
    elif [ -n "$ext_ip" ] && [ "$ip" != "$ext_ip" ]; then warn "$d → $ip (이 서버는 $ext_ip)"; dns_ok=0; fi
  done
  if [ "$dns_ok" = 1 ]; then
    log "6) 인증서 받기 (certbot certonly --webroot · 이름 $SOTDAM_CERT_NAME)"
    if certbot certonly --webroot -w /var/www/sotdam-acme --cert-name "$SOTDAM_CERT_NAME" -d "$SOTDAM_DOMAIN" -d "$SOTDAM_CONSOLE_DOMAIN" \
         -m "$EMAIL" --agree-tos -n --deploy-hook "systemctl reload nginx"; then
      bash "$HERE/nginx-apply.sh"
      log "✅ HTTPS 준비 완료 (갱신은 certbot 타이머가 Frogs 인증서와 함께 · 갱신 뒤 nginx reload)"
    else
      warn "인증서 받기 실패 — DNS 를 확인한 뒤 setup.sh 를 다시 (http 설정은 그대로)"
    fi
  else
    warn "6) DNS 가 아직 이 서버를 가리키지 않아 인증서는 건너뛰어요 — DNS 를 바꾸고 몇 분 뒤 setup.sh 를 다시"
  fi
fi

echo
log "끝. 다음:"
echo "   · $SHARED/.env 확인 (sudo nano $SHARED/.env — 결제 · AI · 알림 키는 필요할 때)"
echo "   · 이 PC 에서: SOTDAM_DOMAIN=$SOTDAM_DOMAIN SOTDAM_CONSOLE_DOMAIN=$SOTDAM_CONSOLE_DOMAIN bash deploy/gcp/deploy.sh"
echo "   · 첫 배포 뒤 마스터 계정: bash deploy/gcp/deploy.sh --create-master"
