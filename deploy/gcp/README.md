# SOTDAM 을 Frogs 서버(Google Cloud)에 같이 올리기

새 서버를 사지 않고, 이미 Frogs(heyfrogs.com)가 돌고 있는 가상서버 한 대에 SOTDAM 을 함께 올린다.
서버: Google Cloud Compute Engine e2-medium (2 vCPU · 메모리 4GB · 서울 · Ubuntu 24.04) · `frogs-admin@34.64.68.184` · 키 `~/.ssh/frogs_gcp`.

**가장 중요한 원칙: Frogs 를 건드리지 않는다.**
SOTDAM 은 이름이 모두 `sotdam` 으로 시작하는 파일 · 폴더 · 서비스만 만든다. Frogs 의 서비스(frogs-web · frogs-api) · nginx 설정 파일(`/etc/nginx/sites-available/frogs`) · node · 데이터(`/srv/frogs-*`)는 읽지도 고치지도 재시작하지도 않는다.
nginx 는 `nginx -t` 가 통과한 뒤 **reload 만** 한다 (reload 는 접속을 끊지 않는다). 통과하지 못하면 SOTDAM 파일을 바꾸기 전으로 되돌린다.

## 무엇이 어디서 도나

| 역할 | 서버 안 | 메모리 상한 |
|---|---|---|
| HTTPS · 정적 파일 | nginx (Frogs 와 같이 씀) + Let's Encrypt 인증서 `sotdam` (따로) | — |
| API `/api/v1` · `/partner/v1` · `/files` | `sotdam-api` (Spring Boot · Java 25 · 127.0.0.1:**4100**) | 1100MB |
| 화면 (apps/web) | `sotdam-web` (Next.js · 127.0.0.1:**4101**) | 450MB |
| 콘솔 (apps/console — 크리에이터 · 사업자 · 운영) | `sotdam-console` (Next.js · 127.0.0.1:**4102**) | 350MB |
| 시드 사진 `/seed/…` · 빌드 조각 `/_next/static/…` | nginx 가 릴리스 폴더에서 바로 (긴 캐시) | — |
| DB | 서버 안 **H2 파일** `/srv/sotdam-data/db/sotdam.mv.db` | — |
| 올린 파일 | `/srv/sotdam-data/uploads` | — |
| 백업 | 매일 **04:30 KST** `sotdam-backup.timer` (Frogs 04:00 과 겹치지 않게) → `/srv/sotdam-data/backups` (14일) → `BACKUP_GCS_BUCKET` 이 있으면 Cloud Storage 에도 · 배포할 때마다 `-predeploy` 백업 | — |

폴더: `/srv/sotdam` (지금 릴리스 링크) · `/srv/sotdam-releases/<커밋>-<시각>` (최근 3개) · `/srv/sotdam-shared/.env` (설정) · `/srv/sotdam-data` (DB · 파일 · 백업).
Java 는 `/opt/sotdam-jre` 하나만 쓴다 (서버의 기본 `java` 는 바꾸지 않는다). node 는 Frogs 가 쓰는 것을 그대로 쓴다 (올리지도 내리지도 않는다).

## 주소(도메인) — 이렇게 정했다

도메인은 아직 정하지 않았다. 아래 두 값만 정하면 된다 (모든 파일이 이 값을 받아 쓴다).

| 값 | 예 | 하는 일 |
|---|---|---|
| `SOTDAM_DOMAIN` | `sotdam.<도메인>` | 화면 + 같은 주소의 `/api/v1` · `/seed` · `/files` |
| `SOTDAM_CONSOLE_DOMAIN` | `console.sotdam.<도메인>` | 콘솔 + 같은 주소의 `/api/v1` |

**API 를 따로 `api.…` 주소로 두지 않고 각 주소의 `/api/v1` 로 둔다.** 이유:
- 화면 · 콘솔이 자기 주소의 API 를 불러 **CORS 가 필요 없다** (설정 실수로 막힐 일이 없다).
- DNS 레코드 2개 · 인증서 1장(이름 2개)으로 끝난다.
- 휴대폰 앱의 API 주소는 `https://<SOTDAM_DOMAIN>/api/v1`.

