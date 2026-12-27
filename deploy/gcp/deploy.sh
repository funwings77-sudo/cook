#!/usr/bin/env bash
# 이 PC(Windows · Git Bash) → Google Cloud 가상서버(Frogs 와 같은 서버): SOTDAM 을 이 PC 에서 빌드해 새 릴리스로 올리고 바꾸기 · 재시작
#  빌드는 여기서 한다 — 서버(메모리 4GB)는 Frogs 와 나눠 쓰고 있어 서버에서 Maven · next build 를 돌리면 Frogs 가 느려진다
#  사용: SOTDAM_DOMAIN=sotdam.example.com SOTDAM_CONSOLE_DOMAIN=console.sotdam.example.com bash deploy/gcp/deploy.sh
#        bash deploy/gcp/deploy.sh --rollback        바로 이전 릴리스로 되돌리고 재시작 (DB 는 되돌리지 않는다)
#        bash deploy/gcp/deploy.sh --status          서버의 릴리스 목록 · 서비스 상태 · 메모리
#        bash deploy/gcp/deploy.sh --setup           deploy/gcp 를 올려 서버에서 setup.sh 실행 (처음 한 번 · EMAIL=… 이 있으면 인증서까지)
#        bash deploy/gcp/deploy.sh --create-master   서버에서 첫 마스터 계정 만들기 (비밀번호는 서버 터미널에서 직접 입력)
#        bash deploy/gcp/deploy.sh --package-only    빌드 · 묶기만 하고 서버에는 접속하지 않는다 (묶음 파일 경로를 알려 준다)
#        DRY_RUN=1 bash deploy/gcp/deploy.sh         빌드 · 접속 없이 할 일 · 넣을 값 · 서버 명령만 보여 준다
#        FORCE=1 …                                   커밋하지 않은 변경 · push 하지 않은 커밋이 있어도 배포 (빌드는 지금 작업 폴더로 한다)
#  값: SOTDAM_DOMAIN · SOTDAM_CONSOLE_DOMAIN 은 환경 변수 또는 deploy/gcp/deploy.env (deploy.env.example 을 복사 — git 에 올리지 않는다 · .gitignore)
#      VPS (기본 frogs-admin@34.64.68.184) · SSH_KEY (기본 ~/.ssh/frogs_gcp — Frogs 와 같은 키) · SOTDAM_JDK (JDK 25 경로)
#  보내는 것 (tar.gz 하나): api/sotdam-api.jar · api/static/seed · web/ · console/ (Next standalone) · deploy/gcp/
#  서버에서 하는 일은 deploy/gcp/release.sh (README). 처음 한 번은 --setup 을 먼저
set -euo pipefail
cd "$(dirname "$0")/../.."
ROOT=$(pwd)
# shellcheck disable=SC1091
[ -f deploy/gcp/deploy.env ] && . deploy/gcp/deploy.env
VPS=${VPS:-frogs-admin@34.64.68.184}
KEY=${SSH_KEY:-$HOME/.ssh/frogs_gcp}
SSH=(ssh -i "$KEY" -o StrictHostKeyChecking=accept-new "$VPS")
DRY=${DRY_RUN:-}
JDK=${SOTDAM_JDK:-C:/Users/USER/.jdks/jdk-25.0.5.1+2}
NEXT_DIST=.next-deploy
SCRIPTS=(release.sh setup.sh backup.sh restore-check.sh notify.sh create-master.sh nginx-apply.sh)
MODE=deploy
case "${1:-}" in
  '') ;;
  --rollback) MODE=rollback ;;
  --status) MODE=status ;;
  --setup) MODE=setup ;;
  --create-master) MODE=create-master ;;
  --package-only) MODE=package ;;
  *) echo "사용: deploy.sh [--rollback | --status | --setup | --create-master | --package-only]" >&2; exit 2 ;;
esac

