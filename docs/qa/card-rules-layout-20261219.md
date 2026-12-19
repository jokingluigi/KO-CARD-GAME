# 카드 설명과 일러스트 겹침 수정 — 2026-12-19

## 확인한 원인과 앞선 보고 정정

앞선 지속 문구 작업에서 보여 준 겹침 화면은 로컬 미리보기였다. 미리보기용 자료가 등록 프레임을 운영 사이트의 **절대 주소**로 공급했다. 현재 운영 API가 공급하는 프레임 주소는 **상대 주소**다.

프레임의 빈 영역을 읽는 `frameWindowsFromImage()`는 다른 출처의 이미지 픽셀에 접근할 수 없으면 `null`을 반환한다. 기존 화면은 이때 등록 프레임 이미지는 계속 표시하면서 **다른 기본 프레임의 좌표**를 사용했다. 예를 들어 레전더리 기본 좌표의 설명 시작점은 원본 높이의 64%이고, 현재 등록 프레임의 설명 칸은 약 72%에서 시작한다. 그래서 미리보기의 글이 그림 쪽으로 올라왔다.

운영과 동일한 상대 주소를 넣은 수정 전 비교에서는 `data-frame-layout=registered`와 정상적인 설명 칸 배치를 확인했다. 따라서 앞선 보고에서 이 장면을 운영에도 있는 기존 레이아웃 문제라고 단정한 것은 부정확했다. 실제 운영 사이트에서 같은 겹침을 재현했다고 보고하지 않는다.

별도로 긴 설명을 8px까지 줄이던 설정도 확인했다. 정상 좌표를 사용한 PC 비교에서 도적왕 브리간다 10.25px, 카르자엘 10px로 줄어들었다. 이번 수정에서는 큰 상세 카드의 최소 글자 크기를 높이고 긴 설명을 끝까지 스크롤할 수 있게 했다.

## 변경 내용

| 파일 | 변경 |
|---|---|
| `artifacts/ko-game/src/lib/card-frame-source.ts` | 예전 절대 주소에 담긴 앱의 카드 프레임 업로드 경로를 현재 화면의 이미지 창구로 정리. 다른 외부 이미지·오디오·기본 자산은 유지 |
| `artifacts/ko-game/src/components/card-renderer.tsx` | 프레임 주소 정리 사용. 등록 프레임을 판독하는 동안 설명의 잘못된 좌표 노출 방지. 픽셀이나 설명 창 위치를 읽지 못하면 기본 프레임 **이미지와 좌표를 함께** 사용. 기본 레전더리로 돌아갈 때 글자 대비도 복구. 큰 설명 칸을 키보드로 읽을 수 있는 영역으로 표시 |
| `artifacts/ko-game/src/components/fitted-card-rules.tsx` | 상세 카드의 글자 크기를 8px까지 줄이던 하한을 12px로 변경. 관리자 카드의 원래 기본 크기가 더 작으면 그 기본 크기는 유지. 넘치는 전체 설명은 스크롤하고, 필요한 경우에만 스크롤 표시를 부여 |
| `artifacts/ko-game/src/retro-typography.css` | 설명 칸의 얇은 스크롤바·키보드 포커스·↕ 표시. ↕는 본문 오른쪽 여백에 배치 |
| `artifacts/ko-game/src/lib/card-frame-source.test.ts` | 주소·하위 경로·자산 종류·빈 값 검사 |
| `docs/qa/card-rules-layout-20261219.mjs` | 현재 프레임 주소·예전 절대 주소·판독 실패·기본 프레임의 실제 컬렉션 상세 UI 검사 |

프레임 이미지 자체, 캐릭터 이미지, 자르기 설정, 카드·챔피언 데이터, 전투 규칙, 전체 모바일 배치는 변경하지 않았다. 앞선 지속 문구·튜토리얼 작업도 보존했다.

## 검증

검사 자료 디렉터리: `/workspace/outputs/card-rules-layout-20261219/`.

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap \
  artifacts/ko-game/src/lib/card-frame-source.test.ts \
  artifacts/ko-game/src/game/qa/sustain-wording-20261219.test.ts \
  artifacts/ko-game/src/game/engine/zero-attack-silence.test.ts