Frogs 와 같은 도메인(heyfrogs.com) 아래에 두어도 되고(`sotdam.heyfrogs.com`), 새 도메인을 사도 된다. 새 도메인이면 `sotdam.` 없이 `<새도메인>` · `console.<새도메인>` 으로 해도 된다.
⚠️ **`SOTDAM_FILES_URL`(= 화면 주소)은 첫 시작 때 사진 주소로 DB 에 저장된다** → 도메인을 정한 뒤 바꾸지 않는다.

## 메모리 나눠 쓰기

| | 상한 (systemd MemoryMax) | 보통 쓰는 양(예상) | 비고 |
|---|---|---|---|
| sotdam-api | 1100MB (자바 힙 450MB · 메타 192MB · 코드 캐시 64MB) | 500~800MB | SerialGC · C1 · Nice=5 |
| sotdam-web | 450MB (V8 힙 320MB) | 120~200MB | Nice=5 |
| sotdam-console | 350MB (V8 힙 220MB) | 80~150MB | Nice=5 |
| **SOTDAM 합계** | **최대 1900MB** | **약 0.8~1.1GB** | |
| Frogs (frogs-web · frogs-api 2 workers) · nginx · OS | 지금 값은 아래 '먼저 확인'에서 본다 | | |

상한을 넘으면 **그 SOTDAM 서비스만** 죽고 다시 뜬다 (Frogs 는 그대로). CPU 가 바쁠 때는 Nice=5 라 Frogs 가 먼저 돈다.
빌드(Maven · next build)는 **이 PC 에서** 하고 서버에는 결과만 올린다 — 서버의 메모리 · CPU 를 빌드에 쓰지 않는다.

## 서버에서 먼저 확인할 것 (읽기만 · 아무것도 바꾸지 않는다)

이 PC 에서 `ssh -i ~/.ssh/frogs_gcp frogs-admin@34.64.68.184` 로 들어가 하나씩:

| 명령 | 보는 것 | 진행해도 되는 결과 |
|---|---|---|
| `free -m` | `available` (Mem 줄 맨 끝) · Swap | **available 2200MB 이상** → 그대로 진행. 1600~2200 → `ADD_SWAP=2G` 를 붙여 setup (스왑 2GB) · 첫 배포 뒤 `SOTDAM_IMPORT_PUBLIC=false` 검토. **1600 미만 → 멈추고 상의** |
| `ps -eo pid,user,rss,comm --sort=-rss \| head -15` | 메모리를 많이 쓰는 프로그램 (rss 는 KB) | Frogs(node · uvicorn) 합계가 1.5GB 안쪽이면 넉넉 |
| `systemctl show -p MemoryCurrent frogs-web frogs-api` | Frogs 서비스가 지금 쓰는 메모리(바이트) | 위와 같은 기준 |
| `sudo nginx -T 2>/dev/null \| grep -E '^\s*server_name' \| sort -u` | 이미 쓰는 도메인 | 정한 SOTDAM 도메인이 **목록에 없어야** 한다 |
| `sudo nginx -t` | 지금 nginx 설정 | `syntax is ok` · `test is successful` |
| `sudo nginx -T 2>/dev/null \| grep -nE 'gzip on\|limit_req_status\|include /etc/nginx/(conf.d\|sites-enabled)'` | 전역 설정 | `gzip on` 이 이미 있고 conf.d · sites-enabled 를 include (Ubuntu 기본). SOTDAM 은 둘 다 다시 쓰지 않는다 |
| `java -version; ls /usr/lib/jvm 2>/dev/null` | 서버에 자바가 있는지 | 없어도 된다 (`command not found` 가 보통). 있으면 그대로 두고 SOTDAM 은 따로 쓴다 |
| `node -v; command -v node` | Frogs 의 node | **v20.9 이상** · `/usr/bin/node` (Frogs setup 은 Node 22). 20 미만이면 멈추고 상의 (Frogs 것을 바꾸지 않는다) |
| `sudo ss -ltnp \| grep -E ':(4100\|4101\|4102)\b' \|\| echo 비어 있음` | SOTDAM 이 쓸 포트 | **`비어 있음`** |
| `df -h /srv` | 디스크 여유 | **3GB 이상** (릴리스 3개 ≈ 0.8GB + 백업 14일) |
| `swapon --show` | 스왑 | 비어 있어도 된다 (위 free 기준) |
| `lsb_release -ds` | OS | Ubuntu 24.04 |

