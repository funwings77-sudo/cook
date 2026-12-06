#!/usr/bin/env bash
# 백업이 정말 되살릴 수 있는지 확인: 최근 백업 zip 을 임시 폴더에 풀어 H2 로 열고 주요 표 행 수를 보여 준다 (운영 DB 는 건드리지 않는다)
#  사용 (서버에서 root): bash restore-check.sh            → /srv/sotdam-data/backups 의 가장 최근 파일
#                        bash restore-check.sh gcs        → BACKUP_GCS_BUCKET 의 가장 최근 파일을 받아서 (서버 밖 백업 확인)
#                        bash restore-check.sh <파일.zip>
#  한 달에 한 번쯤. 행 수가 운영(콘솔의 회원 · 레시피 수)과 비슷하면 된다
#  H2 도구는 지금 릴리스 jar 안의 h2-*.jar 를 꺼내 쓴다 (따로 설치하지 않는다) · 메모리 128MB 로만
set -euo pipefail
ENV_FILE=${ENV_FILE:-/srv/sotdam-shared/.env}
JAR=${JAR:-/srv/sotdam/api/sotdam-api.jar}
JAVA=${JAVA:-/opt/sotdam-jre/bin/java}
envget() {
  local k=$1 v=${!1:-}
  if [ -z "$v" ] && [ -r "$ENV_FILE" ]; then
    v=$(grep -E "^${k}=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/; s/^'"'"'(.*)'"'"'$/\1/' || true)
  fi
  printf '%s' "$v"
}
DIR=$(envget SOTDAM_BACKUP_DIR); DIR=${DIR:-/srv/sotdam-data/backups}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

src=${1:-}
if [ "$src" = gcs ]; then
  BUCKET=$(envget BACKUP_GCS_BUCKET); BUCKET=${BUCKET#gs://}; BUCKET=${BUCKET%/}
  KEYF=$(envget BACKUP_GCS_KEY); [ -n "$KEYF" ] && export CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE="$KEYF"
  [ -n "$BUCKET" ] || { echo "BACKUP_GCS_BUCKET 이 없어요" >&2; exit 1; }
  export PATH="$PATH:/snap/bin:/usr/lib/google-cloud-sdk/bin"
  latest=$(gcloud storage ls "gs://$BUCKET/sotdam/db/sotdam-*.zip" | sort | tail -n 1)
  [ -n "$latest" ] || { echo "버킷에 백업이 없어요: gs://$BUCKET/sotdam/db/" >&2; exit 1; }
  gcloud storage cp --quiet "$latest" "$TMP/backup.zip"
  src=$latest; zipf="$TMP/backup.zip"
elif [ -n "$src" ]; then
  zipf=$src
else
  zipf=$(ls -1t "$DIR"/sotdam-*.zip 2>/dev/null | head -n 1 || true)
  [ -n "$zipf" ] || { echo "백업이 없어요: $DIR" >&2; exit 1; }
  src=$zipf
fi
echo "백업: $src ($(du -h "$zipf" | cut -f1))"
python3 -m zipfile -t "$zipf" >/dev/null
python3 -m zipfile -e "$zipf" "$TMP/db/"
[ -f "$TMP/db/sotdam.mv.db" ] || { echo "zip 안에 sotdam.mv.db 가 없어요" >&2; exit 1; }
echo "풀어 낸 DB: $(du -h "$TMP/db/sotdam.mv.db" | cut -f1)"

# jar(BOOT-INF/lib) 안의 H2 꺼내기
python3 - "$JAR" "$TMP" <<'PY'
import sys, zipfile, re
with zipfile.ZipFile(sys.argv[1]) as z:
    names = [n for n in z.namelist() if re.match(r"BOOT-INF/lib/h2-[0-9.]+\.jar$", n)]
    if not names: sys.exit("jar 안에 H2 가 없어요")
    open(sys.argv[2] + "/h2.jar", "wb").write(z.read(names[0]))
    print("H2:", names[0].split("/")[-1])
PY
URL="jdbc:h2:file:$TMP/db/sotdam;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,MONTH,DAY,YEAR,KEY;ACCESS_MODE_DATA=r"
SQL="SELECT 'users' AS t, COUNT(*) AS n FROM users UNION ALL SELECT 'recipes', COUNT(*) FROM recipes UNION ALL SELECT 'guides', COUNT(*) FROM guides
 UNION ALL SELECT 'ingredients', COUNT(*) FROM ingredients UNION ALL SELECT 'products', COUNT(*) FROM products UNION ALL SELECT 'subscriptions', COUNT(*) FROM subscriptions
 UNION ALL SELECT 'purchases', COUNT(*) FROM purchases UNION ALL SELECT 'payment_intents', COUNT(*) FROM payment_intents UNION ALL SELECT 'cook_logs', COUNT(*) FROM cook_logs
 UNION ALL SELECT 'stored_files', COUNT(*) FROM stored_files UNION ALL SELECT 'flyway(마이그레이션)', COUNT(*) FROM \"flyway_schema_history\""
"$JAVA" -Xmx128m -cp "$TMP/h2.jar" org.h2.tools.Shell -url "$URL" -user sa -password "" -sql "$SQL"
"$JAVA" -Xmx128m -cp "$TMP/h2.jar" org.h2.tools.Shell -url "$URL" -user sa -password "" -sql "SELECT MAX(\"version\") AS 마지막_마이그레이션 FROM \"flyway_schema_history\" WHERE \"success\""
echo "✅ 되살릴 수 있는 백업이에요 (임시 파일은 지웠어요)"
