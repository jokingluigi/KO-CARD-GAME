# 공통 개발 환경 구성·검증 (2026-12-19)

운영 배포·운영 DB 변경·Render 설정 변경은 하지 않았다. 운영 기준은 `1e8fd2ea206c1a7a48d0999da418cb3bdfc285a0`이며 기존 Codex 미배포 변경 7개 커밋을 보존했다. 기존 Claude 패치의 콘텐츠 사본 구조를 유지하며 보완했다.

## 원인과 수정

| 파일 | 확인한 문제와 변경 |
| --- | --- |
| `lib/db/preview-mirror.ts` | 표를 하나씩 삭제·삽입해 뒤쪽 표가 실패하면 앞쪽 자료가 바뀐 채 남았다. 실제 재현 후 전체 교체를 한 트랜잭션으로 변경했다. 필수 24개 표·행 형식·시각·비어 있는 카드/챔피언을 삭제 전에 검사하고 다운로드 시간을 제한한다. |
| `artifacts/api-server/src/routes/dev-catalog.ts` | 사본을 읽는 도중 관리자 저장이 겹치면 표마다 시점이 달라질 수 있어 읽기 전용 repeatable-read 트랜잭션으로 묶었다. |
| `artifacts/api-server/src/lib/maintenance.ts` | 운영 점검이 유효한 사본 읽기 요청까지 503으로 막는 것을 실제 GET으로 확인했다. 정확한 GET 경로와 기존 읽기 열쇠가 모두 맞는 경우에만 허용한다. 일반 접근과 쓰기는 계속 차단한다. 운영에는 아직 미반영이다. |
| `lib/db/preview-database.ts` | 로컬 PostgreSQL과 운영의 node-postgres 드라이버를 사용하는 선택 경로를 추가했다. localhost의 `ko_preview_` DB만 허용하며 테스트 표식 없는 기존 카드 DB는 거부한다. |
| `lib/db/sprite-preview-server.ts` | PostgreSQL 개발 모드, 실제 진행 처리 작업, 관리자 전용 환경 상태 조회를 추가했다. 공개 미디어를 같은 출처로 읽어 프레임 픽셀 판독이 가능하게 하고 리사이즈·Range를 보존했다. 클라이언트가 전송을 끊으면 상위 요청도 취소한다. 기존 무료 PGlite 호스팅 모드는 유지했다. |
| `artifacts/ko-game/src/lib/online-transport.ts` | 배포용 빌드라는 이유로 별도 테스트 서버의 온라인 접속권도 운영 WS에 보내고 있었다. 공식 정적 운영 사이트만 별도 운영 API로 연결하고, 테스트 배포는 자기 서버에 연결한다. |
| `scripts/dev/preview.mjs`, `preview.sh`, `.node-version`, `package.json` | 공통 명령, 운영에서 확인한 Node 24.21.0, 공식 체크섬을 확인하는 로컬 설치, 작업자별 DB/포트, 사본 필수 수신, 빌드/실행 소스 확인을 구성했다. 비밀값과 사본은 일반 실행에서 파일로 저장하지 않는다. |
| `scripts/sprite-preview/build.mjs` | PostgreSQL 개발 빌드는 스키마만 생성하고 PGlite 템플릿 생성을 생략한다. |
| `AGENTS.md`, 개발 안내·인계 문서 | 두 작업자가 같은 기준 커밋과 공통 명령을 사용하고, 비활성 해제 모드와 운영 제한 검사 모드를 구분하도록 기록했다. |

운영 카드·챔피언 효과, 밸런스, 유저 계정·재화는 변경하지 않았다. 비활성 해제는 독립된 개발 DB에서만 적용한다. 개발 중인 코드와 운영 콘텐츠의 버전이 다르면 환경 상태에 그 차이가 표시된다.

## 실제 검증

