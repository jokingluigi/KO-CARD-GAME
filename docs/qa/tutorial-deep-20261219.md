# 튜토리얼 추가 정밀 검사 — 2026-12-19

## 결론과 범위

앞서 수정한 `64e8807b` 위에서 추가 검사를 진행했다. 완료창 닫기와 짧은 가로 화면 안내 배치 문제를 추가로 재현하고 수정했다. 운영 배포·운영 데이터 변경·실제 보상 지급은 하지 않았다.

검사 시작 시 작업 기준은 `64e8807b`, 운영/원격 production 기준은 `2c5b3bae402a7229d8050a4238e701299fc1db68`이었다. 앞선 튜토리얼 수정도 아직 운영에 배포하지 않은 상태다.

## 추가로 재현하고 수정한 문제

| 문제 | 재현·원인 | 변경 | 재검사 |
|---|---|---|---|
| 완료창 X 버튼을 눌러도 닫히지 않음 | 완료 여부로 제어하는 Dialog의 `onOpenChange`가 아무 일도 하지 않았다. 실제 X 클릭 후 실습 목록이 나타나지 않아 검사 실패 | 닫기 요청 시 실습 목록으로 돌아가도록 연결. 완료 기록은 보존 | X로 닫기, 같은 실습 재완료 후 Escape로 닫기 모두 통과. 목록의 완료 표시 유지 |
| 740×360 가로 화면의 안내문이 세로로 찢어지고 다른 표시와 겹침 | 일반 전투용 좁은 오른쪽 안내 영역에 초상화·문장·버튼이 함께 들어가 본문 폭이 부족했다. 조작 자체는 통과했지만 캡처 검토로 발견 | 짧은 가로 화면의 **튜토리얼만** 중앙 조작 영역의 두 번째 줄을 사용. 조작 영역/손패 높이를 조정하고 진행 점의 공통 span 스타일 충돌도 해소 | 안내 본문 폭 120px 이상, 양쪽 필드·덱 영역과 안내 영역 불겹침 검사 통과. 수정 후 전체 8개 실습 완주 |

일반 대전 배치, 카드·챔피언 효과, 비용·보상 정책은 변경하지 않았다.

## 변경 파일

| 파일 | 내용 |
|---|---|
| `artifacts/ko-game/src/components/tutorial/lesson-ui.tsx` | 완료 Dialog 닫기 동작 연결 |
| `artifacts/ko-game/src/components/tutorial/tutorial.css` | 가로 실습 안내 영역 확보, 진행 점 표시 충돌 수정 |
| `artifacts/api-server/src/lib/tutorial-replay.test.ts` | 8개 실습의 JSON 전송 왕복, 잘못된 완료 요청 10종 거절 검사 추가 |
| `docs/qa/tutorial-flow-20261219.mjs` | 임의 모바일 폭·높이와 터치 입력 검사 지원 |
| `docs/qa/tutorial-edges-20261219.mjs` | 중단·취소·복구·보상 통신 장애의 실제 UI 검사 13개 추가 |
| 이 문서 | 재현, 수정, 실제 검사 결과와 한계 기록 |

## 실제 실행 결과

### 전체 실습 연속 완주

기본 조작, 공격·반격, 도발, 돌진, 주문·취소, 액티브, 챔피언 능력·피니셔, 포지션의 8개를 순서대로 진행했다. 다음 실습으로 이동, 완료창, 마지막 목록의 완료 상태도 검사했다.

| 화면 | 입력·환경 | 결과 파일 | 결과 |
|---|---|---|---|
| 360×800 | DPR 2, 모바일·터치, 모션 감소 | `phone360-results.json` | 8/8 통과 |
| 430×932 | DPR 2, 모바일·터치, 일반 모션 | `phone430-results.json` | 8/8 통과 |
| 740×360 | DPR 2, 모바일·터치, 모션 감소, 최종 CSS | `landscape-final-results.json` | 8/8 통과 |

위 24회는 이번 추가 검사다. 앞선 작업의 390×844 및 1440×900 전체 완주와 구분한다. 이번 수정 뒤에도 두 기본 해상도에서 액티브 실습 완료 화면을 별도로 재검사했다(`baseline-final-results.json`).

### 중단·오류 상황 13개

`final-results.json`에서 모두 통과했다. 가로 배치 수정 후에는 회전 검사의 본문 폭·영역 불겹침 검증을 강화해 별도로 다시 통과했다(`geometry-fixed-results.json`).

