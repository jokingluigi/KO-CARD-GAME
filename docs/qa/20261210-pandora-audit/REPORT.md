# 판도라 최신 운영 데이터 점검 — 2026-12-10

> 이 문서는 **수정 전 조사 기록**이다. 후속 “고쳐” 요청으로 두 문제를 수정했다. 현재 재현 실행 파일은 정식 회귀 검사를 호출하므로 아래 실패 수치는 조사 당시 결과다. 수정 후 결과는 [수정 보고서](../20261210-pandora-fix/REPORT.md)를 참고한다.

사용자 요청: 현재 판도라를 테스트해 문제가 없는지 확인. 이번 작업은 **조사와 재현**이다. 게임 구현·카드/챔피언 데이터·활성 상태를 변경하지 않았으며 배포하지 않았다.

## 기준 버전과 데이터

- 로컬 및 origin/production: `fdbe5ed17f52b33140010dbfb78b23f5f5d8eae0`.
- 운영 화면 `/version.json`: 위와 동일.
- 운영 API `/api/healthz`: `0799196e57b3c451b1cda30d6a4433a76bebc636`.
- 두 커밋의 `artifacts/ko-game/src/game` 및 `lib/game-engine` 차이 없음. 해당 엔진 코드로 검사했다.
- 읽기 전용 `/api/dev/catalog`의 카드 228장·챔피언 17명 중 판도라 관련 카드 5장·챔피언 2명을 고정 자료로 저장했다. 실제 `cardRecordToDefinition`/`championRecordToDefinition` 변환을 사용한다.
- 공개 `/api/champions`: 11명. 기본 판도라만 포함되고, 폭주 챔피언은 없다. 폭주 챔피언은 `DRAFT / QUEST_ONLY`다. 상태는 임의 변경하지 않았다.

## 확인된 문제 1 — 흡수하지 않아도 회피 증가

카드: **늑대인간 판도라**.

재현: 내 필드에 늑대인간 판도라 한 장만 놓고 턴 종료.

- 기대: 리타이어시켜 흡수한 아군이 없으므로 보상 회피도 증가하지 않음.
- 실제: 선택창 없이 종료되고 공격력/체력은 그대로지만 회피가 **1 → 2**가 됨.
- 검사 17이 실제 수치 비교에서 실패했다.

원인:

- `game/cards/reviewed-admin-content-20261118.ts`가 `legacy-card-effect-repair.ts`의 흡수 효과를 턴 종료로 재사용한다.
- 효과가 리타이어 → 공격력 증가 → 체력 증가 → 회피 추가의 독립 단계로 구성된다.
- `game/effects/effect-engine.ts`는 유효 대상이 없는 선택 단계를 건너뛰고 후속 효과를 실행한다. 마지막 회피 추가에는 실제 흡수 성공 조건이 없다.

수정 방향: 실제 리타이어·흡수가 성공했을 때만 해당 흡수의 회피를 지급해야 한다. 다른 카드들의 독립적인 후속 효과까지 일괄 중단하는 변경은 피해야 한다.

## 확인된 문제 2 — 일반 AI전에서 대폭주의 챔피언 변경 누락

재현: 일반 사용자에게 공급되는 챔피언 목록으로 경기를 만들고 대폭주 사용 → 상대 선수 선택.

- 상대 선수 파괴: 실행됨.
- 폭주 선수 소환 및 파괴 대상 현재 공격력/남은 체력의 절반 부여: 실행됨.
- 챔피언 변경: **기본 판도라에 머무름**.
- 동일 검사에 관리자 전체 목록을 공급하면 챔피언까지 변경됨.
- 검사 21 통과, 검사 22 실패.

원인:

- `game/champions/published-champions.ts`, `pages/home.tsx`: 일반 AI 시작 시 공개/일반 챔피언 목록을 경기 풀로 사용한다.
- `api-server/src/routes/cards.ts`: 일반 계정에는 전용 챔피언을 반환하지 않는다.
- `api-server/src/routes/ai-decks.ts`: 추가 챔피언은 AI 덱의 시작 챔피언뿐이다. 카드 효과가 나중에 바꿀 챔피언을 확장하지 않는다.
- `api-server/src/lib/ai-deck-service.ts`: QUEST_ONLY 챔피언은 AI 시작 챔피언으로도 사용할 수 없다.
- `game/engine/champion-change.ts`: 경기 풀에 목적 챔피언 정의가 없으면 아무 변경 없이 반환한다.

수정 방향: 일반 선택 화면에는 노출하지 않되, 경기 실행에 필요한 명시적 변신 참조를 서버에서 공급해야 한다. 챔피언을 임의 공개하거나 출전 가능 상태로 바꾸는 방식으로 해결하면 안 된다.

온라인 서버는 별도로 비활성 제외 전체 챔피언을 읽는 경로를 사용한다. **온라인 실전의 정상 동작을 검증했다는 뜻은 아니다.**

## 추가 확인 — 하녀 판도라의 변신 후 추가 공격

실제 공격으로 핀폴 → 늑대인간으로 변신 → 같은 인스턴스로 같은 턴에 추가 공격까지 성공했다.

