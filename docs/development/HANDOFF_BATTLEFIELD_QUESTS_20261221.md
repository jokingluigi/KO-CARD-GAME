# 전장 모드 퀘스트 선택·집계 추가

- 기준: `origin/production`의 `8f728f75`. Claude의 주문 이후 퇴장 연출 변경까지 보존했다.
- 작업 브랜치: `codex/battlefield-quest-mode-20261221`.
- 상태: 코드 수정·검증 완료. 이번 추가 수정은 운영/호스팅 테스트 서버에 배포하지 않았다. 운영 데이터 변경 없음.

## 원인과 수정

| 파일 | 변경 |
|---|---|
| `artifacts/api-server/src/lib/quest-platform.ts` | 퀘스트 허용 모드에 `BATTLEFIELD` 추가. 관리자 조회·저장·진단에 공통 적용. 모드 설정이 없던 옛 퀘스트는 원래 AI/PVP/DRAFT 범위를 유지. |
| `artifacts/api-server/src/lib/quest-progress-outbox.ts` | 모든 온라인 경기 작업을 `PVP`로 처리하던 원인 수정. 서버의 실제 경기 상태로 전장 여부를 판별하고 작업의 JSON에 보관한다. 워커가 복원해 일일·시즌 퀘스트를 해당 모드로 집계. 모드가 없는 옛 대기 작업은 기존 PVP 처리 유지. |
| `artifacts/ko-game/src/components/admin-quest-manager.tsx` | ‘어느 대전에서 셀까요?’와 조건 시험의 대전 종류에 ‘전장 모드’ 표시. 새 퀘스트의 기본 선택은 서버가 제공하는 모드 목록을 사용. AI 연습전 제외 안내 추가. |
| `lib/db/qa/quest-platform-http.test.ts` | 전장 저장·재조회·진단, 양측 참여·승패·카드 사용, 일반전과 분리, JSON 작업 복원·중복 재처리·옛 작업 호환 검사 추가. 공개/발동 전 종료된 전장 경기도 전장으로 판별한다. |
| `scripts/quality/run.mjs` | 퀘스트 HTTP/집계 회귀 검사를 배포 전 필수 검사 목록에 추가. |

전장 유저 대전·친선전에 공통 적용된다. 전장 AI는 기존 연습전 정책을 유지하며 일반 보상·퀘스트 집계에서 제외한다. 카드 효과·전장 규칙·밸런스는 바꾸지 않았다.

기존 퀘스트 정의나 이미 배정된 퀘스트의 대상 모드를 자동으로 바꾸지 않는다. 관리자는 일일 또는 시즌 퀘스트 편집의 ‘어느 대전에서 셀까요?’에서 전장을 선택하면 된다. 이미 받은 퀘스트는 기존 스냅샷을 유지하고, 수정한 정의는 새 배정부터 적용된다.

## 실행한 검증

- `pnpm exec tsc --build`, API/화면 `typecheck`: 통과.
- `pnpm --filter @workspace/api-server build`: 통과.
- `bash scripts/dev/preview.sh start --operator codex --port 5201`의 화면·개발 서버 빌드 및 시작: 통과.
- `node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test lib/db/qa/quest-platform-http.test.ts artifacts/api-server/src/lib/daily-quest-service.test.ts`: **10개 통과, 실패 0, 1개 건너뜀**. 건너뛴 항목은 환경변수를 지정해야 실행되는 기존 브라우저 검사이며 아래 별도 실제 화면 검사와 구분한다.
- 실제 개발 화면 검사: **390×844, DPR2·터치 / 1440×900**. 새 퀘스트의 전장 기본 선택·비활성 생성, 전장만 선택해 자동 저장, 새로고침 후 재선택 유지, 조건 시험의 전장 선택·응답, 가로 넘침 없음 확인. 페이지 오류 0. 검수용 퀘스트는 개발 DB에서 삭제했다.
- 개발 환경은 실제 PostgreSQL과 시작 때 새로 읽은 운영 콘텐츠 사본을 사용했다. 사본 시각 **2026-12-21 01:22:27 UTC**, 카드 240개·챔피언 17개. 운영 계정·보유·경기는 복사하지 않았다. HTTP 자동 검사는 격리한 PGlite DB를 사용했다.
- 로컬 HTTP의 Playwright 세션에만 쿠키를 설치해 검수했다. 운영의 Secure 쿠키 정책을 바꾸지 않았다.

## 화면과 미검증

자료: `/workspace/outputs/battlefield-quests-20261221/`의 `전장-선택-영역-390.png`, `퀘스트-전장-선택-1440.png`, `브라우저-검증.json`.

이번 커밋의 전체 `quality:release` 및 GitHub 필수 검사, 실제 운영 화면·실물 휴대폰·운영 사용자 간 퀘스트 완주는 실행하지 않았다. 운영 배포 여부와 혼동하지 않는다. 기존 큰 JS 묶음/일부 소스맵 빌드 경고는 남아 있으며 빌드는 성공했다.

범위 밖 관찰: 공통 `Field`가 여러 버튼 또는 선택 항목을 한 label로 감싸 일부 접근성 이름이 길어지는 기존 구조가 있다. 이번 화면 검사는 실제 표시된 버튼·선택 항목으로 수행했으며 공통 관리 화면의 접근성 구조 변경은 하지 않았다.