pnpm exec tsc --build
pnpm --filter @workspace/ko-game exec tsc --noEmit -p .
pnpm --filter @workspace/ko-game build
```

단위·효과 회귀 검사 **86개 통과, 실패 0** (`tests.tap`). 화면 빌드에는 기존 큰 청크 안내가 남는다. API 소스는 변경하지 않았다.

실제 화면 검사 예:

```sh
SUSTAIN_QA_OUT=/workspace/outputs/card-rules-layout-20261219/final-absolute \
FRAME_MODE=absolute SUSTAIN_WIDTHS=390,1440 SUSTAIN_PHASES=after NODE_USE_ENV_PROXY=1 \
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs \
  docs/qa/card-rules-layout-20261219.mjs
```

`FRAME_MODE`는 `relative`, `absolute`, `unreadable`, `offline`을 지원한다. 390×844(DPR 2·터치) 및 1440×900에서 고양이·나토마토(에스페란사)·도적왕 브리간다·카르자엘을 검사한다.

- 상대 주소·절대 주소에서는 같은 등록 프레임과 검출 좌표를 사용한다.
- 다른 출처에서 픽셀을 읽지 못하도록 모의한 경우, 기본 프레임과 해당 좌표로 함께 돌아간다.
- 등록 이미지가 없는 경우에도 기본 프레임으로 표시한다.
- 설명 칸이 현재 등록 프레임의 하단 영역에 있는지, 가로 넘침이 없는지 검사한다.
- 큰 상세 카드 본문이 12px 미만으로 줄지 않는지 검사한다.
- 넘치는 설명은 ↕ 표시와 함께 모바일 터치·PC 휠로 이동하고, 키보드 End로 끝까지 읽을 수 있는지 검사한다.
- 설명 칸을 조작해도 바깥 상세창의 스크롤 위치가 유지되는지 검사한다. 키보드는 설명 칸만 이동시키고 터치·휠의 스크롤 전달도 제한한다.
- 브라우저 예외도 확인한다. 계정·컬렉션 응답은 모의하고 운영 자산은 GET으로만 읽는다.

최종 4가지 프레임 조건 × 2가지 화면 × 4장 = **32개 사례 통과**. 이 중 실제로 넘친 설명을 터치·휠·키보드로 읽은 경우는 **16개**다. 결과는 각 `final-*/browser-results.json`과 `final-summary.json`에 기록했다. 글자 맞춤 측정이 끝난 뒤 상태를 검사하며, 측정 중 취소된 작업은 스크롤 표시의 완료 상태를 먼저 확정하지 않도록 보완했다.

전후 화면:

- [문제 미리보기 — 절대 주소·기본 좌표](</workspace/outputs/sustain-text-conversion-20261219/after-도적왕 브리간다-390.png>)
- [수정 전 운영과 같은 상대 주소](</workspace/outputs/card-rules-layout-20261219/before-relative/after-도적왕 브리간다-1440.png>)
- 최종 화면과 결과 JSON은 `final-relative`, `final-absolute`, `final-unreadable`, `final-offline` 하위 폴더에 저장한다.
- [수정 후 모바일](</workspace/outputs/card-rules-layout-20261219/final-absolute/after-도적왕 브리간다-390.png>) · [수정 후 PC](</workspace/outputs/card-rules-layout-20261219/final-relative/after-카르자엘, 파괴의 천사-1440.png>)

## 후속 변경

아래와 본문의 기본 프레임 복귀 동작은 이후 사용자 요청으로 제거했다. 현재는 등록 이미지만 사용하며, 예비 파일도 삭제했다. 최신 동작과 검증은 [예비 카드 프레임 제거](remove-frame-backup-20261219.md)를 따른다. 본문의 32개 사례는 당시 구현에 대한 기록이다.

## 미검증·배포

실제 Safari/Firefox·휴대폰 단말 및 모든 사용자 등록 프레임은 검사하지 않았다. UI 조작은 Chromium과 모바일 에뮬레이션 기준이다. 등록 이미지의 픽셀 판독이 불가능한 경우에는 기본 디자인이 표시되는 제한이 있다.

운영 데이터 저장·운영 배포 없음. 지속 문구 54장도 아직 운영 미반영 상태를 유지한다.
