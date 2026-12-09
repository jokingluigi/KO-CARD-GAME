# 전장 효과 글 관리 — 2026-12-09

운영 배포·운영 DB 변경은 하지 않았다. 관리자에서 원하는 효과를 글로 저장하고 이후 구현을 요청하는 흐름이다. 글을 자동으로 실행 코드로 바꾸는 기능은 아니다.

최신 `origin/production`의 `ff2daca3` 위로 재정렬했다. 다른 작업자의 전장 명판 위치·슬롯머신 공개 연출·챔피언 그림·카드 내려놓기 변경을 보존했다.

## 사용자 흐름

1. 관리자 → 게임 모드 → 전장 모드(`/admin/battlefields`)에서 전장을 추가한다.
2. 이름과 효과 글을 자유롭게 적고 저장한다. 빈 글도 초안으로 저장할 수 있다.
3. 새 글은 **구현 대기**이며 추첨에 포함할 수 없다. 전장 이름을 알려 주며 효과 구현을 요청한다.
4. 검토한 정확한 글과 실행 코드를 연결하면 **구현 완료**가 된다. 그 뒤 관리자가 추첨 포함 여부를 켜고 저장한다.

효과 종류를 고르는 편집기와 효과 수치 입력기는 없다. 숫자를 포함한 효과 글을 바꾸면 이전 실행 효과를 그대로 사용하지 않고 추첨에서 빠진다. 띄어쓰기 변경만 동일 문구로 처리한다. 현재 구현된 기본 9종의 글은 바로 연결할 수 있다. 임의의 실행 설정을 서버에 보내도 서버는 글과 검토된 구현을 다시 대조한다.

추첨 비중(상대 확률), 검색, 복사, 삭제를 지원한다. 복사한 전장은 기본적으로 추첨에서 빠진다. 저장 실패나 다른 관리자의 동시 수정 충돌에서는 작성 내용을 보존한다. 저장 전 화면을 떠나거나 다시 읽으면 공통 변경 확인창을 사용한다.

## 변경 파일과 범위

| 파일 | 변경 |
|---|---|
| `lib/game-engine/src/battlefield-catalog.ts` | 이름·글·추첨 설정 공통 정의, 검토 문구와 실행 효과 연결, 검증. 새 구현은 `REVIEWED_BATTLEFIELDS`에 정확한 글과 코드를 연결한다. 목록 자동 재삽입은 하지 않는다. |
| `artifacts/ko-game/src/components/admin-battlefields.tsx` | 한 화면에서 목록·글 편집·구현 상태·저장·테스트 진입 |
| `artifacts/ko-game/src/components/admin-kit.tsx` | 숫자 입력의 접근성 이름 지원 |
| `artifacts/ko-game/src/lib/admin-navigation.ts`, `pages/admin.tsx`, `lib/battlefield-client.ts` | 관리자 메뉴·페이지와 저장 통신 |
| `lib/db/src/schema/battlefields.ts`, `schema/index.ts`, `migrations/0063_battlefield_settings.sql` | 전장 설정 전용 테이블, 행 접근 제한. 카드·챔피언 테이블 변경 없음 |
| `artifacts/api-server/src/lib/startup-schema.ts` | 기존 시작 절차에 추가 DDL 연결. 기본 자료 삽입 없음 |
| `artifacts/api-server/src/lib/battlefield-store.ts` | 버전 확인과 트랜잭션 잠금으로 동시 저장 충돌 처리. 읽기는 쓰기를 하지 않는다. 삭제한 목록을 기본값으로 복원하지 않는다. |
| `artifacts/api-server/src/lib/battlefield-http.ts`, `routes/admin-battlefields.ts`, `routes/index.ts` | 관리자 목록 읽기·저장, 로그인 사용자용 활성 추첨 목록 읽기. 비관리자 편집 차단 |
| `artifacts/ko-game/src/game/engine/battlefield.ts` | 저장된 활성 전장 중 비중 추첨, 경기 시작 때 규칙·후보 복사. 진행 중 경기의 규칙은 이후 관리자 수정에 영향받지 않는다. |
| `game/engine/battlefield-effects.ts`, `combat.ts`, `play-wrestler.ts`, `game/effects/effect-engine.ts` | 전장 ID 대신 선택한 실행 효과로 판정. 기존 9종 규칙 유지 |
| `artifacts/ko-game/src/pages/home.tsx`, `components/battlefield-indicator.tsx` | 새 경기마다 최신 추첨 목록 읽기, 실제 후보 표시 |
| `artifacts/ko-game/src/components/battlefield-cinematic.tsx` | 최신 슬롯머신 연출에 저장된 후보 이름을 사용. 후보 하나뿐이면 중간에는 물음표를 보여 주고 마지막에 실제 이름을 공개 |
| `lib/game-engine/src/index.ts` | 공통 정의 내보내기 |