setup.sh 도 시작할 때 nginx -t · 포트 · 도메인 겹침 · 디스크를 다시 확인하고, 문제가 있으면 아무것도 바꾸지 않고 멈춘다.

## 처음 한 번 (순서대로)

1. **도메인 DNS** (도메인을 산 곳의 DNS 관리): `SOTDAM_DOMAIN` · `SOTDAM_CONSOLE_DOMAIN` 둘 다 **A 레코드 → `34.64.68.184`**. 몇 분~몇 시간 걸린다 (`nslookup sotdam.<도메인>` 으로 확인).
2. **이 PC 에서 도메인 값 적기**: `cp deploy/gcp/deploy.env.example deploy/gcp/deploy.env` 후 두 도메인을 고친다.
3. **서버 준비 (setup)** — 이 PC 에서:
   ```bash
   EMAIL=<인증서 알림 받을 메일> bash deploy/gcp/deploy.sh --setup
   # 메모리가 빠듯하면(위 표) ADD_SWAP=2G 도 붙인다
   ```
   `deploy/gcp` 를 서버 /tmp 에 올려 `setup.sh` 를 root 로 돌린다: 사용자 `sotdam` · 폴더 · Java 25 · systemd · nginx(sotdam 파일만) · 인증서.
   DNS 가 아직이면 인증서만 건너뛴다 → DNS 가 바뀐 뒤 같은 명령을 다시 (몇 번 돌려도 된다).
   인증서 명령 (setup 이 대신 한다 · 손으로 할 때):
   ```bash
   sudo certbot certonly --webroot -w /var/www/sotdam-acme --cert-name sotdam \
     -d sotdam.<도메인> -d console.sotdam.<도메인> -m <메일> --agree-tos -n --deploy-hook "systemctl reload nginx"
   sudo bash /srv/sotdam/deploy/gcp/nginx-apply.sh   # (첫 배포 전이면 setup 을 다시) → https 로 바뀐다
   ```
   `certbot --nginx` 를 쓰지 않는 이유: 그 방식은 nginx 설정 파일을 고친다. webroot 방식은 파일을 안 고치고, 갱신도 Frogs 인증서와 같은 certbot 타이머가 한다.
4. **설정 확인**: 서버에서 `sudo nano /srv/sotdam-shared/.env` — 비밀값 4개(무작위)와 주소 3개는 setup 이 채웠다. 결제(토스) · AI · 알림 키는 필요할 때 (`env.example` 설명).
   **이 파일 전체를 비밀번호 관리자에 따로 보관**한다.
5. **첫 배포** — 이 PC 에서 (커밋 · push 한 뒤):
   ```bash
   bash deploy/gcp/deploy.sh
   ```
   첫 시작은 DB 를 만들고 콘텐츠(레시피 · 가이드 · 재료 사전 · 공개 레시피 1,581개 · 사진)를 넣느라 1~3분 걸린다.
6. **첫 마스터 계정** — 운영에는 알려진 비밀번호의 시연 계정(master@sotdam.dev 등)이 **없다**:
   ```bash
   bash deploy/gcp/deploy.sh --create-master
   ```
   서버 터미널에서 이메일 · 비밀번호(12~64자, 두 번 · 화면에 안 보임)를 묻고, API 를 재시작하며 계정을 만든다. 비밀번호를 잊으면 같은 이메일로 다시 돌리면 바뀐다.
7. **확인**: `https://<SOTDAM_DOMAIN>` (화면) · `https://<SOTDAM_DOMAIN>/api/v1/health` (`{"ok":true}`) · `https://<SOTDAM_CONSOLE_DOMAIN>/login` (마스터로 로그인) · **heyfrogs.com 도 그대로 열리는지**.
8. (권장) **서버 밖 백업 · 알림**: 아래 '백업'.

