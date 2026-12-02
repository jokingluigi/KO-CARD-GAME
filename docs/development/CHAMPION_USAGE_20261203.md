# 챔피언 등장 용도 옵션

기준: `6b1db5c4`. 운영 배포/운영 DB 변경 없음.

## 관리자 설정

기본 정보에 `챔피언 등장 용도` 선택창을 추가했다. 새 필드 `usageType`은 다음 세 값만 허용한다.

| 값 | 표시 | 일반 플레이어 시작 덱 | NPC/AI 시작 덱 | 일반 무작위 | 완전히 무작위·지정 변신 |
|---|---|---|---|---|---|
| STANDARD | 일반 챔피언 | 기존 권한·공개 상태 기준 | 기존 기준 | 기존 공개 상태 기준 | 가능 |
| QUEST_ONLY | 퀘스트 변신 전용 | 제외 | 제외 | 제외 | 가능 |
| NPC_ONLY | NPC 전용 | 제외 | 가능 | 제외 | 가능 |

DISABLED는 어떤 무작위 후보에서도 제외하며, 현재 아군 챔피언도 교체 후보에서 제외한다. FULL의 DRAFT 포함 정책은 이전 사용자 승인 그대로다. 전용 구분은 공개/미공개 상태와 별개다.

## 파일 및 동작

- `lib/game-engine/src/champion-usage.ts`: 공통 유형·레이블·일반 선택/NPC 선택 판정. 이전 스냅샷에 필드가 없으면 STANDARD로 취급한다.
- `lib/db/src/schema/champions.ts`, `lib/db/migrations/0062_champion_usage_type.sql`: `usage_type` 열. 기본값 STANDARD로 기존 챔피언 동작 유지. 유효 값 제약 및 반복 실행 지원. `api-server/src/lib/startup-schema.ts`에 기존 추가형 시작 마이그레이션으로 연결했다.
- `api-server/src/routes/admin.ts`: 생성·부분 수정·다시 읽기·복제에서 설정 보존. 누락된 부분 수정은 기존 값 유지. 잘못된 값은 400, 오래된 버전 저장은 기존 409 유지.
- `ko-game/src/components/admin-champion-manager.tsx`, `champion-usage-select.tsx`: 기본 정보의 선택창과 목록 레이블. 전용 상태에서 프리즘 제작/기본 지급 체크박스는 비활성화하되 관리자의 원래 설정 자체를 지우지 않는다.
- `ko-game/src/game/champions/types.ts`, `published-champions.ts`: 효과·온라인 저장 상태에 용도 전달. `engine/champion-change.ts`: STANDARD 후보에만 일반 용도 조건 적용, FULL 및 지정 교체는 전용 용도도 허용.
- `api-server/src/routes/decks.ts`, `lib/ai-deck-service.ts`: 보유 여부와 별개로 실제 인간 시작 덱을 검증. NPC_ONLY는 AI 덱에서만 시작 가능. 드래프트 `lib/game-engine/src/draft/domain.ts`는 일반/희귀 초기 선발 모두 전용 챔피언 제외.
- `ko-game/src/lib/decks-client.ts`, `pages/decks.tsx`, `components/deck-share-dialog.tsx`, `api-server/src/routes/cards.ts`: 일반 선택 화면/메타데이터와 서버 판정 일치. 관리자 목록/효과용 전체 풀은 유지한다.
- `api-server/src/lib/collection.ts`, `pack-details.ts`, `champion-skin-pool.ts`, `shop-decks.ts`, `routes/collection.ts`, `routes/prism.ts`: 기본 지급·일반 팩(챔피언 원본을 지급하는 스킨 팩 포함)·제작·판매 덱이 특수 챔피언을 일반 출전 챔피언으로 새로 지급하지 않도록 적용. 기존 보유 기록·덱 레코드는 삭제하지 않는다.

## 검증

- 새 순수 엔진 테스트 4개: 이전 필드 누락 기본값, 유형 검증, 인간/NPC 시작 구분, STANDARD/FULL 후보 구분, 특수 챔피언 직접 교체 및 JSON 복원, 드래프트 일반/희귀 후보 제외.
- 로컬 PostgreSQL 호환 PGlite HTTP/DB 통합: 관리자 생성/수정/조회/복제, 부분 수정 유지, 잘못된 입력/버전 충돌, 보유한 특수 챔피언의 인간 덱 차단, 실제 NPC AI 덱 검증, 기본 지급 및 팩 후보 제외, 이전 데이터 마이그레이션 기본값·반복 실행·제약 검사.
- 새 DB 검사와 기존 상점 덱·덱 공유·팩 통합 검사를 합쳐 **63/63 통과**. 모두 격리된 로컬 DB이고 운영 연결 없음.
- 넓은 엔진·효과·챔피언·카드·AI·드래프트 회귀 검사 **1177개 중 1176개 통과, 기존 실패 1개**. 실패는 `draft/mutations.test.ts:330`의 바운스 원상 복구 기대값(실제 0/10/12, 기대 2/2/4)이며, 수정 전 HEAD 코드를 `/tmp/ko-usage-baseline`에 별도로 풀어서 동일 실패를 재현했다. 이번 기능과 무관한 기존 실패로 기록하며 수정하지 않았다.
- 공용 라이브러리 선언 빌드, 프런트/API 타입 검사, 프런트/API 빌드 통과.
- Chromium에서 실제 선택 컴포넌트를 390/1440px로 띄워 세 옵션 변경·선택값 반영·가로 넘침·브라우저 오류를 확인했다. 두 조건 모두 통과. 실제 전체 관리자 페이지의 운영 저장 테스트는 하지 않았다(로컬 HTTP 저장은 위에서 검증).

로그 및 관리자 옵션 미리보기: `/workspace/outputs/champion-usage-20261203/`.
실제 운영 온라인 경기와 운영 DB 마이그레이션은 미실행이다. 다음 API 배포 시 새 저장 열의 추가형 마이그레이션을 적용하는 코드까지 준비했으며, 현재 운영 설정은 바꾸지 않았다.
