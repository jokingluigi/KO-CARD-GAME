# 전투 중 챔피언 교체 — 관찰자 리베라

기준: `c224f03b5f54225ae371eced52451838bafeb4a6`. 운영 관리자 목록을 읽어 관찰자 리베라(DRAFT, version 19)의 실제 텍스트를 확인했다. 운영 카드·유저 데이터 변경이나 배포는 수행하지 않았다.

## 구현

- `game/cards/text-effect-repair.ts`: 명시적인 등장 문장(무작위 N명 중 선택 후 선택적 회복)을 해석한다. 명시적으로 작성한 DSL이 있으면 DSL이 우선한다. 리베라는 후보 3명 선택 → 챔피언 교체 → 체력 5 회복 순서다. 비용 7, 3/3, 아머 2는 유지한다.
- `game/engine/champion-change.ts`: 공통 `CHANGE_CHAMPION` 실행. `championDefinitionId`로 지정 교체, `championChoiceCount`로 무작위 후보 선택을 지원한다. 현재 챔피언·비공개/비활성 챔피언은 무작위 후보에서 제외한다. 후보가 적으면 가능한 수만 표시하고, 없으면 다음 효과로 넘어간다.
- `game/engine/create-initial-game-state.ts`, `game/types/game-state.ts`: 경기 시점의 챔피언 정의와 시드를 보관한다. 교체 가능 경기에서는 미니언 A로 바뀌어도 생성 능력을 사용할 수 있도록 기존 전체 카드 후보 목록도 보관한다.
- 체력·최대 체력, 필드·손패·덱·무덤, 골드, 이번 턴 능력 사용 여부는 유지한다. 기존에 획득한 카드·확정된 예약 효과도 일반 효과로 남는다. 교체만으로 게임 시작 능력은 발동하지 않는다.
- 새 챔피언의 초상화·대사·능력·퀘스트·피니셔 정의를 사용한다. 이전 퀘스트 진행·각성·고유 능력 덮어쓰기는 승계하지 않는다. 교체 이전 사건이 새 퀘스트에 소급 집계되지 않도록 커서를 초기화한다.
- `game/effects/effect-engine.ts`, `game/actions/engine-actions.ts`: 후보 선택을 직렬화된 필수 선택으로 처리한다. 선택 전 후속 회복을 실행하지 않으며, 임의 후보/다른 플레이어의 선택·취소·턴 종료로 우회할 수 없다. SCRIPT와 퀘스트 보상에서도 부모 효과를 이어서 실행한다.
- `lib/effect-registry/src/index.ts`: 공통 액션과 검증 추가. 잘못된 후보 수/지정 대상과 후보 선택의 혼용을 거절한다.
- `components/battle-card-choice-dialog.tsx`, `components/game-state-preview.tsx`: 초상화·이름·능력·퀘스트가 있는 선택창, 확정 버튼, 상대의 챔피언 선택 대기 안내. 교체 시 초상화 배우를 재생성하여 이전 반응 상태를 넘기지 않는다. 기존 전투 배치는 변경하지 않는다.
- `components/action-history-utils.ts`, `game/events/types.ts`: 이전 → 새 챔피언 교체 로그.
- `api-server/src/online/sanitizer.ts`: 선택한 플레이어에게만 후보 선택 상태를 전달하고 상대에게는 별도 대기 표시를 전달한다.
- `lib/game-engine/tsconfig.json`: 기존 12/2 검토 효과 파일을 프로젝트 include에 추가해 공용 엔진 선언 빌드를 복구했다.

## 검증

- 엔진·카드·챔피언·효과·온라인 sanitizer 회귀 테스트: **1113/1113 통과**.
  `node node_modules/.pnpm/tsx@4.23.4/node_modules/tsx/dist/cli.mjs --test artifacts/ko-game/src/game/engine/*.test.ts artifacts/ko-game/src/game/effects/*.test.ts artifacts/ko-game/src/game/champions/*.test.ts artifacts/ko-game/src/game/cards/*.test.ts artifacts/api-server/src/online/sanitizer.test.ts`
