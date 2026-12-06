#!/usr/bin/env bash
# 서버에서 root 로 도는 SOTDAM 배포 본체 — 이 PC 의 deploy.sh 가 /tmp 에 올려서 실행한다 (직접 실행해도 된다)
#   release.sh deploy <릴리스 이름> <tar.gz>   새 릴리스 폴더에 풀기 → 배포 전 백업 → 링크 바꾸기 → sotdam-* 만 재시작 → 상태 확인 (실패하면 되돌림)
#   release.sh rollback                         바로 이전 릴리스로 바꾸고 재시작 (DB 는 되돌리지 않는다)
#   release.sh status                           릴리스 목록 · 지금 쓰는 것 · 서비스 상태 · 메모리
#
# 폴더 구조 (모두 sotdam 이름 — Frogs 의 /srv/frogs* 는 건드리지 않는다)
#   /srv/sotdam               → 지금 릴리스를 가리키는 링크 (systemd · nginx 는 늘 이 주소만 쓴다)
#   /srv/sotdam-releases/<짧은 커밋>-<UTC 시각>   릴리스 하나 (빌드는 이 PC 에서 끝나 서버에서는 풀기만 한다 · 최근 KEEP=3 개)
#       api/sotdam-api.jar · api/static/seed (nginx 가 바로 주는 시드 사진)
#       web/ · console/  (Next standalone — apps/<앱>/server.js) · static/<앱>/_next/static → 빌드 조각 링크 (nginx)
#       deploy/gcp/ (이 스크립트들 · systemd · nginx 틀) · .env → /srv/sotdam-shared/.env
#   /srv/sotdam-shared/.env   설정 (640 root:sotdam) · nginx.env (도메인 — setup.sh)
#   /srv/sotdam-data          DB(db/) · 올린 파일(uploads/) · 백업(backups/) · Next 캐시(cache/) · 임시(tmp/) — 릴리스와 상관없음
#
# Frogs 를 위해 지키는 것: Frogs 서비스 · nginx 를 재시작하지 않는다 (nginx 는 nginx -t 가 된 뒤 reload 만 · nginx-apply.sh)
set -Eeuo pipefail
trap 'echo "❌ release.sh ${BASH_COMMAND} (${LINENO}번째 줄) 에서 멈췄어요" >&2' ERR

APP=${APP:-/srv/sotdam}
RELEASES=${RELEASES:-/srv/sotdam-releases}
SHARED=${SHARED:-/srv/sotdam-shared}
DATA=${DATA:-/srv/sotdam-data}
KEEP=${KEEP:-3}
AUTO_ROLLBACK=${AUTO_ROLLBACK:-1}   # 재시작 뒤 상태 확인이 실패하면 이전 릴리스로 되돌린다 (0 = 그대로 둔다)
MARK=.sotdam-release                 # 다 풀린 릴리스 표시 (되돌릴 수 있는 릴리스)
SERVICES=(sotdam-api sotdam-web sotdam-console)
UNITS=(sotdam-api.service sotdam-web.service sotdam-console.service sotdam-backup.service sotdam-backup.timer sotdam-alert@.service)
NEXT_DIST=.next-deploy               # deploy.sh 가 빌드한 Next 폴더 이름 (개발 서버의 .next 와 따로)