관리자 AI 시험 모드, 3턴 공개·6턴 발동, 기존 공개·발동 연출, 일반전 보상·퀘스트 제외를 유지했다. 추첨 가능한 전장이 없으면 명확한 안내와 함께 시작을 막는다. 일반 카드 효과·챔피언·밸런스·운영 자료는 바꾸지 않았다.

## 실제 실행한 검사

- 관련 엔진·턴·전투·피니셔 연출 정책·기록 검사: **97/97 통과**. 새 전장 설정·맞춤 전장 검사는 이 수치에 포함된다.
- `lib/db/qa/battlefield-http.test.ts`: **5/5 통과**. 격리 PGlite와 실제 Express HTTP로 권한, 읽기의 무변경, 초안 제외, 미구현 활성화 거절, 저장 충돌(409), 동시 저장, 삭제 유지 확인.
- `lib/db/qa/startup-schema.test.ts`: **6/6 통과**. 추가 테이블·재시작 보존·기본값 미삽입·행 접근 제한 확인.
- `node_modules/.bin/tsc --build`, 화면·API `tsc --noEmit`: 통과.
- 화면 Vite 빌드, API `build.mjs`: 통과. 기존 소스맵·튜토리얼 청크 순환 참조 경고는 남아 있다.
- `node docs/qa/20261209-battlefield-management/check-browser.mjs`: **2/2 화면 흐름 통과**. 휴대폰 390×844(터치·2배 해상도), PC 1440×900.
  - 자유 글 저장 → 구현 대기·활성화 금지, 검토된 글 연결 → 활성화·저장.
  - 숫자 변경 → 추첨 제외, 초안 저장, 검토된 문구로 복원.
  - 복사·삭제, 저장 실패/버전 충돌에서 초안 보존, 새로 읽기 확인창, 재접속 복구.
  - 저장된 전장으로 실제 AI 경기 시작, 턴 진행과 3턴 공개, 실제 후보·글 표시.
  - 추첨 후보를 하나만 켠 상태에서도 최신 공개 연출이 오류 없이 끝까지 실행됨.
  - 가로 넘침·페이지 JS 오류 없음. 카드·챔피언·덱·보상 쓰기 없음.
- `git diff --check`: 통과.

화면 검사는 실제 앱과 가상 API 응답으로 수행했다. 별도 HTTP 검사는 격리 DB를 사용했다. 운영 계정·운영 DB·실제 운영 배포 상태에서 신규 저장 기능을 검증한 것은 아니다.

초기 PC 검사 한 번은 테스트가 턴 종료 확인 상태 반영 전에 다음 동작을 판단하여 시간 초과됐다. 확인 상태 또는 턴 진행을 기다리도록 검사 코드를 고친 뒤 두 화면 흐름 모두 통과했다. 이를 게임 규칙 변경으로 처리하지 않았다.

## 결과 화면과 로그

`/workspace/outputs/battlefield-management-20261209/`:

- `editor-pending-390.png`, `editor-pending-1440.png`: 자유 글·구현 대기.
- `editor-ready-390.png`, `editor-ready-1440.png`: 구현된 글·추첨 포함.
- `saved-rule-in-game-390.png`, `saved-rule-in-game-1440.png`: 저장한 전장의 경기 내 공개.
- `regression-tests.log`, `http-tests.log`, `startup-tests.log`, `browser.log`, 타입·빌드 로그.

## 남은 사항

- 자유 글은 저장만으로 실행되지 않는다. 새 전장의 효과 구현은 전장 이름과 효과 글을 기준으로 별도 작업해야 한다.
- 공개 온라인 대전용 모드는 이번 범위가 아니다. 관리자 AI 시험 제한을 유지한다.
- 실제 사용에는 화면·API를 함께 배포해야 한다. 현재는 미배포이며 운영 테이블 생성도 실행하지 않았다.
