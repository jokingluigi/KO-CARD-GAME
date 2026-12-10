# 판도라 흡수·AI 챔피언 변경 수정 — 2026-12-10

대표님이 이전 조사에서 발견한 문제를 고치도록 요청했다. **확정된 두 문제를 수정하고 로컬 검증을 완료했다. 운영 배포·운영 데이터 변경은 하지 않았다.**

## 수정한 동작과 원인

|문제|원인|수정 후|
|---|---|---|
|늑대인간 판도라 혼자 있어도 회피가 증가함|아군 리타이어 단계에 대상이 없어도 뒤의 독립적인 회피 지급 단계가 실행됨|실제 선택한 아군을 리타이어시킨 흡수에만 현재 공격력·남은 체력·회피 보상을 지급함|
|일반 AI전에서 대폭주의 챔피언 변경만 누락됨|AI 준비 응답에 시작 챔피언만 포함되어, 미공개 변신 전용 판도라(폭주)가 경기 실행 풀에 없었음|인증된 AI 경기 준비 응답에 비활성 제외 챔피언 실행 풀을 공급함. 기존 클라이언트가 이를 병합해 고정 변신을 실행함|

늑대인간의 흡수는 프로젝트 P에서 이미 사용하던 성공 확인·선택 중단/재개 처리를 공유한다. 흡수 전에 대상의 현재 공격력과 남은 체력을 저장하고, 해당 시점 이후 실제 리타이어가 발생했는지 확인한 뒤 지급한다. 대상이 없거나 리타이어가 파괴로 대체되면 지급하지 않는다. 퇴장 효과가 추가 대상을 요청하면 선택 완료 후 한 번만 이어 간다.

AI 쪽은 출전 목록을 고치지 않고 경기 실행 자료만 보충했다. 변신 전용·NPC·미공개 챔피언은 일반 무작위 후보에 추가되지 않는다. 기존 규칙에 따른 **완전히 무작위** 후보 및 고정 변신에는 사용할 수 있다. 비활성 챔피언과 폐기된 Tower는 제외한다. 판도라뿐 아니라 동일하게 고정 변신을 사용하는 카드에도 적용된다.

## 변경 파일

- `artifacts/ko-game/src/game/cards/reviewed-admin-content-20261118.ts`: 최신 늑대인간 글/ID에 성공 조건이 있는 단일 선택 흡수 동작을 연결.
- `artifacts/ko-game/src/game/engine/balance-effects.ts`: `ABSORB_SELECTED_ALLY` 동작 등록.
- `artifacts/ko-game/src/game/engine/december10-effects.ts`: 선택한 다른 아군을 기존 흡수 성공 확인 흐름으로 실행. 프로젝트 P 동작 유지.
- `artifacts/api-server/src/lib/ai-match-champions.ts`: 시작 선택과 별개인 AI 경기용 챔피언 풀의 제외 정책.
- `artifacts/api-server/src/routes/ai-decks.ts`: 시작 챔피언만 조회하던 쿼리를 경기 실행에 필요한 비활성 제외 전체 챔피언 조회로 변경. 기존 `extraChampions` 응답 형식 유지.
- `artifacts/ko-game/src/game/engine/pandora-current-20261210.test.ts`: 최초 조사 25개와 추가 경계 조건 8개를 정식 회귀 검사로 보관.
- `docs/qa/20261210-pandora-audit/pandora-current.audit.ts`: 정식 회귀 검사 호출로 정리. 최초 조사 보고서는 수정 전 기록임을 명시.
- `docs/qa/20261210-pandora-fix/check-ai-route.mjs`: 실제 AI 준비 라우터의 HTTP 응답을 실제 게임 엔진까지 연결하는 로컬 검증. DB·인증만 고정 자료로 대체하며 서버는 검사 후 종료.

## 검증 결과

