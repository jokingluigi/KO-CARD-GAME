# 카드 사용 조건 구현·검증 (2026-12-16)

기준: `d871813cba1185e1e02f76d25b8187f6d5bbaf58` (`origin/production`과 동일). 운영 배포·카드 데이터 저장·공개 상태 변경은 하지 않았다.

## 확인과 변경

기존 `CONDITION` 키워드와 손패 사용 제한은 있었으나, `조건:` 카드 글이 실제 조건 설정으로 연결되지 않았다. 관리자는 실제 설정이 없는 경우에도 편집기에서 기본값인 5턴 조건을 보았고, 사용 실패는 유효 대상 없음 오류로만 처리됐다.

- `lib/game-engine/src/card-play-condition.ts`: 카드 글 첫머리의 `조건:` 해석과 사용 불가 설명을 공통화했다. 태그 카드 누적 사용, 전체 턴, 챔피언 체력 문구를 해석한다. 모호한 문구는 임의로 통과시키지 않는다. 모든 자연어를 자동 구현하는 기능은 아니다.
- `lib/game-engine/src/champion-quest-conditions.ts`: 카드 사용 이벤트의 태그 필터를 추가했다. 이벤트에 기록된 사용 당시 태그를 우선하고, 태그 기록이 없는 이전 이벤트만 카드 정의로 보완한다. 태그 없는 기존 조건의 판정은 유지한다.
- `artifacts/ko-game/src/game/cards/published-cards.ts`: 카드 글에서 사용 조건을 연결한다. 관리자가 명시한 조건과 기존 ‘글만 바꾸기’의 효과 보존을 우선한다. 조건 키워드를 제거한 일반 카드에 남아 있는 예전 설정만으로 제한을 되살리지 않는다.
- `game/engine/keyword-rules.ts`, `play-wrestler.ts`, `play-technique.ts`, `game/actions/types.ts`: 선수·주문 모두 비용 확정 전에 같은 조건을 검사한다. 실패는 `CARD_CONDITION_NOT_MET`와 구체적 사유로 반환한다. 직접 효과 소환은 손패 사용과 구분한다.
- `components/player-ux/policy.ts`: 화면도 같은 사유를 사용한다. 기존 합법 행동 목록을 쓰는 AI도 미충족 카드를 선택하지 않는다.
- `components/admin-card-manager.tsx`, `champion-quest-condition-editor.tsx`, `admin-editor-sections.tsx`, `artifacts/api-server/src/routes/admin.ts`: 글로 해석된 실제 조건을 편집기에 표시하고, 카드 사용 태그를 설정할 수 있다. 미설정 조건에 가짜 기본값을 표시하지 않는다. 인정되는 조건 글로 저장하는 경로를 허용한다. 모바일 편집 영역의 최소 폭을 제한해 오른쪽 잘림을 방지한다.
- `lib/rules-glossary.ts`, `components/alt-inspector-utils.ts`: 설명 팝업은 “카드에 적힌 조건이 충족되어야 손패에서 낼 수 있습니다.”로 통일한다.

위 `game/`, `components/`, `lib/rules-glossary.ts` 경로의 기준은 `artifacts/ko-game/src/`이다.

## 루카 연결

현재 관리자 원문(비활성, 버전 18)을 로컬 고정 자료로 보관했다. `reviewed-admin-content-20261216.ts`를 기존 검토 연쇄와 서버 엔진 목록에 연결했다.

- 자신이 손패에서 직접 낸 ‘헌터’ 태그 선수·주문 카드를 합산해 5장 이상이면 사용할 수 있다.
- 상대의 사용, 드로우, 효과 소환, 자동 시전은 포함하지 않는다. 반환된 같은 카드를 다시 내면 그 행동도 센다.
- 등장 시 일반 무작위에 적합한 ‘보물’ 카드 최대 3종 중 하나를 선택한다. 비활성·미공개·토큰을 후보로 풀어 주지 않는다.
- 현재 실제 카탈로그에는 이 일반 선발에 적합한 공개 보물이 없다. 후보가 없으면 선택창이 생기지 않는 것까지 검증했다. 후보 3종 선발은 공개 보물을 넣은 로컬 자료로 검증했다. 루카와 보물의 상태를 변경하지 않았다.

## 실행한 검증

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap \
  lib/game-engine/src/card-play-condition.test.ts \
  lib/game-engine/src/champion-quest-conditions.test.ts \
  artifacts/ko-game/src/game/engine/card-play-condition.test.ts \
  artifacts/ko-game/src/game/engine/new-keywords.test.ts \
  artifacts/ko-game/src/components/player-ux/policy.test.ts \
  artifacts/ko-game/src/lib/rules-glossary.test.ts
pnpm exec tsc --build
pnpm --filter @workspace/ko-game exec tsc --noEmit -p .
pnpm --filter @workspace/api-server exec tsc --noEmit -p .
pnpm --filter @workspace/ko-game build
pnpm --filter @workspace/api-server build
```

- 테스트 41개 통과, 실패·건너뜀 0. 조건 실패 시 상태·손패·골드·이벤트 보존, 다섯 번째 카드 사용 직후 해금, AI 합법 행동, JSON 복원, 대상 최종 확정 시 재검사, 복합 조건, 효과 소환, 선발 후 손패 추가를 포함한다.
- 라이브러리·화면·서버 타입 검사와 두 빌드 통과. 화면 빌드에는 큰 번들 경고가 남는다.
- 실제 관리자 편집 컴포넌트와 카드 설명 팝업을 로컬 브라우저에서 검사했다. GET 응답만 고정 자료로 대체했으며 저장 요청은 하지 않았다. 390×844/DPR2/터치와 1440×900에서 조건·태그·횟수 표시, 태그 입력 변경, 팝업 열기·닫기, 가로 넘침·입력 영역의 화면 이탈 없음, 브라우저 실행 오류 0을 확인하고 스크린샷을 직접 검토했다.
- 실제 카탈로그 235개를 수정 전후 효과·키워드·사용 조건으로 변환해 대조했다. 루카 1개만 의도대로 변경됐으며 비활성 상태는 유지된다. 다른 234개는 동일하다.

검증 로그·브라우저 결과·화면: `/workspace/outputs/card-play-condition/`.

## 미검증과 후속

- 운영 배포, 실제 운영 경기, 관리자 저장 HTTP 요청은 실행하지 않았다. 공유 엔진의 실제 행동 처리와 로컬 편집 화면을 검증했다.
- 새 조건 문구는 위 해석 범위와 기존 구조화 편집기로 설정할 수 있다. 새로운 종류의 복잡한 규칙은 카드 글 확인 후 별도 구현이 필요하다.
- 공개 보물 후보가 없는 현재 데이터 상태는 남아 있다. 사용자 승인 없이 카드 활성화나 운영 데이터 변경으로 해결하지 않았다.