## 평소 배포

```bash
# 커밋 · push 한 뒤 (커밋 안 한 변경 · git 에 없는 파일 · push 안 한 커밋이 있으면 멈춘다 — 그래도 하려면 FORCE=1)
bash deploy/gcp/deploy.sh
```
이 PC 에서 차례로 빌드 (API → 화면 → 콘솔 · 한 번에 하나) → tar.gz 하나로 묶기 → 서버 /tmp 에 올리기 → 서버에서 `release.sh`:
새 릴리스 폴더에 풀기 → systemd · nginx 파일이 바뀌었으면 갱신 → **배포 전 DB 백업**(실패하면 멈춤 · 지금 서비스 그대로) → `/srv/sotdam` 링크를 한 번에 바꾸기 → `sotdam-*` 만 재시작 → 상태 확인.
상태 확인이 실패하면 **이전 릴리스로 저절로 되돌린다**. 최근 3개만 남긴다.

- 미리 보기(빌드 · 접속 없음): `DRY_RUN=1 bash deploy/gcp/deploy.sh`
- 빌드 · 묶기만(접속 없음): `bash deploy/gcp/deploy.sh --package-only`
- 상태 · 목록 · 메모리: `bash deploy/gcp/deploy.sh --status`
- 재시작하는 동안(30초~1분) SOTDAM 만 잠깐 멈춘다. Frogs 는 영향 없음.
- 이 PC 도 메모리가 빠듯해 빌드를 하나씩 한다. 개발 서버(.next · target-lead)와 겹치지 않게 `.next-deploy` · `target-deploy` 폴더에 빌드한다.

## 되돌리기

```bash
bash deploy/gcp/deploy.sh --rollback     # 바로 이전 릴리스로 링크 → 재시작
```
**DB 는 되돌리지 않는다.** DB 구조 변경(Flyway `V*.sql`)은 칸 · 표를 더하기만 하므로 예전 jar 도 돈다 (Flyway 는 모르는 새 버전을 무시한다).
마이그레이션에서 칸을 지우거나 이름을 바꾸는 변경을 넣을 때는 되돌리기가 안 될 수 있다 — 그럴 땐 아래처럼 `*-predeploy.zip` 으로 DB 도 되돌린다.

## 백업 · 되살리기 확인

- 매일 04:30 · 배포 직전: `/srv/sotdam-data/backups/sotdam-<날짜-시각>-<daily|predeploy>.zip` (14일 보관).
  H2 파일 DB 는 API 가 잠그고 쓰므로, API 안에서 H2 온라인 백업(`BACKUP TO`)을 돌린다 — 서버 안에서만 열리는 `POST 127.0.0.1:4100/internal/backup` (토큰 · nginx 는 안 넘김). API 가 멈춰 있으면 파일을 그대로 묶는다.
- 지금 한 번: `sudo systemctl start sotdam-backup && journalctl -u sotdam-backup -n 20`
- **되살릴 수 있는지 확인 (한 달에 한 번)**: `sudo bash /srv/sotdam/deploy/gcp/restore-check.sh` → 임시 폴더에 풀어 H2 로 열고 표별 행 수(회원 · 레시피 …)와 마지막 마이그레이션 번호. 서버 밖 백업은 `… restore-check.sh gcs`.
- 되돌리기(손으로): `backup.sh` 머리말 (API 멈춤 → 지금 DB 한 부 복사 → zip 풀어 덮기 → 권한 → 시작).
- **서버 밖 보관 (권장)**: Frogs 와 같은 버킷을 써도 된다 (`sotdam/db/` 아래에 올린다). `/srv/sotdam-shared/.env` 에 `BACKUP_GCS_BUCKET=<버킷>` → `sudo systemctl start sotdam-backup` 으로 `uploaded: gs://…` 확인. 버킷 만들기 · 권한은 Frogs README 의 '서버 밖 백업' 과 같다.
- **알림**: `.env` 의 `SOTDAM_ALERT_WEBHOOK_URL` 또는 `SOTDAM_ALERT_TELEGRAM_*` (Frogs 와 같은 값을 써도 된다 — 글 앞에 SOTDAM). 서비스가 죽거나 백업이 실패하면 온다. 시험: `sudo bash /srv/sotdam/deploy/gcp/notify.sh 시험`.

