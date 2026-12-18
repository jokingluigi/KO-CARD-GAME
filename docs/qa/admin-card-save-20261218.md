# 관리자 카드 글 저장 누락과 추가 순 정렬 개선

## 확인한 상태

- 작업 기준: `74dfd58f`, 운영 화면·API 기준: `3cbf0da9eca01609b818507ade7a7a8a3bc22b29`.
- 운영 화면과 API가 서로 다른 리비전을 사용하는 현상은 확인되지 않았다.
- 추가 순 정렬 구현은 운영 기준 코드에도 존재했다. `필터 더보기` 안에 숨겨져 있었다.
- 실제 카드 편집 컴포넌트에서 효과가 달라지는 글을 입력하고 즉시 다른 관리 화면으로 이동하면 PATCH 요청이 0건이고, 다시 열면 기존 글이 나타났다. 모바일과 PC에서 모두 재현했다.

## 원인과 수정

| 파일 | 수정 내용 |
| --- | --- |
| `artifacts/ko-game/src/components/admin-card-studio.tsx` | 효과 확인에 앞서 글을 저장. 카드 전환·상세 편집·테스트 진입은 대기 중 저장을 마친 뒤 진행. 요청을 순서대로 보내고 늦은 응답이 최신 입력을 지우지 않도록 처리. 저장 오류 표시·재시도·다시 열기 복구 제공. 정렬을 접힌 필터 밖으로 이동하고 선택을 브라우저에 보관. |
| `artifacts/ko-game/src/lib/admin-card-autosave.ts` | 기존 실제 효과를 유지하는 저장 자료 준비와 미저장 입력 보관·복구 공통 함수. 입력한 항목만 보관하며 인증 정보·업로드 토큰은 제외. 이전 응답은 이후 입력의 보관 자료를 지우지 않음. |
| `artifacts/ko-game/src/components/admin-card-studio.css` | 항상 표시되는 정렬 선택란 스타일. |
| `artifacts/ko-game/src/lib/admin-navigation.ts` | 글 자동 저장과 효과 적용이 별도임을 안내. |
| `artifacts/ko-game/src/lib/admin-card-autosave.test.ts` | 효과 유지·연속 수정·보관 자료·저장 공간 오류·부분 복구 회귀 검사. |

기존에는 글에서 추론한 효과가 달라지면 저장 자체를 멈추고 확인창만 띄웠다. 편집 화면을 벗어나면 확인 상태가 사라져 글도 저장되지 않았다. 수정 후 글은 저장되고 실제 효과 변경은 기존 선택 절차로 별도 확인한다.

리브처럼 최신 검토 구현이 오래된 `effectText`보다 우선하는 카드도 있다. 오래된 문자열을 무조건 보존하면 실제 효과를 되돌릴 수 있어, 변환된 현재 효과와 비교해 같은 결과를 내는 기준 글을 보존한다.

서버에 새 버전이 있는 상태로 보관 자료를 다시 열면 자동으로 덮어쓰지 않는다. 관리자가 확인하고 불러오면 직접 고친 항목만 합친다. 모든 동시 편집을 차단하는 서버 잠금을 추가한 것은 아니다.

## 실행한 검증

- 회귀 검사:
  ```sh
  node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap artifacts/ko-game/src/lib/admin-card-autosave.test.ts artifacts/ko-game/src/lib/admin-creation-sort.test.ts artifacts/ko-game/src/lib/card-effect-summary.test.ts
  ```
  8개 통과, 실패 0개.
- `pnpm exec tsc --build` 통과.
- `pnpm --filter @workspace/ko-game exec tsc --noEmit -p .` 통과.
- `pnpm --filter @workspace/api-server exec tsc --noEmit -p .` 통과.
- 화면·API 빌드 통과. 화면 빌드의 큰 청크 경고는 남아 있다.
- Playwright: 실제 `AdminLayout`·`AdminCardStudio`·상세 `AdminCardManager`를 사용하고, 저장 API는 메모리 응답으로 대체했다. 운영 데이터에 쓰지 않았다.
- 390×844, DPR 2, 터치와 1440×900에서 다음 모두 통과:
  - 글 입력 직후 다른 화면 이동 후 재열기: 입력 유지, 기존 효과 기준 유지.
  - 상세 편집 왕복: 방금 입력한 글 표시.
  - 저장 응답 1초 지연 중 추가 입력: 마지막 입력 유지, 동시 PATCH 최대 1건.
  - 저장 500 오류 후 새로고침·재열기·재시도: 미저장 글 복구·저장.
  - 외부 버전 변경 후 재열기: 서버 글을 우선 표시하고 보관 글 불러오기를 별도 제공.
  - 최근/먼저 추가 순의 실제 생성 시각 정렬 및 새로고침 후 선택 유지.
  - 브라우저 실행 예외 0건.
- 실제 관리자 스타일을 적용한 최종 모바일·PC 스크린샷을 직접 확인했다. 정렬란과 저장 상태·효과 확인 영역의 겹침·잘림은 확인되지 않았다.

검사 출력과 최종 화면: `/workspace/outputs/admin-card-save-20261218/`

- `tests.tap`, `browser-results.json`, `frontend-build.log`, `api-build.log`
- `sort-390.png`, `sort-1440.png`, `saved-390.png`, `saved-1440.png`

## 범위와 한계

- 게임 규칙·카드 효과 구현·운영 카드 데이터는 이번 수정에서 변경하지 않았다.
- 운영 관리자 저장 API를 사용한 쓰기 검증과 실제 배포는 하지 않았다.
- 브라우저 종료 시 네트워크 전송 성공을 보장하지 않는다. 미저장 입력은 브라우저 저장 공간이 허용되는 경우 복구할 수 있다. 브라우저 데이터 삭제·저장 공간 차단·다른 기기에는 이 복구가 적용되지 않는다.
- 상세 편집의 기존 수동 저장 방식은 유지한다. 이번 자동 저장 수정의 대상은 카드 기본 편집 화면이다.