log() { echo "[$(date '+%H:%M:%S')] $*"; }
die() { echo "❌ $*" >&2; exit 1; }
for s in "${SCRIPTS[@]}"; do bash -n "deploy/gcp/$s" || die "deploy/gcp/$s 문법 오류"; done # 서버에 보내기 전에 문법 확인

# 서버에서 스크립트 하나를 sudo 로 실행: /tmp 에 올리고(줄 끝 CR 은 지워서) 돌린 뒤 지운다
run_remote() {
  local script=$1; shift
  local args="" a
  for a in "$@"; do args+=" $(printf '%q' "$a")"; done
  if [ -n "$DRY" ]; then
    echo "── (DRY_RUN) 서버에서 실행할 명령 ─────────────────────────"
    echo "  ${SSH[*]} 'f=\$(mktemp /tmp/sotdam-XXXXXX.sh) && cat > \"\$f\" && echo \"\$f\"' < $script (CR 지움)"
    echo "  ${SSH[*]} \"sudo bash <그 파일>$args; rm -f <그 파일>\""
    echo "  (스크립트: $script · $(wc -l < "$script") 줄 · bash -n 통과${DRY_RUN_VERBOSE:+ · 아래 전체})"
    [ -z "${DRY_RUN_VERBOSE:-}" ] || cat "$script"
    return 0
  fi
  local f rc=0
  f=$(tr -d '\r' < "$script" | "${SSH[@]}" 'f=$(mktemp /tmp/sotdam-XXXXXX.sh) && cat > "$f" && echo "$f"')
  "${SSH[@]}" "sudo bash '$f'$args; rc=\$?; rm -f '$f'; exit \$rc" || rc=$?
  return $rc
}

case "$MODE" in
  status|rollback)
    run_remote deploy/gcp/release.sh "$MODE"; exit 0 ;;
  create-master)
    if [ -n "$DRY" ]; then echo "(DRY_RUN) ssh -t -i $KEY $VPS sudo bash /srv/sotdam/deploy/gcp/create-master.sh"; exit 0; fi
    exec ssh -t -i "$KEY" -o StrictHostKeyChecking=accept-new "$VPS" "sudo bash /srv/sotdam/deploy/gcp/create-master.sh" ;;
esac

if [ -n "$DRY" ]; then
  SOTDAM_DOMAIN=${SOTDAM_DOMAIN:-sotdam.example.com}
  SOTDAM_CONSOLE_DOMAIN=${SOTDAM_CONSOLE_DOMAIN:-console.$SOTDAM_DOMAIN}
fi
SOTDAM_DOMAIN=${SOTDAM_DOMAIN:?SOTDAM_DOMAIN 을 넣어 주세요 (환경 변수 또는 deploy/gcp/deploy.env)}
SOTDAM_CONSOLE_DOMAIN=${SOTDAM_CONSOLE_DOMAIN:-console.$SOTDAM_DOMAIN}