`TRANSFORM_SOURCE`가 새 카드를 생성하면서 `attacksUsedThisTurn`을 0으로 초기화하고 기존 `enteredThisTurn`은 유지하기 때문이다. 이번 턴 이전에 출전한 하녀로 검사했다.

현재 카드 문구에는 추가 공격 안내가 없다. 변신 공통 규칙의 의도와 관련되므로 **확정 버그 두 건과 구분**한다. 검사 15는 이 현재 동작을 기록하는 검사이며, 추가 공격이 옳은 규칙이라고 승인하는 검사가 아니다. 임의로 밸런스를 바꾸지 않았다.

## 통과한 주요 동작

- 기본/폭주 챔피언의 선택 대상 단일 피해 1/2, 1골드 지불, 정확히 체력 0인 핀폴에서만 2 회복.
- 아군 핀폴 회복과 상대 핀폴 퀘스트의 구분, 초과 피해는 핀폴 회복 제외.
- 대상 없음·골드 부족·잘못된 대상·중복 입력 거부.
- 방어·면역·회피·다른 태그 아군에 의한 무적 상태 처리.
- 고유 능력 이외 실제 전투 핀폴도 퀘스트 진행에 포함.
- 7회까지 미완료, 8회에 대폭주 한 장 지급. 예전 강화 고유 능력/자동 폭주 소환 보상은 발생하지 않음.
- 손패가 꽉 찬 경우 버릴 카드 선택, JSON 저장/복구 뒤 수령, 같은 선택 중복 거부. AI의 필수 선택 완료.
- 선수 판도라의 등장 핀폴에서 자신과 해당 태그 아군만 한 번 +1/+1.
- 늑대인간이 실제 아군을 흡수하면 리타이어·퇴장 효과를 실행하고 현재 공격력/남은 체력 및 회피를 얻음.
- 폭주 선수의 직접 리타이어·파괴에 대한 공격력/최대 체력 절반 흡수. 다른 카드 처치는 제외. 챔피언 토큰의 침묵 면역 유지.
- 관리자 전체 풀의 대폭주 사용·선택·챔피언 변경과 후속 폭주 능력.
- 대폭주 대상이 없을 때 사용 거부/골드·손패 유지. 아군 필드가 가득 차면 상대 파괴·챔피언 변경은 실행하고 소환은 생략하는 현재 동작.

## 실행 명령과 결과

저장소 루트에서:

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap \
  docs/qa/20261210-pandora-audit/pandora-current.audit.ts
```

**25개: 23 통과·2 실패.** 위 두 문제를 재현하는 검사가 실패하므로 명령 종료 코드는 1이 정상적인 현재 결과다. 실패를 숨기거나 건너뛰지 않았다. 제품 자동 회귀 파일에 실패 검사를 추가하는 대신 독립적인 감사 재현 파일로 보관했다.

기존 관련 회귀:

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap \
  artifacts/ko-game/src/game/qa/pandora-single-target-20261111.test.ts \
  artifacts/ko-game/src/game/engine/pinfall-sources.test.ts \
  artifacts/ko-game/src/game/engine/retire-destroy-semantics.test.ts \
  artifacts/ko-game/src/game/engine/finisher-choices-and-returns.test.ts \
  artifacts/ko-game/src/game/engine/finisher-delivery.test.ts \
  artifacts/ko-game/src/game/engine/champion-change.test.ts
```

**74/74 통과.** 과거 고정 자료만 사용한 검사로는 위 최신 데이터/목록 차이에 따른 문제를 발견하지 못했다.

검사 원본 로그:

- `/workspace/outputs/pandora-audit-20261210/current-tests.log`
- `/workspace/outputs/pandora-audit-20261210/existing-tests.log`

## 추가한 파일

- `docs/qa/20261210-pandora-audit/read-catalog.mjs`: 운영 자료/배포 버전 읽기. 키는 메모리에만 유지.
- `docs/qa/20261210-pandora-audit/pandora-current.audit.ts`: 최신 자료로 실제 엔진 행동/AI 선택 실행, 실패 두 건 포함.
- `artifacts/ko-game/src/game/qa/fixtures/pandora-2026-12-10.json`: 판도라 관련 5장/2명의 읽기 전용 고정 자료.
- 이 보고서.

## 한계와 남은 일

- 운영 사이트 브라우저에서 로그인해 경기를 직접 플레이한 검사는 아니다. 운영 자료를 읽고 동일 엔진을 로컬에서 실행한 검사다.
- UI 선택창·연출·모바일 화면·실제 두 계정 온라인전·모든 카드 조합은 이번에 확인하지 않았다.
- 제품 구현을 수정하지 않았으므로 빌드/화면 변경 전후 검사는 실행하지 않았다.
- 위 두 문제는 **발견 및 재현 완료, 수정 미실시**. 하녀 추가 공격은 공통 변신 규칙의 의도 확인 필요.
- 운영 데이터 변경·배포·계정 설정 변경 없음. 대표님이 관리자에서 상태를 바꿀 필요도 없다.