log() { echo "[$(date '+%H:%M:%S')] $*"; }
die() { echo "❌ $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "root 로 실행해 주세요 (sudo bash release.sh …)"

ts_of() { local n; n=$(basename "$1"); echo "${n##*-}"; }
releases() {
  local d
  for d in "$RELEASES"/*/; do
    d=${d%/}
    [ -d "$d" ] && [ -f "$d/$MARK" ] || continue
    echo "$(ts_of "$d") $d"
  done | sort | cut -d' ' -f2-
}
current() { if [ -L "$APP" ]; then readlink -f "$APP"; fi; }

# 릴리스 폴더만 지운다 (/srv/sotdam-releases/<이름> 꼴이 아니면 거절)
remove_release() {
  local d=${1:?}
  case "$d" in "${RELEASES:?}"/?*) ;; *) die "릴리스 폴더가 아니라서 지우지 않아요: $d" ;; esac
  rm -rf -- "${d:?}"
}

# 링크를 한 번에 바꾼다 (새 링크를 만든 뒤 rename — 중간에 주소가 비는 순간이 없다)
switch_to() {
  local target=$1
  [ -d "$target" ] || die "릴리스가 없어요: $target"
  if [ -e "$APP" ] && [ ! -L "$APP" ]; then die "$APP 가 링크가 아니에요 — 손으로 확인해 주세요"; fi
  ln -sfn "$target" "$APP.new-link"
  mv -T "$APP.new-link" "$APP"
  log "지금 릴리스 → $target"
}

# 상태 확인: API 는 준비(readiness — 시드 · 공개 레시피 가져오기까지 끝남)까지, 화면 · 콘솔은 첫 화면이 400 미만으로 오는지
http_ok() { local c; c=$(curl -sS -o /dev/null -m 15 -w '%{http_code}' "$1" 2>/dev/null || echo 000); [ "$c" -ge 200 ] && [ "$c" -lt 400 ]; }
health() {
  local i
  for i in $(seq 1 150); do curl -fsS -m 5 http://127.0.0.1:4100/actuator/health/readiness 2>/dev/null | grep -q '"UP"' && break; sleep 2; done
  curl -fsS -m 5 http://127.0.0.1:4100/actuator/health/readiness 2>/dev/null | grep -q '"UP"' || { echo "API(4100) 준비 안 됨 — journalctl -u sotdam-api -n 100" >&2; return 1; }
  curl -fsS -m 5 http://127.0.0.1:4100/api/v1/health | grep -q '"ok":true' || { echo "API /api/v1/health 응답 없음" >&2; return 1; }
  for i in $(seq 1 30); do http_ok http://127.0.0.1:4101/ && break; sleep 2; done
  http_ok http://127.0.0.1:4101/ || { echo "화면(4101) 응답 없음 — journalctl -u sotdam-web -n 100" >&2; return 1; }
  for i in $(seq 1 30); do http_ok http://127.0.0.1:4102/login && break; sleep 2; done
  http_ok http://127.0.0.1:4102/login || { echo "콘솔(4102) 응답 없음 — journalctl -u sotdam-console -n 100" >&2; return 1; }
  log "상태 확인 통과 (API · 화면 · 콘솔)"
}
restart_and_check() {
  # API 먼저(DB 마이그레이션 · 시드), 화면 · 콘솔은 그 뒤 (화면은 API 가 늦게 떠도 다시 부른다)
  systemctl restart sotdam-api
  systemctl restart sotdam-web sotdam-console
  health
}

# systemd 파일: 바뀌었을 때만 넣고 daemon-reload (Frogs 유닛은 건드리지 않는다)
install_units() {
  local src=$1/deploy/gcp u changed=0
  for u in "${UNITS[@]}"; do
    [ -f "$src/$u" ] || die "$src/$u 가 없어요"
    if ! cmp -s "$src/$u" "/etc/systemd/system/$u"; then install -m 644 "$src/$u" "/etc/systemd/system/$u"; changed=1; fi
  done
  if [ "$changed" = 1 ]; then systemctl daemon-reload; log "systemd 파일 갱신"; fi
  systemctl enable "${SERVICES[@]}" >/dev/null 2>&1
}

env_value() { grep -E "^$1=" "$SHARED/.env" | tail -n 1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/; s/^'"'"'(.*)'"'"'$/\1/' || true; }

check_env() {
  [ -f "$SHARED/.env" ] || die "$SHARED/.env 가 없어요 (deploy/gcp/env.example 을 보고 채운 뒤 다시)"
  chown root:sotdam "$SHARED/.env"; chmod 640 "$SHARED/.env"
  local k missing=""
  for k in SOTDAM_JWT_SECRET SOTDAM_RC_WEBHOOK_SECRET SOTDAM_PG_WEBHOOK_SECRET SOTDAM_BACKUP_TOKEN SOTDAM_CORS_ORIGINS SOTDAM_WEB_URL SOTDAM_FILES_URL; do
    [ -n "$(env_value "$k")" ] || missing="$missing $k"
  done
  [ -z "$missing" ] || die ".env 에 값이 없어요:$missing (env.example · openssl rand -hex 32) — 지금 서비스는 그대로"
}

# 새 릴리스 폴더 정리: 권한(코드는 root 소유 · sotdam 은 읽기만) · 공용 링크 · Next 캐시는 데이터 폴더로 · nginx 가 주는 빌드 조각 링크
prepare_release() {
  local R=${1:?} app
  chown -R root:root "$R"
  chmod -R u=rwX,go=rX "$R"
  ln -sfn "$SHARED/.env" "$R/.env"
  for app in web console; do
    [ -f "$R/$app/apps/$app/server.js" ] || die "$app/apps/$app/server.js 가 없어요 (deploy.sh 빌드 확인)"
    [ -d "$R/$app/apps/$app/$NEXT_DIST/static" ] || die "$app/apps/$app/$NEXT_DIST/static 이 없어요"
    install -d -m 750 -o sotdam -g sotdam "$DATA/cache/$app"
    # 빌드에 딸려 온 캐시 폴더 자리를 데이터 폴더 링크로 (릴리스 폴더는 읽기 전용)
    if [ -e "${R:?}/$app/apps/$app/${NEXT_DIST:?}/cache" ] && [ ! -L "${R:?}/$app/apps/$app/${NEXT_DIST:?}/cache" ]; then
      rm -rf -- "${R:?}/${app:?}/apps/${app:?}/${NEXT_DIST:?}/cache"
    fi
    ln -sfn "$DATA/cache/$app" "$R/$app/apps/$app/$NEXT_DIST/cache"
    mkdir -p "$R/static/$app/_next"
    ln -sfn "$R/$app/apps/$app/$NEXT_DIST/static" "$R/static/$app/_next/static"
  done
  [ -f "$R/api/sotdam-api.jar" ] || die "api/sotdam-api.jar 가 없어요"
  [ -d "$R/api/static/seed" ] || echo "⚠️ api/static/seed 가 없어요 — 시드 사진은 API(jar)가 준다"
}

# 바로 전 릴리스의 Next 빌드 조각도 남긴다: 이미 열어 둔 화면이 예전 조각을 불러도 404 가 나지 않게 (30일 안 · 덮어쓰지 않음)
carry_static() {
  local PREV=$1 NEW=$2 app from to before after
  [ -n "$PREV" ] || return 0
  for app in web console; do
    from="$PREV/$app/apps/$app/$NEXT_DIST/static"; to="$NEW/$app/apps/$app/$NEXT_DIST/static"
    [ -d "$from" ] && [ -d "$to" ] || continue
    before=$(find "$to" -type f | wc -l)
    # --update=none: 이미 있는 파일은 건너뛴다 (coreutils 9.4 의 cp -n 은 건너뛰면 실패로 끝나서 쓰지 않는다)
    (cd "$from" && find . -type f -mtime -30 -print0 | xargs -0 -r cp -p --update=none --parents -t "$to") || echo "⚠️ 지난 $app 빌드 조각 복사 일부 실패 (배포는 계속)"
    after=$(find "$to" -type f | wc -l)
    log "지난 $app 빌드 조각 $((after - before))개를 함께 둠"
  done
}

prune() {
  local cur all n d
  cur=$(current)
  all=$(releases)
  n=$(printf '%s\n' "$all" | grep -c . || true)
  if [ "$n" -gt "$KEEP" ]; then
    printf '%s\n' "$all" | head -n $((n - KEEP)) | while read -r d; do
      if [ -n "$d" ] && [ "$d" != "$cur" ]; then remove_release "$d"; log "지난 릴리스 지움: $(basename "$d")"; fi
    done
  fi
  for d in "$RELEASES"/*/; do
    d=${d%/}
    [ -d "$d" ] || continue
    if [ ! -f "$d/$MARK" ] && [ "$d" != "$cur" ]; then remove_release "$d"; log "끝나지 않은 릴리스 지움: $(basename "$d")"; fi
  done
  return 0
}

cmd_deploy() {
  local ID=${1:?릴리스 이름}; local TGZ=${2:?tar.gz 경로}
  [[ "$ID" =~ ^[0-9a-f]{7,40}-[0-9]{14}$ ]] || die "릴리스 이름 형식이 아니에요: $ID"
  [ -f "$TGZ" ] || die "올린 파일이 없어요: $TGZ"
  id sotdam >/dev/null 2>&1 || die "sotdam 사용자가 없어요 — setup.sh 를 먼저"
  [ -x /opt/sotdam-jre/bin/java ] || die "/opt/sotdam-jre/bin/java 가 없어요 — setup.sh 를 먼저"
  check_env
  local NEW="$RELEASES/$ID" PREV
  [ -e "$NEW" ] && die "이미 있는 릴리스예요: $NEW"
  PREV=$(current)

  log "① 풀기 → $NEW"
  install -d -m 755 "$RELEASES"
  mkdir -p "$NEW"
  tar -xzf "$TGZ" -C "$NEW" --no-same-owner
  rm -f -- "$TGZ"
  prepare_release "$NEW"
  install -d -m 750 -o sotdam -g sotdam "$DATA" "$DATA/db" "$DATA/uploads" "$DATA/cache" "$DATA/tmp"
  install -d -m 700 -o sotdam -g sotdam "$DATA/backups"

  log "② systemd · nginx"
  install_units "$NEW"
  if [ -f "$SHARED/nginx.env" ]; then
    bash "$NEW/deploy/gcp/nginx-apply.sh" || echo "⚠️ nginx 설정을 바꾸지 못했어요 (돌던 설정 그대로) — 위 메시지 확인 · 배포는 계속해요"
  else
    echo "⚠️ $SHARED/nginx.env 가 없어 nginx 는 건너뛰어요 (setup.sh)"
  fi

  # ③ 새 jar 가 DB 구조를 바꾸기(Flyway) 전에 늘 새 백업 (서버 안에만 · 실패하면 배포를 멈춘다 — 지금 서비스는 그대로). DB 가 아직 없으면(첫 배포) 건너뛴다
  local DB; DB=$(env_value SOTDAM_DB_PATH); DB=${DB:-$DATA/db/sotdam}
  if [ -f "$DB.mv.db" ]; then
    log "③ 배포 전 백업"
    ENV_FILE="$SHARED/.env" BACKUP_TAG=predeploy BACKUP_NO_UPLOAD=1 BACKUP_UNDER_SYSTEMD=1 bash "$NEW/deploy/gcp/backup.sh" \
      || die "배포 전 백업 실패 — 배포를 멈춰요 (지금 서비스는 그대로)"
  else
    log "③ 운영 DB($DB.mv.db)가 아직 없어 배포 전 백업은 건너뛰어요 (첫 배포)"
  fi

  carry_static "$PREV" "$NEW"
  echo "$ID $(date -u '+%Y-%m-%dT%H:%M:%SZ')" > "$NEW/$MARK"

  log "④ 바꾸기 · 재시작 (sotdam-api → sotdam-web · sotdam-console)"
  switch_to "$NEW"
  if restart_and_check; then
    log "✅ 새 릴리스로 바꿨어요: $ID"
  else
    if [ "$AUTO_ROLLBACK" = 1 ] && [ -n "$PREV" ]; then
      echo "⚠️ 상태 확인 실패 → 이전 릴리스로 되돌려요: $(basename "$PREV") (DB 구조 변경은 그대로 — Flyway 는 새 칸 · 표를 더하기만 해서 예전 jar 도 돈다)"
      switch_to "$PREV"
      restart_and_check || echo "⚠️ 이전 릴리스도 상태 확인 실패 — journalctl -u sotdam-api -u sotdam-web -u sotdam-console -n 100"
      mv "$NEW/$MARK" "$NEW/.sotdam-release-failed" 2>/dev/null || true
      die "배포 실패: $ID (되돌렸어요)"
    fi
    die "상태 확인 실패: journalctl -u sotdam-api -u sotdam-web -u sotdam-console -n 100 · 되돌리기: deploy.sh --rollback"
  fi
  systemctl enable --now sotdam-backup.timer >/dev/null 2>&1 || echo "⚠️ 백업 타이머를 켜지 못했어요: systemctl status sotdam-backup.timer"
  prune
}

cmd_rollback() {
  [ -L "$APP" ] || die "$APP 가 아직 없어요 (되돌릴 릴리스 없음)"
  local cur cts prev="" d
  cur=$(current); cts=$(ts_of "$cur")
  while read -r d; do
    [ -n "$d" ] || continue
    if [[ "$(ts_of "$d")" < "$cts" ]]; then prev=$d; fi
  done < <(releases)
  [ -n "$prev" ] || die "지금($(basename "$cur"))보다 이전 릴리스가 없어요"
  log "되돌리기: $(basename "$cur") → $(basename "$prev")"
  install_units "$prev"
  switch_to "$prev"
  restart_and_check || die "되돌린 뒤 상태 확인 실패 — journalctl -u sotdam-api -u sotdam-web -u sotdam-console -n 100"
  log "✅ 되돌렸어요. DB 는 되돌리지 않았어요 (필요하면 $DATA/backups 의 *-predeploy.zip · backup.sh 머리말)"
}

cmd_status() {
  local cur d s
  cur=$(current)
  echo "지금: ${cur:-(아직 배포 없음)}"
  releases | while read -r d; do
    if [ -n "$d" ]; then echo "  $( [ "$d" = "$cur" ] && echo '*' || echo ' ') $(basename "$d")  $(cut -d' ' -f2 "$d/$MARK" 2>/dev/null || true)"; fi
  done
  echo "서비스 (상태 · 지금 메모리):"
  for s in "${SERVICES[@]}" sotdam-backup.timer; do
    printf '  %-22s %-10s %s\n' "$s" "$(systemctl is-active "$s" 2>/dev/null || true)" \
      "$(systemctl show -p MemoryCurrent --value "$s" 2>/dev/null | awk '{ if ($1 ~ /^[0-9]+$/) printf "%.0fMB", $1/1048576 }')"
  done
  echo "서버 메모리:"; free -m | sed 's/^/  /'
  echo "최근 백업:"; { ls -1t "$DATA/backups"/sotdam-*.zip 2>/dev/null || true; } | head -n 3 | sed 's/^/  /'
}

case "${1:-}" in
  deploy) shift; cmd_deploy "$@" ;;
  rollback) cmd_rollback ;;
  status) cmd_status ;;
  *) die "사용: release.sh deploy <이름> <tar.gz> | rollback | status" ;;
esac