- 새 테스트 11개: 실제 리베라 정의, 비용/아머 유지, 후보 중복 방지와 시드 재현, 선택 전 회복 대기, JSON 저장 복원, 선택 후 한 번 회복, 이전 퀘스트 초기화/과거 사건 제외, 비공개 후보 제외, 후보 부족/없음, 잘못된 요청, 온라인 공개 상태, 공통 DSL 검증, SCRIPT 연속 처리, 퀘스트를 통한 교체.
- `tsc --build`, 프런트/서버 `tsc --noEmit` 통과. 프런트 Vite 및 API 서버 빌드 통과.
- Chromium: 실제 컴포넌트와 실제 엔진을 연결한 로컬 검증 화면에서 390px/1440px 후보 선택·확정 → 체력 9에서 14, 골드 3 유지 확인. 가로 넘침/브라우저 예외 없음. 운영 자산은 읽기 전용으로 받아 로컬 QA 화면에서 사용했다.
- 로그 및 화면: `/workspace/outputs/champion-change-20261202/`.

## 미검증/주의

- 실제 운영 서버의 두 계정 온라인 경기 및 실서비스 재접속 테스트는 하지 않았다. 서버 sanitizer와 JSON 저장 복원 테스트로 검증했다.
- 운영 배포하지 않았다. 리베라는 운영 DB에서 여전히 작성 중(DRAFT)이며, 이 패치는 공개 상태를 변경하지 않는다.
- 관리자가 효과 문장의 구조를 바꾸거나 다른 효과를 추가하면 새 문장을 재검토해야 한다. 공통 DSL에서는 특정 챔피언 지정과 무작위 후보 선택을 지원한다.

## 선택 연출 통일 (후속 요청)

- 일반 팝업 안의 작은 초상화/설명 목록을 `components/champion-choice-stage.tsx` 전체 화면 선택 무대로 분리했다. `battle-card-choice-dialog.tsx`는 챔피언 선택만 새 무대로 연결하며, 카드 발견/다중 대상 선택은 유지한다.
- 기존 `mulligan-stage.css`의 검정·금색 배경, 카드 뒷면/순차 뒤집기, 선택 도장과 금색 확정 버튼을 실제로 재사용한다. 버릴 카드를 뜻하는 붉은 도장/회색 처리는 챔피언 선택에 맞게 금색 선택 표시로 덮어쓴다. 기존 멀리건/손패 초과 스타일 자체는 수정하지 않았다.
- `components/champion-choice-stage.css`: 초상화 3장 가로 배치, 선택한 챔피언의 능력·퀘스트 설명 영역, 짧은 확정 후 퇴장 연출. Radix 모달의 포커스 관리와 필수 선택 유지. 기존 이미지 표시 컴포넌트 사용, 움직임 감소 시 즉시 확정.
- 확인 전에는 UI 선택만 바뀐다. 확정은 한 번만 전달하고, 취소/컴포넌트 해제 시 연출 타이머를 정리한다. 전투 효과·비용·후보 추첨·회복 규칙은 변경하지 않았다.
- Chromium 실제 컴포넌트/엔진 연결 검증: 360×800, 390×844, 430×932, 768×1024, 1440×1000, 844×390 및 390px 움직임 감소, 총 7조건 통과. 후보 선택 전 확정 비활성, Escape로 필수 선택 취소 불가, 선택 표시, 후보/확정 버튼이 화면 안에 유지됨, 가로 넘침 없음, 확정 후 체력14·골드3, 브라우저 예외 없음.
- 프런트 타입 검사와 Vite 빌드 통과. 챔피언 교체 관련 엔진 테스트 11/11 통과. 소리 파일은 기존 멀리건과 같은 파일을 연결했으며 실제 기기 청취 검증은 하지 않았다. 운영 배포/데이터 변경 없음.
- 전후 화면과 검증 로그: `/workspace/outputs/champion-choice-stage-20261202/`.
