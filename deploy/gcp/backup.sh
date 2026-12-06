#!/usr/bin/env bash
# SOTDAM 운영 DB(H2 파일) 백업 → zip · 14일 보관 → (BACKUP_GCS_BUCKET 이 있으면) Google Cloud Storage 에도
#  서버에서 매일 04:30(KST) sotdam-backup.timer 가 실행한다 · release.sh 는 배포 직전에 BACKUP_TAG=predeploy BACKUP_NO_UPLOAD=1 로 한 번 더
#  실패하면 notify.sh 로 알린다 (SOTDAM_ALERT_* — /srv/sotdam-shared/.env)
#
#  방법 (왜 이렇게?): H2 파일 DB 는 돌고 있는 API 가 잠그고 쓴다. 밖에서 파일을 그냥 복사하면 쓰는 중인 상태가 섞일 수 있고,
#   H2 Shell 로 붙으려면 AUTO_SERVER(포트를 하나 더 연다)가 필요하다. 그래서 API 안에서 H2 의 온라인 백업 'BACKUP TO' 를 돌린다:
#   POST http://127.0.0.1:4100/internal/backup (X-Backup-Token = .env 의 SOTDAM_BACKUP_TOKEN · 서버 안에서만 · nginx 는 안 넘긴다)
#   → /srv/sotdam-data/backups/sotdam-<날짜-시각>-<태그>.zip (안에 sotdam.mv.db 하나)
#   API 가 멈춰 있으면(잠금 없음) DB 파일을 그대로 zip 한다.
#  확인: bash restore-check.sh  (최근 백업을 임시 폴더에 풀어 H2 로 열고 표별 행 수)
#  되돌리기 (손으로):
#   sudo systemctl stop sotdam-api
#   sudo cp -p /srv/sotdam-data/db/sotdam.mv.db /srv/sotdam-data/db/sotdam.mv.db.before-restore
#   sudo python3 -m zipfile -e /srv/sotdam-data/backups/<파일>.zip /srv/sotdam-data/db/   (sotdam.mv.db 를 덮어쓴다)
#   sudo chown sotdam:sotdam /srv/sotdam-data/db/sotdam.mv.db && sudo systemctl start sotdam-api
set -Eeuo pipefail
umask 077 # 백업에는 회원 개인정보가 있다 → root · sotdam 만
HERE=$(cd "$(dirname "$0")" && pwd)
ENV_FILE=${ENV_FILE:-/srv/sotdam-shared/.env}
envget() {
  local k=$1 v=${!1:-}
  if [ -z "$v" ] && [ -r "$ENV_FILE" ]; then
    v=$(grep -E "^${k}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/; s/^'"'"'(.*)'"'"'$/\1/' || true)
  fi
  printf '%s' "$v"
}
# 실패 알림: systemd 로 돌 때는 sotdam-backup.service 의 OnFailure 가 알리므로 여기서는 보내지 않는다 (두 번 가지 않게)
[ "${BACKUP_UNDER_SYSTEMD:-}" = 1 ] || trap 'bash "$HERE/notify.sh" "DB 백업 실패 (backup.sh ${LINENO}번째 줄)"' ERR

DB=$(envget SOTDAM_DB_PATH); DB=${DB:-/srv/sotdam-data/db/sotdam}
DIR=$(envget SOTDAM_BACKUP_DIR); DIR=${DIR:-/srv/sotdam-data/backups}
TOKEN=$(envget SOTDAM_BACKUP_TOKEN)
TAG=${BACKUP_TAG:-daily}
PORT=$(envget SOTDAM_API_PORT); PORT=${PORT:-4100}
[ -f "$DB.mv.db" ] || { echo "DB 파일이 없어요: $DB.mv.db" >&2; false; }
install -d -m 700 -o sotdam -g sotdam "$DIR" 2>/dev/null || mkdir -p "$DIR"

if systemctl is-active --quiet sotdam-api; then
  [ -n "$TOKEN" ] || { echo "SOTDAM_BACKUP_TOKEN 이 .env 에 없어요" >&2; false; }
  res=$(curl -fsS -m 600 -X POST -H "X-Backup-Token: $TOKEN" "http://127.0.0.1:$PORT/internal/backup?tag=$TAG") \
    || { echo "API 백업 요청 실패 (sotdam-api 로그: journalctl -u sotdam-api -n 50)" >&2; false; }
  f=$(printf '%s' "$res" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d.get("ok"), d; print(d["file"])')
else
  # API 가 멈춰 있다 = 아무도 DB 를 잡고 있지 않다 → 파일을 그대로 zip (안의 이름은 API 백업과 같은 sotdam.mv.db)
  f="$DIR/sotdam-$(TZ=Asia/Seoul date +%Y%m%d-%H%M%S)-${TAG}.zip"
  python3 - "$DB.mv.db" "$f" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[2], "w", zipfile.ZIP_DEFLATED) as z:
    z.write(sys.argv[1], "sotdam.mv.db")
PY
  echo "(API 가 멈춰 있어 DB 파일을 그대로 묶었어요)"
fi
[ -s "$f" ] || { echo "백업 파일이 비었어요: $f" >&2; false; }
python3 -m zipfile -t "$f" >/dev/null || { echo "zip 확인 실패: $f" >&2; false; }
chmod 600 "$f"
find "$DIR" -maxdepth 1 -name 'sotdam-*.zip' -mtime +14 -delete
echo "backup: $f ($(du -h "$f" | cut -f1))"

# ---- 서버 밖 보관 (Google Cloud Storage) — Frogs 와 같은 버킷을 써도 된다 (sotdam/db/ 아래에 둔다) ----
BUCKET=$(envget BACKUP_GCS_BUCKET)
KEYF=$(envget BACKUP_GCS_KEY)
[ -n "$KEYF" ] && export CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE="$KEYF"
if [ -n "$BUCKET" ] && [ -z "${BACKUP_NO_UPLOAD:-}" ]; then
  BUCKET=${BUCKET#gs://}; BUCKET=${BUCKET%/}
  up="$f"
  # 서버 밖 사본 암호화 (선택): BACKUP_ENC_KEY_FILE = 암호 한 줄이 든 파일 (600 · 잃으면 못 푼다 — 서버 밖에도 보관)
  #  풀기: openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:<암호 파일> -in X.zip.enc -out X.zip
  ENCF=$(envget BACKUP_ENC_KEY_FILE)
  if [ -n "$ENCF" ]; then
    [ -r "$ENCF" ] || { echo "BACKUP_ENC_KEY_FILE 을 읽을 수 없어요: $ENCF" >&2; false; }
    openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$ENCF" -in "$f" -out "$f.enc"
    up="$f.enc"
  fi
  dest="gs://$BUCKET/sotdam/db/$(basename "$up")"
  export PATH="$PATH:/snap/bin:/usr/lib/google-cloud-sdk/bin"
  if command -v gcloud >/dev/null; then gcloud storage cp --quiet "$up" "$dest"
  elif command -v gsutil >/dev/null; then gsutil -q cp "$up" "$dest"
  else echo "gcloud · gsutil 이 없어요 (Google Cloud CLI 설치 필요)" >&2; false; fi
  [ "$up" = "$f" ] || rm -f "$up"
  echo "uploaded: $dest"
fi
