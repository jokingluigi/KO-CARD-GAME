# Claude 작업 환경 적용 인계 (2026-12-20)

`CLAUDE_WORK_ENVIRONMENT` 기준(별도 서버 작업 없음)에 맞춰 Claude 작업 환경을 직접 맞추고 검증한 기록이다.

- 기준 운영 커밋: `5896a2c8768665da3852b3cbfc75e7064147fa16` (작업 커밋 동일, 미커밋 변경 없음).
- 체크아웃: 기존 작업 폴더(`claude/battle-impact-vfx`, 미배포 문서 커밋 1개)는 그대로 두고, 별도 worktree `claude/dev-env-20261220`에서 실행.
- Node: `.node-version` 24.21.0 — `scripts/dev/preview.sh`가 nodejs.org 공식 파일을 받아 SHASUMS256으로 확인 후 `.local/dev-runtime`에 설치.
- 의존성: `pnpm install --frozen-lockfile`.
- DB: 이 작업 환경 안의 PostgreSQL **16.15**(localhost:5432, DB `ko_preview_claude`). 기준서 확인 환경 17.11과 버전이 다르다.
- 실행: `KO_PREVIEW_UNLOCK_HIDDEN=0 bash scripts/dev/preview.sh start --operator claude` (포트 5202). 비밀값(사본 열쇠·테스트 관리자)은 작업 환경의 권한 600 비밀 환경 파일에서 실행 시에만 주입, 코드·문서·대화에 적지 않음.
- 클라우드 서버 생성·요금제 변경·운영 배포 없음.

## 검증 (2026-12-20 05:41 UTC)

`GET /api/preview/status` (테스트 관리자 로그인 후):
- `codeRevision` = `sourceRevision` = `5896a2c8…`, `workingTreeChanged:false`, `codeMatchesSource:true`
- `mirrorSource:live`, `mirrorStatus:ready`, 사본 시각 `2026-12-20T05:41:49.375Z`
- `unlockHidden:false`, `nodeVersion:24.21.0`, `database:postgresql`
- 표 수(일부): cards 240, champions 17, ai_decks 22, cosmetic_items 48, pack_definitions 21, game_media 15

`bash scripts/dev/preview.sh check --operator claude`: 실행 서버 revision = 현재 작업 커밋.

상태 유지 확인:
- 관리자 전체 카드 목록 240장 = 공개 214 · 미공개 20 · 비활성 6 (비활성 상태 그대로).
- 관리자 전체 챔피언 17명 = 공개 11 · 미공개 2 · 비활성 4.
- 일반 카드 목록(`/api/cards`, 관리자): 비활성 6장은 제외 → 234장. 일반 대전·컬렉션의 비활성 제외 규칙 유지.
- 운영 공개 API는 검증 시점에 점검 중(SERVER_MAINTENANCE)이라 공개 목록 직접 대조는 못 함. 사본 창구(인증된 읽기)는 정상 수신.

## 화면 검수 도구
- 화면 개발 서버(Vite 5173)는 이 worktree에서 실행, API는 공통 개발 서버(5202)로 보낸다. 관리자 로그인 정보는 실행 환경변수에서만 읽는다.
- 2026-12-19에 Claude가 임시로 만든 로컬 시험 서버(비활성 해제 방식)·스크립트·디스크 사본 파일은 삭제했다.
