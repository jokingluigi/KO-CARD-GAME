# 튜토리얼 보상 후속 수정 — 2026-12-19

## 실제 재현한 문제

앞선 수정 `68d18af3`를 보존하고 추가 조사했다. `TutorialRewardsPanel`의 비동기 작업은 화면 제거·계정 변경 시 `active=false`로 표시만 했지만, 보상 조회 뒤의 청구와 보류 기록 삭제에는 이 값을 확인하지 않았다. 따라서 상태 갱신은 막혀도 후속 쓰기 요청은 계속될 수 있었다.

로컬 Vite에서 **실제 보상 React 컴포넌트**를 렌더링하고 다음을 재현했다. 인증·보상은 메모리에서 모의했으며 이 검사는 운영 서버에 접근하지 않는다.

1. A계정의 미수령 완료 증빙을 저장한다.
2. ‘보상 다시 확인’을 누른 뒤 보상 조회 응답을 보류한다.
3. 컴포넌트를 B계정으로 전환하거나 화면에서 제거한다.
4. 이전 A계정의 조회 응답을 도착시킨다.

수정 전에는 두 경우 모두 후속 보상 청구가 발생했다. 모의 계정 전환에서는 **A의 완료 증빙이 B 명의의 요청으로 전달됨**을 확인했다. 실제 운영 계정으로 지급하거나 같은 문제를 운영에서 재현한 것은 아니다.

## 수정

`artifacts/ko-game/src/components/tutorial/tutorial-rewards.tsx`에서 응답 대기 뒤 현재 작업이 여전히 유효한지 검사한다.

- 보상 조회 뒤, 이전 화면의 청구·수령 캐시 처리를 중단한다.
- 보류 증빙별 청구 직전에 유효성을 확인한다.
- 청구 응답 뒤 화면·계정이 바뀌었다면 이전 작업이 로컬 보류 기록을 삭제하지 않는다. 원래 계정에서 재확인하면 서버 수령 기록으로 정리한다.

현재 화면에서의 정상 보상 복구, 완료 직후의 자동 청구, 실제 보상 정책과 서버 중복 지급 방지는 변경하지 않았다. 이미 전송한 청구를 환불하거나 취소하는 수정도 아니다.

## 재현·회귀 검사

새 검사: `docs/qa/tutorial-reward-lifecycle-20261219.mjs`.

| 상황 | 수정 전 | 수정 후 |
|---|---|---|
| 조회 대기 중 A→B 변경 | 이전 증빙으로 B에서 청구 발생 | 청구 없음, A의 증빙 보존 |
| 조회 대기 중 컴포넌트 제거 | 이전 조회가 청구를 계속함 | 청구 없음, 증빙 보존 |
| 같은 계정에서 지연된 조회 완료 | 정상 청구 | 정상 청구 1회, 증빙 정리 |
| 청구 전송 후 계정 변경·늦은 청구 응답 | 수정 후 추가 검사 | 원래 A 명의 요청 1회, B 표시 유지, A 증빙 보존 |

위 4개 모두 통과했다. 앞선 보상·취소·회전·재시작 UI 회귀 검사도 **13개 전부 통과**했다. 실행한 명령은 다음과 같다.

```sh
TUTORIAL_LIFECYCLE_OUT=/workspace/outputs/tutorial-reward-lifecycle-20261219/after-final \
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs \
  docs/qa/tutorial-reward-lifecycle-20261219.mjs

TUTORIAL_EDGE_OUT=/workspace/outputs/tutorial-reward-lifecycle-20261219/regression \
EDGE_TAG=reward-lifecycle NODE_USE_ENV_PROXY=1 \
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs \
  docs/qa/tutorial-edges-20261219.mjs

node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap \
  artifacts/ko-game/src/components/tutorial/lesson-engine.test.ts \
  artifacts/api-server/src/lib/tutorial-replay.test.ts
```

자료: `/workspace/outputs/tutorial-reward-lifecycle-20261219/`.

- `before/results.json`: 수정 전 2개 실패·정상 계정 1개 통과 기록.
- `after-final/results.json`: 수정 후 4개 통과 기록.
- `regression/reward-lifecycle-results.json`, `regression.log`: 기존 UI 회귀 검사 결과.
- `tests.tap`: 엔진·서버 완료 증빙 검사 **38개 통과, 실패 0**.
- `frontend-build.log`: 화면 빌드 통과, 기존 큰 청크 경고 있음.

`pnpm exec tsc --build`, 화면·API 타입 검사, 화면 빌드, 새 검사 스크립트의 `node --check`, `git diff --check`도 통과했다. API 구현은 바꾸지 않았다.

## 범위·한계

챔피언·카드 효과, 보상 수량, 일반 대전 배치, 기존 튜토리얼 완료창·가로 화면 수정은 유지했다. 이번 수정은 비동기 보상 작업의 유효성 검사이며 새 시각 연출은 없다. 앞선 [화면 검토와 전체 실습 검사](tutorial-deep-20261219.md)는 별도 문서에 있다.

실제 단말·Safari/Firefox 및 운영 DB의 동시 지급 검사는 미실행이다. 실제 인증 세션 전환을 운영에서 수행하지 않았으며 컴포넌트의 계정 변경·제거와 지연 응답을 모의 검사했다.

운영 배포·운영 데이터 변경·실제 보상 지급 없음.