## 메모리 · 로그 보기

```bash
free -m                                                   # 서버 전체 (available 이 500MB 아래로 자주 내려가면 상한을 줄이거나 스왑)
systemctl status sotdam-api sotdam-web sotdam-console     # 각 서비스의 Memory: 줄 (지금 · 상한)
systemd-cgtop -m -n 1 | head -20                          # 서비스별 메모리 (Frogs 와 같이)
bash deploy/gcp/deploy.sh --status                        # (이 PC 에서) 릴리스 · 서비스 메모리 · free · 최근 백업
journalctl -u sotdam-api -f                               # API 로그 (화면은 -u sotdam-web · 콘솔은 -u sotdam-console)
journalctl -u sotdam-api | grep -i 'OutOfMemory\|oom'     # 상한에 걸렸는지
```
상한을 바꾸려면 `deploy/gcp/sotdam-*.service` 를 고쳐 커밋 → 배포 (release.sh 가 바뀐 유닛만 넣는다).

## SOTDAM 을 통째로 지우기 (Frogs 는 그대로)

Frogs 파일은 하나도 건드리지 않는다. 데이터를 남기려면 먼저 `/srv/sotdam-data/backups` 와 `/srv/sotdam-shared/.env` 를 이 PC 로 내려받는다.
```bash
# 1) nginx 에서 SOTDAM 빼기 (먼저 — 도메인이 더 이상 열리지 않게)
sudo rm -f /etc/nginx/sites-enabled/sotdam /etc/nginx/sites-available/sotdam /etc/nginx/snippets/sotdam-*.conf /etc/nginx/conf.d/sotdam-ratelimit.conf
sudo nginx -t && sudo systemctl reload nginx            # heyfrogs.com 이 그대로인지 확인
# 2) 서비스 · 타이머 멈추고 지우기
sudo systemctl disable --now sotdam-api sotdam-web sotdam-console sotdam-backup.timer
sudo rm -f /etc/systemd/system/sotdam-api.service /etc/systemd/system/sotdam-web.service /etc/systemd/system/sotdam-console.service \
           /etc/systemd/system/sotdam-backup.service /etc/systemd/system/sotdam-backup.timer /etc/systemd/system/sotdam-alert@.service
sudo systemctl daemon-reload
# 3) 인증서
sudo certbot delete --cert-name sotdam
# 4) 코드 · 설정 · 데이터 (되돌릴 수 없다 — 백업을 받았는지 다시 확인)
sudo rm -rf /srv/sotdam /srv/sotdam-releases /srv/sotdam-shared /srv/sotdam-data /var/www/sotdam-acme
sudo userdel sotdam
# 5) Java (SOTDAM 만 썼다면)
sudo apt-get remove -y temurin-25-jre; sudo rm -f /opt/sotdam-jre /etc/apt/sources.list.d/adoptium.list /etc/apt/keyrings/adoptium.asc
sudo rm -rf /opt/sotdam-jre-25                           # (apt 대신 tar.gz 로 설치됐을 때만 있다)
# 6) (setup 때 ADD_SWAP 을 썼다면) sudo swapoff /swapfile-sotdam && sudo sed -i '\|^/swapfile-sotdam |d' /etc/fstab && sudo rm -f /swapfile-sotdam
```
node 는 Frogs 것이라 지우지 않는다.

## 운영 설정 · 안전장치 (apps 쪽)