- 관련 단위/회귀 검사 **18개 통과**: 사본 교체 실패 복구, 불완전 사본 거부, 계정 보존, 테스트 DB 주소 제한, 점검 인증 범위, 운영/개발 WS 목적지.
- 실제 PostgreSQL 17.11에서 **3개 통합 검사 통과**: 운영 사본 24개 표의 전체 필드 일치(카드 240장·챔피언 17명), 마지막 표 실패 시 모든 표 복구, 운영 계정 미복사. 이 검사는 운영 점검이 켜지기 전에 실제 읽기 전용 사본을 받아 실행했다.
- 점검을 켠 일회용 로컬 PostgreSQL과 실제 Express API에서 **6개 HTTP 사례 통과**: 유효한 열쇠의 사본/카탈로그 GET 성공, 잘못된 열쇠·무인증·POST·일반 카드 접근 차단.
- 실제 관리자 로그인·API·DB·화면을 사용하는 Chromium에서 **7개 사용자 흐름 통과**. 390×844(DPR 2·터치)와 1440×900 각각에서 비활성 출신 카드의 관리 화면→테스트 경기, 운영 AI 덱을 복사한 덱으로 일반 AI전 시작(시작 손패 확정 포함), 실제 온라인 WS 연결 성공을 확인했다. 추가로 PC에서 카드 소개를 편집·자동 저장·복원하고 다른 작업자 DB에 전파되지 않는지 확인했다.
- 등록 프레임 좌표 판독, 컬렉션의 미공개/해제 카드 접근, 전체 챔피언 접근, 예외 없는 화면 실행도 함께 확인했다. API 응답이나 게임 상태는 모의하지 않았다.
- `pnpm exec tsc --build`, API 및 화면 타입 검사, API 빌드, 화면/별도 개발 서버 빌드 통과. 기존 큰 청크·순환 청크 관련 경고는 남아 있다.
- 원래 Node가 다른 상태에서 `bash scripts/dev/preview.sh check --operator codex`로 공식 Node 설치·체크섬 확인·24.21.0 실행·실행 커밋 확인까지 통과했다.

명령:

```sh
DATABASE_URL=postgresql://unused@127.0.0.1:1/unused node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap lib/db/qa/preview-mirror.test.ts artifacts/api-server/src/lib/content-mirror.test.ts artifacts/api-server/src/lib/maintenance.test.ts artifacts/ko-game/src/lib/online-transport.test.ts
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs docs/qa/shared-dev-mirror-postgres-20261219.mjs
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs docs/qa/shared-dev-maintenance-20261219.mjs
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs docs/qa/shared-dev-environment-20261219.mjs
```

일부 명령은 실행 중인 로컬 PostgreSQL·두 개발 서버·비밀 환경변수의 읽기 권한이 필요하다. 자세한 조건은 [공통 개발 환경](../development/SHARED_DEV_ENVIRONMENT_20261219.md)을 따른다.

## 화면·증거

결과와 로그: `/workspace/outputs/shared-dev-environment-20261219/`.

- [실제 AI전 모바일](/workspace/outputs/shared-dev-environment-20261219/browser/real-ai-battle-390.png)
- [실제 AI전 PC](/workspace/outputs/shared-dev-environment-20261219/browser/real-ai-battle-1440.png)
- [비활성 출신 카드 편집 PC](/workspace/outputs/shared-dev-environment-20261219/browser/disabled-editor-1440.png)
- [브라우저 결과](/workspace/outputs/shared-dev-environment-20261219/browser/browser-results.json)

모바일·PC 실제 AI전 화면을 직접 열어 확인했다. 첫 테스트는 상단의 일반 테스트 버튼과 카드별 테스트 버튼을 잘못 구분하거나 시작 손패를 확정하지 않아 자동화가 실패했으며, 실제 사용자 동선에 맞춰 수정한 뒤 최종 7개가 통과했다. 실행 중 빌드로 정적 파일이 교체되는 검사를 피하고 두 서버 빌드 완료 후 검사했다.

## 현재 제한

운영이 이후 점검 모드로 바뀌어 최신 사본 GET이 503을 반환한다. 최종 브라우저 검사는 **점검 전에 수신한 15:03 UTC 콘텐츠가 있는 로컬 DB**에서 일회용 콘텐츠 전용 파일을 만들어 사용했다. 계정은 복사하지 않았다. `browser-results.json`의 `liveSourceCompared:false`, `liveMirrorStatus:503`을 그대로 남겼으며, 이 UI 검사를 새 운영 사본과 독립 대조한 결과로 보고하지 않는다. 최초 전체 필드 대조 검사는 점검 전에 별도로 통과했다.

점검 중 자동 수신이 되려면 점검 인증 수정이 운영에 배포되어야 한다. 그 전에는 신규 자동 수신을 보장하지 않는다. 무료 호스팅 테스트 서버는 여전히 별도 PGlite/기존 Node 설정이며, 이번 공통 로컬 환경과 같은 호스팅 자원·스토리지를 쓰는 것은 아니다. 실제 휴대폰·Safari/Firefox·여러 사람이 완주하는 온라인 경기는 확인하지 않았다. Claude의 외부 작업 공간에는 직접 접속하지 않았으며, 검증한 두 작업자 인스턴스와 공통 인계 브랜치·실행 절차를 제공한다.
