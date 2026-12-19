# 튜토리얼 진행 오류 점검·수정

## 확인한 운영 버전

화면 `version.json`과 API `healthz` 모두 `2c5b3bae402a7229d8050a4238e701299fc1db68`이었다. 작업 코드도 같은 운영 커밋에서 시작했다. 운영 카드·챔피언 데이터나 보상 설정은 저장하지 않았다.

## 재현과 원인

| 문제 | 실제 확인 | 원인과 수정 |
| --- | --- | --- |
| 승리 뒤 완료창·다음 실습이 사라짐 | 운영 사이트에서 첫 경기·도발·러쉬·고유 능력과 피니셔·포지션 실습이 모바일390×844와 PC1440×900 모두 승리 후 멈춤 | `GameStatePreview`가 경기 종료 시 안내 영역을 통째로 제거했다. 그 안에 있는 `TutorialCoach`도 사라져 자체 완료창이 열리지 않았다. 튜토리얼 안내가 있는 경우에는 종료 후에도 유지한다. 일반 대전의 종료 처리 조건은 유지한다. |
| 실습 시작이 배경·음악 응답에 종속 | 실제 사이트의 `/api/game-media` 응답을 검사 브라우저에서18초 지연시키면,12초 뒤 준비 실패 문구가 표시되고 실습 버튼이 나타나지 않음 | 고정 실습 구성과 선택적인 미디어를 `Promise.all`로 함께 기다렸다. 실습 준비와 미디어 로딩을 분리하고 떠날 때 미디어 요청도 중단한다. 같은 지연 조건에서 수정 후 실습 목록을 즉시 사용할 수 있었다. |
| 주문 취소 안내와 실제 버튼 불일치 | 안내는 ‘선택 취소’, 실제 사전 확정 단계 버튼은 ‘사용 취소’. 실제 버튼을 누르면 운영 버전에서도 실습 완료 가능 | 안내를 실제 이름과 맞추고, 대상 선택 중에는 손패 대신 취소 버튼을 강조한다. 주문 취소·비용·효과 규칙은 변경하지 않는다. |
| 보상 수령 진행도 분모가6 | 실습8개인데 로그인 보상 패널은 `/6` 고정 | 실습 정의의 실제 개수를 사용한다. 모의 계정으로 연속8개 완료·서버 재생 검증을 거쳐 `8/8` 표시 확인. |

엔진 수준의 기존19개 검사는 수정 전에도 통과했다. 이번 주요 결함은 화면에서 완료 안내를 제거하는 문제이므로 실제 클릭 검사가 필요했다.

## 변경 파일

- `artifacts/ko-game/src/components/game-state-preview.tsx`: 승리 후 튜토리얼 완료 컴포넌트 유지, 취소 버튼에 안정적인 식별자 추가.
- `artifacts/ko-game/src/pages/home.tsx`: 실습 구성과 선택적인 배경·음악 준비 분리, 실습 구성 오류 안내 정리.
- `lib/game-engine/src/tutorial.ts`: 주문 취소의 실제 버튼 이름·강조 대상 지정.
- `artifacts/ko-game/src/components/tutorial/lesson-ui.tsx`: 취소 버튼 강조 위치 연결.
- `artifacts/ko-game/src/components/tutorial/tutorial-rewards.tsx`: 실제 실습 수로 진행도 표시.
- `artifacts/ko-game/src/components/tutorial/lesson-engine.test.ts`: 대상 선택 중 취소 안내 검증 추가.
- `docs/qa/tutorial-flow-20261219.mjs`: 실제 Home·전투 화면의8개 실습, 다음 실습 이동, 완료창 및 모의 보상 제출 회귀 검사. 실패한 실습이 있으면 검사 명령도 실패한다.

## 실행한 검증

- 라이브러리·화면·API 타입 검사 통과.
- 화면·API 빌드 통과. 기존 큰 청크 경고는 남는다.
- 실습 엔진·서버 완료 기록 재생 검사20개 통과, 실패0.
  ```sh
  node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap artifacts/ko-game/src/components/tutorial/lesson-engine.test.ts artifacts/api-server/src/lib/tutorial-replay.test.ts
  ```
- 비회원 실제 클릭: 수정 후 모바일390×844 DPR2 터치·PC1440×900,8개씩 총16개 완주. 멀리건·선수 내기·턴 넘기기·선수/챔피언 공격·주문 취소와 확정·액티브·고유 능력·피니셔·포지션·완료창 확인.
- 모의 로그인 계정: 모바일에서8개를 ‘다음 실습’으로 연속 진행. 실제 `replayTutorial` 함수로8개의 제출 기록을 검증했다. 제출 요청은 메모리에서만 처리했고, 실습별1회·총8회 제출 및 보상 화면 `8/8`을 확인했다. 실제 운영 계정에 팩을 지급하지 않았다.
- 기본 연출(모션 감소 끔) 추가 검사: 모바일·PC 각각 첫 경기와 챔피언 실습 완료. 첫 경기의 선수 내기는 모바일 실제 터치 이동 사건과 PC 마우스 드래그로 진행했다. 총4개 추가 시나리오 통과(`motion-drag-results.json`).
- 느린 미디어 응답: 수정 전 실습 준비 실패, 수정 후 미디어 완료를 기다리지 않고 실습 선택 가능.
- 모바일 완료창과 PC 피니셔 완료창, 모의 로그인 보상 화면을 직접 시각 검토했다.

로컬 회귀 검사 실행 예:
```sh
PORT=5192 BASE_PATH=/ pnpm --filter @workspace/ko-game exec vite --host 127.0.0.1
NODE_USE_ENV_PROXY=1 TUTORIAL_ORIGIN=http://127.0.0.1:5192 node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs docs/qa/tutorial-flow-20261219.mjs
NODE_USE_ENV_PROXY=1 TUTORIAL_ORIGIN=http://127.0.0.1:5192 TUTORIAL_ACCOUNT=registered TUTORIAL_WIDTHS=390 node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs docs/qa/tutorial-flow-20261219.mjs
```

## 화면·검사 자료

출력: `/workspace/outputs/tutorial-audit-20261219/`

- 운영 수정 전: `live-basics-390-failure.png`, `live-results.json`.
- 수정 후: `fixed-basics-390-complete.png`, `fixed-champion-1440-complete.png`, `fixed-results.json`.
- 모의 계정: `account-rewards-390.png`, `account-results.json`.
- 지연 재현: `live-slow-media.json`, `fixed-slow-media.json`.
- 주문 실습: 처음 검사는 옛 버튼 이름을 찾느라 실패했다. 현재 실제 버튼 이름으로 재검사한 `live-spell-label-results.json`에서 모바일·PC 모두 통과해 기능 오류와 안내 오류를 구분했다.
- `tests.tap`, `frontend-build.log`, `api-build.log`.

## 범위·미검증

게임 규칙·카드 밸런스·운영 카드·챔피언·보상 설정은 변경하지 않았다. 운영 튜토리얼 카탈로그와 보상 사용 가능 상태는 정상 응답했다. 실제 운영 계정의 팩 지급이나 실제 휴대폰 기기 검증은 하지 않았다. 수정 코드는 아직 운영 배포하지 않았다.
