#!/usr/bin/env bash
# 첫 슈퍼 마스터 계정 만들기 · 비밀번호 다시 정하기 (서버에서 root · 화면에 비밀번호가 보이지 않게 묻는다)
#  운영에는 알려진 비밀번호의 시드 계정(master@sotdam.dev 등)이 없다 → 첫 배포 뒤 한 번 이것으로 만든다
#  사용: sudo bash /srv/sotdam/deploy/gcp/create-master.sh          (이 PC 에서는: bash deploy/gcp/deploy.sh --create-master)
#  하는 일: 이메일 · 비밀번호(12~64자, 두 번)를 받아 /srv/sotdam-data/bootstrap-master (sotdam 만 읽는 600) 에 두 줄로 쓰고
#          sotdam-api 를 재시작 → API 가 시작하면서 계정을 만들거나(있으면 비밀번호를 바꾸고 마스터 역할을 더함) 파일을 바로 지운다
#          (apps/api … security/MasterBootstrap.java). 재시작하는 동안(30초~1분) SOTDAM 화면이 잠깐 멈춘다 — Frogs 는 그대로
#  비밀번호는 로그 · 명령 기록에 남지 않는다. 잊으면 같은 이메일로 다시 돌리면 된다
set -Eeuo pipefail
F=${SOTDAM_MASTER_FILE:-/srv/sotdam-data/bootstrap-master}
[ "$(id -u)" = 0 ] || { echo "root 로 실행해 주세요 (sudo bash create-master.sh)" >&2; exit 1; }
[ -t 0 ] || { echo "터미널에서 실행해 주세요 (ssh -t …)" >&2; exit 1; }
systemctl cat sotdam-api >/dev/null 2>&1 || { echo "sotdam-api 서비스가 없어요 (setup.sh · 첫 배포 먼저)" >&2; exit 1; }
trap 'rm -f "$F"' EXIT

read -r -p "마스터 이메일: " email
[[ "$email" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || { echo "이메일 형식이 아니에요" >&2; exit 1; }
read -r -s -p "비밀번호 (12~64자): " pw1; echo
read -r -s -p "비밀번호 한 번 더: " pw2; echo
[ "$pw1" = "$pw2" ] || { echo "두 비밀번호가 달라요" >&2; exit 1; }
[ "${#pw1}" -ge 12 ] && [ "${#pw1}" -le 64 ] || { echo "비밀번호는 12~64자예요" >&2; exit 1; }
case "$pw1" in *$'\n'*|*$'\r'*) echo "비밀번호에 줄바꿈은 쓸 수 없어요" >&2; exit 1 ;; esac

install -m 600 -o sotdam -g sotdam /dev/null "$F"
printf '%s\n%s\n' "$email" "$pw1" > "$F"
unset pw1 pw2
since=$(date '+%Y-%m-%d %H:%M:%S')
echo "sotdam-api 재시작 …"
systemctl restart sotdam-api
for _ in $(seq 1 120); do
  curl -fsS http://127.0.0.1:4100/actuator/health/readiness 2>/dev/null | grep -q '"UP"' && break
  sleep 2
done
curl -fsS http://127.0.0.1:4100/actuator/health/readiness 2>/dev/null | grep -q '"UP"' || { echo "❌ API 가 다시 뜨지 않았어요: journalctl -u sotdam-api -n 80" >&2; exit 1; }
if [ -f "$F" ]; then echo "❌ API 가 파일을 읽지 않았어요 (지웠어요) — journalctl -u sotdam-api -n 80" >&2; exit 1; fi
if journalctl -u sotdam-api --since "$since" --no-pager | grep -q "마스터 계정 \(만듦\|비밀번호 바꿈\): $email"; then
  echo "✅ 마스터 계정 준비: $email — 콘솔에서 로그인해 보세요"
else
  echo "⚠️ 계정 결과를 로그에서 못 찾았어요 — journalctl -u sotdam-api --since '$since' | grep -i 마스터" >&2
  exit 1
fi