- 판도라 최신 운영 자료를 사용한 검사 **33/33 통과**. 최초 조사 때 실패했던 2개도 통과.
- 판도라·핀폴·퇴장/파괴·피니셔·챔피언 변경·프로젝트 P 및 최신 카드·액티브 소진·카드 참조 관련 회귀 **173/173 통과**. 이 수에 판도라 33개가 포함된다.
- 실제 AI 준비 라우터를 로컬 HTTP 서버에 연결: 미인증 401, USER/ADMIN 모두 정상 응답. 응답에 미공개/변신 전용 폭주가 유지되고 비활성/Tower는 제외됨. 그 응답을 역직렬화하여 대폭주 사용 → 대상 선택 → 상대 파괴·폭주 선수 소환·3골드 지불·챔피언 변경까지 확인.
- 라이브러리 `tsc --build`, 화면·API `tsc --noEmit -p .` 모두 통과.
- API 빌드 및 화면 빌드 통과. Vite의 기존 소스맵/큰 번들 경고는 남아 있다. 처음 잘못 지정한 Vite 실행 경로는 앱 내 설치 경로로 바로잡아 정상 빌드했다.
- 전체 228장 카드의 효과/키워드 정의를 수정 전후 비교: **늑대인간 판도라 한 장만 변경**. 공개 182장 중 다른 카드의 정의 변경 없음.
- 읽기 전용 운영 자료를 다시 받아 판도라 관련 5장·챔피언 2명이 최초 고정 자료와 정확히 같은지 확인. 운영 카드 텍스트·수치·상태를 쓰거나 변경하지 않았다.

추가로 검증한 경계 조건:

- 다른 아군 없이 여러 턴 종료해도 회피가 쌓이지 않음.
- 자신·상대를 흡수 대상으로 위조할 수 없음. 기존 선택 포기 기능을 사용해도 보상 없음.
- 리타이어 불가 대상만 있으면 선택에 갇히거나 보상을 받지 않음.
- 흡수 대상 퇴장 효과의 대상 선택을 JSON 저장/복구해도 수치·회피는 한 번만 지급.
- 퇴장 효과가 흡수자를 리타이어시키면 되살리지 않음.
- 리타이어가 다른 효과에 의해 파괴로 대체되면 흡수 보상 없음.
- AI도 흡수 대상을 선택하고 턴 종료를 완료함.
- 변신 전용·NPC·미공개 챔피언의 일반/완전히 무작위 범위와 출전 제한 유지.

## 재실행

저장소 루트에서:

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap \
  artifacts/ko-game/src/game/engine/pandora-current-20261210.test.ts

node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs \
  docs/qa/20261210-pandora-fix/check-ai-route.mjs

node_modules/.bin/tsc --build
(cd artifacts/ko-game && ../../node_modules/.bin/tsc --noEmit -p .)
(cd artifacts/api-server && ../../node_modules/.bin/tsc --noEmit -p .)
(cd artifacts/api-server && node build.mjs)
(cd artifacts/ko-game && node node_modules/vite/bin/vite.js build --config vite.config.ts)
```

173개 회귀 검사는 위 판도라 검사에 다음 파일들을 함께 실행했다:

- `game/qa/pandora-single-target-20261111.test.ts`
- `game/engine/pinfall-sources.test.ts`
- `game/engine/retire-destroy-semantics.test.ts`
- `game/engine/finisher-choices-and-returns.test.ts`
- `game/engine/finisher-delivery.test.ts`
- `game/engine/champion-change.test.ts`
- `game/engine/reviewed-cards-20261210.test.ts`
- `game/engine/active-once.test.ts`
- `artifacts/api-server/src/lib/named-card-references.test.ts`

앞의 `game/` 경로는 `artifacts/ko-game/src/` 기준이다. 원본 결과는 `/workspace/outputs/pandora-fix-20261210/`의 `pandora-tests.log`, `regression-tests.log`, `ai-route-check.log`, `typecheck-*.log`, `build-*.log`, `definition-comparison.json`에 보관했다.

## 보존한 부분과 한계

- 카드 글·비용·능력 수치·핀폴 8회 조건·미공개/변신 전용 상태·일반 출전 정책은 유지했다.
- 하녀 판도라의 변신 후 추가 공격은 공통 변신 규칙의 의도 확인이 필요한 관찰이라 이번 두 결함 수정에 섞지 않았다. 해당 동작은 기존 상태로 유지한다.
- 화면 컴포넌트·배치·일러스트·연출은 수정하지 않았다. 이번에는 브라우저 화면/운영 로그인 경기/실제 두 계정 온라인전은 검사하지 않았다.
- HTTP 연동 검사는 실제 라우터와 실제 엔진을 사용했지만 DB·인증은 로컬 대체 자료이므로 실제 운영 DB 연결 검사와 구분한다.
- 대표님이 관리자에서 설정을 바꿀 일은 없다. **아직 운영 사이트에는 반영되지 않았다.** 배포 승인 없이 production 푸시·Render 설정 변경·배포는 하지 않았다.