- `apps/api/src/main/resources/application-prod.yml` (systemd 가 `SPRING_PROFILES_ACTIVE=prod`): H2 파일 DB · 127.0.0.1:4100 · nginx 헤더 믿기(`forward-headers-strategy: native`) · 비밀값은 `.env` 에서만 (없으면 뜨지 않음) · journald 용 로그.
- `ProdGuard`: 개발용 기본값 · 32자 미만 비밀값 · http 주소 · 시연 계정이 켜져 있으면 API 가 뜨지 않는다.
- **시드**: 운영은 콘텐츠만 넣는다. 시연 회원 · 마스터(sotdam1234!) · 가짜 결제 · 광고 · 커뮤니티 예시는 넣지 않는다. 레시피 · 상품의 주인인 작성자 계정(creator@ · baker@ · business@ · nuruk@sotdam.dev)은 **아무도 모르는 무작위 비밀번호**로 잠겨 있다.
- **결제**: 토스 키가 없으면 운영에서는 결제를 막는다 (개발의 '테스트 결제' 버튼이 운영에서 유료 기능을 공짜로 열지 못하게). 앱 스토어 결제도 확인 없이 승인하지 않는다.
- 첫 마스터: `security/MasterBootstrap` (create-master.sh 가 쓴 파일을 한 번 읽고 지운다).
- 화면 · 콘솔: `next.config.ts` 의 `output: "standalone"` (개발 서버에는 영향 없음). 공개 주소 `NEXT_PUBLIC_*` 는 deploy.sh 가 빌드할 때 넣는다. 화면의 서버 렌더링은 `SOTDAM_INTERNAL_API_URL`(127.0.0.1:4100)로 바로 부른다.

## 사진 · 영상으로 레시피 가져오기 (apps/api `extract/`)

- 화면: `/me/recipes/new` 의 **사진·촬영 · 영상 · 링크** 탭. 일은 모두 이 서버의 API 가 한다(화면은 Vercel 이어도 브라우저가 API 로 바로 올린다).
- 필요한 것: `ANTHROPIC_API_KEY`(없으면 꺼짐) · **ffmpeg**(setup.sh 가 설치 — 영상 장면 · 소리 뽑기, 없으면 영상만 꺼짐).
  선택: `OPENAI_API_KEY`(영상 속 말 받아 적기 — 없으면 분량 정확도가 떨어짐) · `YOUTUBE_API_KEY`(유튜브 설명란) · `META_OEMBED_TOKEN`(릴스 캡션). 설명은 env.example.
- nginx: `/api/v1/me/recipes/extract/video` 만 310MB · 300초까지 받는다(nginx-sotdam-api.conf — 바꾼 뒤 `nginx-apply.sh` 다시).
- 영상은 `/srv/sotdam-data/tmp/sotdam-extract/` 에 잠깐 두고 장면 · 소리를 뽑자마자 지운다. 한 번에 하나씩만 읽는다(기다리는 것 3개까지) — 디스크에 300MB 여유가 있어야 한다.
- 작업 상태는 API 메모리에만 있다: 배포 · 재시작하면 읽던 작업은 사라진다(횟수는 성공해야 세므로 손해 없음).
- 횟수(월): 사진 · 링크 3 · 30 · 100회 / 영상 2 · 20 · 60회(무료 · 구독 · 마스터).

## 알아 둘 것

- 서버 한 대에 둘이 같이 돈다: 서버가 멈추면 둘 다 멈춘다. Google Cloud 디스크 스냅샷(Frogs 의 `frogs-daily`)은 같은 디스크라 SOTDAM 데이터도 함께 찍힌다.
- Frogs 의 `conf.d/frogs-ratelimit.conf` 에 있는 사이트 전체 제한(IP 당 초당 100번)이 SOTDAM 주소에도 적용된다 — 넉넉해서 문제없다. SOTDAM 로그인 제한은 `sotdam_auth` (IP 당 1분 30번).
- 올리기 크기는 nginx 에서 100MB (`SOTDAM_MAX_UPLOAD` · setup 다시). 클래스 영상처럼 큰 파일은 디스크를 빨리 채운다.
- 시드에 있는 작성자 · 판매자(예: 솔뫼 양조장)와 상품 · 체험 · 클래스는 예시 콘텐츠다. 실제 판매 전에는 콘솔에서 숨기거나 바꾼다.
- H2 는 한 프로세스만 연다: DB 를 직접 보려면 API 를 멈추거나 백업 zip 을 restore-check.sh 처럼 따로 연다.