# ---- 처음 한 번: deploy/gcp 를 올려 setup.sh ----
if [ "$MODE" = setup ]; then
  envs=(SOTDAM_DOMAIN="$SOTDAM_DOMAIN" SOTDAM_CONSOLE_DOMAIN="$SOTDAM_CONSOLE_DOMAIN")
  [ -z "${EMAIL:-}" ] || envs+=(EMAIL="$EMAIL")
  [ -z "${SOTDAM_MAX_UPLOAD:-}" ] || envs+=(SOTDAM_MAX_UPLOAD="$SOTDAM_MAX_UPLOAD")
  [ -z "${ADD_SWAP:-}" ] || envs+=(ADD_SWAP="$ADD_SWAP")
  qenv=""; for e in "${envs[@]}"; do qenv+=" $(printf '%q' "$e")"; done
  if [ -n "$DRY" ]; then
    echo "(DRY_RUN) deploy/gcp 를 /tmp/sotdam-setup.XXXX 에 올리고: sudo env$qenv bash <그 폴더>/setup.sh"; exit 0
  fi
  TMP=$(mktemp -d); trap 'rm -rf -- "${TMP:?}"' EXIT
  mkdir -p "$TMP/gcp"
  for f in deploy/gcp/*; do [ -f "$f" ] && tr -d '\r' < "$f" > "$TMP/gcp/$(basename "$f")"; done
  tar -C "$TMP" -czf "$TMP/gcp.tgz" gcp
  d=$("${SSH[@]}" 'd=$(mktemp -d /tmp/sotdam-setup.XXXXXX) && tar -xzf - -C "$d" && echo "$d"' < "$TMP/gcp.tgz")
  rc=0
  "${SSH[@]}" "sudo env$qenv bash '$d/gcp/setup.sh'; rc=\$?; rm -rf -- '$d'; exit \$rc" || rc=$?
  exit $rc
fi

# ---- 1. 보내도 되는 상태인지 (FORCE=1 이면 경고만) ----
problem() {
  if [ -n "${FORCE:-}" ] || [ -n "$DRY" ] || [ "$MODE" = package ]; then echo "⚠️ $1${DRY:+ (DRY_RUN — 실제 배포라면 멈춤, FORCE=1 로 무시)}"; else echo "❌ $1 (그래도 하려면 FORCE=1)" >&2; exit 1; fi
}
dirty=$(git status --porcelain --untracked-files=no || true)
[ -z "$dirty" ] || problem "커밋하지 않은 변경이 있어요 — 빌드는 작업 폴더 그대로 해요:
$dirty"
untracked=$(git status --porcelain -- apps packages deploy | grep '^??' || true)
[ -z "$untracked" ] || problem "git 에 없는 새 파일이 있어요 (빌드에 들어갈 수 있어요):
$untracked"
if [ -z "$DRY" ] && [ "$MODE" = deploy ]; then git fetch -q origin 2>/dev/null || echo "⚠️ git fetch 실패 — 마지막으로 받아 둔 origin 기준으로 확인해요"; fi
git branch -r --contains HEAD 2>/dev/null | grep -q 'origin/' || problem "HEAD($(git rev-parse --short HEAD))가 아직 origin 에 push 되지 않았어요"

SHA=$(git rev-parse --short=10 HEAD)
ID="$SHA-$(date -u +%Y%m%d%H%M%S)"
WEB_ENV=(NEXT_DIST_DIR="$NEXT_DIST" NEXT_TELEMETRY_DISABLED=1
  NEXT_PUBLIC_API_URL="https://$SOTDAM_DOMAIN/api/v1" NEXT_PUBLIC_SITE_URL="https://$SOTDAM_DOMAIN" NEXT_PUBLIC_CONSOLE_URL="https://$SOTDAM_CONSOLE_DOMAIN"
  NEXT_PUBLIC_KAKAO_JS_KEY="${KAKAO_JS_KEY:-}")
CONSOLE_ENV=(NEXT_DIST_DIR="$NEXT_DIST" NEXT_TELEMETRY_DISABLED=1
  NEXT_PUBLIC_API_URL="https://$SOTDAM_CONSOLE_DOMAIN/api/v1" NEXT_PUBLIC_WEB_URL="https://$SOTDAM_DOMAIN")

if [ -n "$DRY" ]; then
  echo "── (DRY_RUN) 릴리스 $ID ─────────────────────────────────"
  echo "  서버: $VPS (키 $KEY)"
  echo "  화면: https://$SOTDAM_DOMAIN  (API https://$SOTDAM_DOMAIN/api/v1)"
  echo "  콘솔: https://$SOTDAM_CONSOLE_DOMAIN  (API https://$SOTDAM_CONSOLE_DOMAIN/api/v1)"
  echo "── (DRY_RUN) 이 PC 에서 차례로 빌드 (한 번에 하나 — 메모리 아끼기) ──"
  echo "  1) apps/api:     JAVA_HOME=$JDK ./mvnw -q -DskipTests -Dbuild.dir=target-deploy clean package"
  echo "  2) apps/web:     ${WEB_ENV[*]} npx --no-install next build"
  echo "  3) apps/console: ${CONSOLE_ENV[*]} npx --no-install next build"
  [ -x "$JDK/bin/java" ] || [ -x "$JDK/bin/java.exe" ] || echo "  ⚠️ JDK 가 없어요: $JDK (SOTDAM_JDK 로 바꾸기)"
  echo "── (DRY_RUN) 묶음 (tar.gz) ──"
  echo "  api/sotdam-api.jar"
  echo "  api/static/seed/  ($(find apps/api/src/main/resources/static/seed -type f | wc -l) 파일 · $(du -sh apps/api/src/main/resources/static/seed | cut -f1))"
  echo "  web/      ← apps/web/$NEXT_DIST/standalone + static + public"
  echo "  console/  ← apps/console/$NEXT_DIST/standalone + static"
  echo "  deploy/gcp/  ($(ls deploy/gcp | wc -l) 파일: $(ls deploy/gcp | tr '\n' ' '))"
  echo "── (DRY_RUN) 올리기: ${SSH[*]} 'f=\$(mktemp /tmp/sotdam-release.XXXXXX.tgz) && cat > \"\$f\" && echo \"\$f\"' < <릴리스.tar.gz>"
  run_remote deploy/gcp/release.sh deploy "$ID" "<올린 tar.gz>"
  echo "(DRY_RUN) 빌드하지 않았고 서버에는 접속하지 않았어요"
  exit 0
fi

# ---- 2. 이 PC 에서 빌드 (차례로) ----
command -v npx >/dev/null || die "npx(Node)가 없어요"
[ -x "$JDK/bin/java" ] || [ -x "$JDK/bin/java.exe" ] || die "JDK 25 가 없어요: $JDK (SOTDAM_JDK 로 경로를 알려 주세요)"
# clean: 지난 빌드 폴더에 남은 파일(지운 사진 등)이 jar 에 들어가지 않게
log "① API 빌드 (Maven · 테스트 건너뜀 — 테스트는 따로: cd apps/api && ./mvnw test)"
(cd apps/api && JAVA_HOME="$JDK" PATH="$JDK/bin:$PATH" ./mvnw -q -DskipTests -Dbuild.dir=target-deploy clean package)
JAR=$(ls -1 apps/api/target-deploy/*.jar 2>/dev/null | grep -v '\.original$' | head -n 1 || true)
[ -n "$JAR" ] && [ -f "$JAR" ] || die "API jar 를 못 찾았어요 (apps/api/target-deploy/*.jar)"

build_next() {
  local app=$1; shift
  log "② $app 빌드 (next build · $NEXT_DIST)"
  [ -d "apps/$app/node_modules" ] || die "apps/$app/node_modules 가 없어요 (cd apps/$app && npm ci)"
  if [ -d "apps/$app/$NEXT_DIST" ]; then rm -rf -- "apps/${app:?}/${NEXT_DIST:?}"; fi
  # next build 는 next-env.d.ts 를 빌드 폴더(.next-deploy) 쪽으로 고쳐 쓴다 → 끝나면 원래대로 (개발 서버 · git 상태 그대로)
  local envdts="apps/$app/next-env.d.ts" saved=""
  if [ -f "$envdts" ]; then saved=$(mktemp); cp "$envdts" "$saved"; fi
  local rc=0
  (cd "apps/$app" && env "$@" npx --no-install next build) || rc=$?
  if [ -n "$saved" ]; then cp "$saved" "$envdts"; rm -f -- "$saved"; fi
  [ "$rc" = 0 ] || die "$app 빌드 실패"
  [ -f "apps/$app/$NEXT_DIST/standalone/apps/$app/server.js" ] || die "apps/$app/$NEXT_DIST/standalone/apps/$app/server.js 가 없어요 (next.config 의 output: \"standalone\" 확인)"
}
build_next web "${WEB_ENV[@]}"
build_next console "${CONSOLE_ENV[@]}"

# ---- 3. 묶기 ----
TMP=$(mktemp -d)
[ "$MODE" = package ] || trap 'rm -rf -- "${TMP:?}"' EXIT
STAGE="$TMP/rel"
mkdir -p "$STAGE/api/static" "$STAGE/deploy/gcp"
cp "$JAR" "$STAGE/api/sotdam-api.jar"
cp -r apps/api/src/main/resources/static/seed "$STAGE/api/static/seed"
for app in web console; do
  SA="apps/$app/$NEXT_DIST/standalone"
  mkdir -p "$STAGE/$app"
  cp -a "$SA/." "$STAGE/$app/"
  if [ -d "$STAGE/$app/apps/$app/$NEXT_DIST/cache" ]; then rm -rf -- "${STAGE:?}/${app:?}/apps/${app:?}/${NEXT_DIST:?}/cache"; fi
  cp -a "apps/$app/$NEXT_DIST/static" "$STAGE/$app/apps/$app/$NEXT_DIST/static"
  if [ -d "apps/$app/public" ] && [ -n "$(ls -A "apps/$app/public" 2>/dev/null)" ]; then cp -a "apps/$app/public" "$STAGE/$app/apps/$app/public"; fi
  # 이 PC 의 .env 파일은 서버에 보내지 않는다 (공개 주소는 빌드에 이미 들어 있다)
  find "$STAGE/$app" -maxdepth 4 -name '.env*' -type f -delete
  # Windows 전용 바이너리(이미지 최적화 sharp · swc)는 리눅스에서 쓰지 않는다 — 빼서 크기를 줄인다
  #  (node_modules 는 apps/<앱>/node_modules 에 있다 · sharp-wasm32 는 어느 OS 에서나 도는 예비라 남긴다 — 이 앱은 next/image 를 쓰지 않는다)
  while IFS= read -r d; do rm -rf -- "${d:?}"; done < <(find "$STAGE/$app" -type d -path '*/node_modules/@*/*' \( -name 'sharp-win32*' -o -name 'swc-win32*' -o -name 'sharp-libvips-win32*' \) -prune 2>/dev/null)
  native=$(find "$STAGE/$app" -name '*.node' -type f 2>/dev/null | head -n 5 || true)
  [ -z "$native" ] || echo "⚠️ $app 에 네이티브 모듈이 있어요 (Windows 에서 빌드한 것은 리눅스에서 안 돌 수 있음):
$native"
done
for f in deploy/gcp/*; do [ -f "$f" ] && tr -d '\r' < "$f" > "$STAGE/deploy/gcp/$(basename "$f")"; done
echo "$ID" > "$STAGE/REVISION"
log "③ 묶기"
tar -C "$STAGE" -czf "$TMP/release.tar.gz" .
log "릴리스 $ID · $(du -h "$TMP/release.tar.gz" | cut -f1) (api $(du -sh "$STAGE/api" | cut -f1) · web $(du -sh "$STAGE/web" | cut -f1) · console $(du -sh "$STAGE/console" | cut -f1))"

if [ "$MODE" = package ]; then
  echo "✅ 묶음만 만들었어요 (서버 접속 없음): $TMP/release.tar.gz"
  echo "   펼쳐 본 폴더: $STAGE  (다 보면 지워 주세요)"
  exit 0
fi

# ---- 4. 올리기 → 서버에서 release.sh deploy ----
log "④ 올리기 ($VPS)"
REMOTE_TGZ=$("${SSH[@]}" 'f=$(mktemp /tmp/sotdam-release.XXXXXX.tgz) && cat > "$f" && echo "$f"' < "$TMP/release.tar.gz")
run_remote deploy/gcp/release.sh deploy "$ID" "$REMOTE_TGZ"
echo "✅ 배포 완료 ($ID) · https://$SOTDAM_DOMAIN · 되돌리기: bash deploy/gcp/deploy.sh --rollback"