1. 주문 대상 지정 중 처음부터 재시작: 이전 선택 상태 제거.
2. 대상 선택 중 세로→가로 회전, 취소 후 세로 복귀: 대상 지정·완료 정상, 안내 영역 폭과 불겹침 확인.
3. 잘못된 포지션과 이른 턴 종료: 진행·카드 소비 차단, 올바른 위치에서 진행.
4. 완료 후 다시 하기와 새로고침: 완료 수 중복 없음.
5. 대상 지정 중 실습 목록으로 나갔다 다른 실습 시작: 이전 선택 상태 없음.
6. 보상 503 후 재시도·재완료: 보류 기록 복구, 완료한 실습의 추가 청구 없음.
7. 지급은 성공했지만 응답 유실: 수령 상태 조회로 복구, 추가 청구 없음.
8. 보류 기록을 둔 채 계정 A→B→A 전환: 다른 계정에 청구하지 않고 원래 계정에서 복구.
9. 보상 요청 401: 완료 증빙 보존 후 재시도 성공.
10. 완료창 X 및 Escape: 목록 복귀·완료 표시 유지.
11. 실제 브라우저 뒤로가기의 취소·확인: 취소하면 실습 유지, 확인하면 가이드 복귀.
12. 깨진 저장 JSON 및 튜토리얼 저장 접근 차단: 현재 실습 진행·완료 화면에서 예외 없음.
13. 1.8초 지연 후 지급 응답 유실: 재확인으로 수령 상태 복구, 추가 청구 없음.

인증·보상 응답은 브라우저에서 모의했다. 완료 증빙은 실제 서버의 순수 재생 검증 함수로 검사했다. 실제 운영 계정·팩·DB는 수정하지 않았다. 그 외 운영 자산 접근은 GET만 사용했다.

### 엔진·서버 완료 증빙 검사

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap \
  artifacts/ko-game/src/components/tutorial/lesson-engine.test.ts \
  artifacts/api-server/src/lib/tutorial-replay.test.ts
```

**38개 통과, 실패 0, 건너뜀 0** (`tests.tap`). 정상 8개 실습의 전송 직렬화 왕복과 잘못된 실습 ID·경기 ID·행동 주체·빈 기록·과도한 기록·잘못된 자료형·완료 뒤 추가 행동의 거절을 포함한다.

### 타입·빌드

다음 명령 모두 통과했다. 프런트 빌드에는 기존 큰 청크 안내 경고가 남는다.

```sh
pnpm exec tsc --build
pnpm --filter @workspace/ko-game exec tsc --noEmit -p .
pnpm --filter @workspace/api-server exec tsc --noEmit -p .
pnpm --filter @workspace/ko-game build
pnpm --filter @workspace/api-server build
node --check docs/qa/tutorial-edges-20261219.mjs
git diff --check
```

### 브라우저 검사 재실행 예

로컬 화면 서버가 5192에서 실행 중인 상태에서:

```sh
NODE_USE_ENV_PROXY=1 node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs \
  docs/qa/tutorial-edges-20261219.mjs

TUTORIAL_WIDTHS=740 TUTORIAL_HEIGHT=360 TUTORIAL_TOUCH=1 \
NODE_USE_ENV_PROXY=1 node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs \
  docs/qa/tutorial-flow-20261219.mjs
```

## 캡처와 로그

실행 자료 디렉터리: `/workspace/outputs/tutorial-deep-20261219/`.

- `close-completion-failure.png` / `.json`: 수정 전 X 클릭 무반응 재현.
- `landscape-cancel.png`: 최종 가로 화면. 안내문·진행 점·필드 영역을 눈으로 검토했다.
- `phone430-champion-430-complete.png`: 일반 모션 모바일 피니셔 실습 완료 화면.
- `baseline-final-active-390-complete.png`, `baseline-final-active-1440-complete.png`: 최종 기본 모바일·PC 화면.
- `landscape-final-*-740-complete.png`: 수정 뒤 가로 화면의 8개 완료창.
- `frontend-build.log`, `api-build.log`, `tests.tap`: 빌드·검사 원본.

가로 화면의 원래 깨진 캡처는 같은 파일명으로 덮어써져 남아 있지 않다. `landscape-previous.png`도 첫 수정 이후의 화면이므로 수정 전 증거로 사용하지 않는다.

## 미검증·기존 설계의 한계

- 실제 iPhone/Safari, Android 단말, Firefox에서의 터치·메모리·오디오 검사는 하지 않았다. Chromium 모바일 에뮬레이션 기준이다. 자동 재생 오디오는 검사에서 대체했다.
- 운영 DB의 실제 팩 지급·동시 요청 경쟁·다중 서버 트랜잭션은 검증하지 않았다. 모의 응답에서의 UI 복구와 순수 완료 증빙 검증을 확인했다.
- 브라우저 저장소 자체를 사용할 수 없으면 현재 실습은 완료할 수 있지만 새로고침 뒤 비회원 완료 기록 유지는 보장할 수 없다.
- 미완료 실습의 중간 행동은 새로고침 뒤 복원하지 않고 목록으로 돌아가는 기존 설계다. 완료 기록 복구와 구분한다.
- 검사한 시나리오에서 실패가 없다는 결과이며 모든 환경에서 문제가 없다는 보장은 아니다.

## 배포 상태

커밋까지만 진행. 운영 배포·공개 게시·계정 설정 변경·운영 데이터 변경 없음.
