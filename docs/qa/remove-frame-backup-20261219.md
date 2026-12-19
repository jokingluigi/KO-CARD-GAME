# 예비 카드 프레임 제거 — 2026-12-19

사용자 요청: 예비 프레임을 없애고 관리자 등록 프레임만 사용한다. 운영 배포·운영 데이터 변경은 하지 않았다.

## 변경

- `artifacts/ko-game/src/components/card-renderer.tsx`: 등급별 예비 이미지 선택 경로와 예전 좌표를 제거했다. 등록 이미지의 픽셀 좌표를 읽지 못해도 그 이미지를 유지한다. 로딩 중·오류 시에도 이름·효과·수치는 안전 영역에 표시한다.
- `artifacts/ko-game/src/lib/card-frame-source.ts`: 이미지 요청 실패 시 같은 등록 이미지에 한해 최대 2회 재시도한다. 다른 그림으로 교체하지 않는다.
- `artifacts/ko-game/src/lib/card-frame-source.test.ts`: 같은 이미지 재시도 주소와 기존 주소 정규화 검증.
- `artifacts/ko-game/src/lib/card-frames-client.ts`: 예비 이미지가 존재한다고 설명하던 주석을 수정했다.
- `artifacts/ko-game/public/assets/card-frame-{normal,legendary,champion}.webp`: 예비 파일 3개 삭제.
- `docs/qa/card-rules-layout-20261219.mjs`: 등록 이미지 유지·오류·복구·느린 로딩 검사 추가.

등록 설정이 없거나 재시도가 모두 실패하면 장식 프레임 없이 카드 정보를 표시한다. 등록 이미지·자르기 설정과 정상 로딩 시의 디자인은 보존했다. 카드 규칙과 데이터는 수정하지 않았다.

## 검증

- 프레임 주소·지속 문구·공격력 0/침묵 관련 테스트: **87개 통과, 실패 0개**.
- `pnpm exec tsc --build`: 통과.
- `pnpm --filter @workspace/ko-game exec tsc --noEmit -p .`: 통과.
- `pnpm --filter @workspace/ko-game build`: 통과. 기존 큰 청크 경고 존재.
- `node --check docs/qa/card-rules-layout-20261219.mjs`: 통과.
- Chromium 실제 컬렉션 상세창: 정상, 픽셀 판독 불가, 이미지 요청 실패, 재시도 복구, 등록 설정 없음, 느린 로딩의 6가지 조건 × 4장 × 모바일 390×844(DPR 2·터치)/PC 1440×900 = **48개 통과**. 마지막 로딩 중 정보 표시 수정 후 느린 로딩·설정 없음 조건을 검증했다.
- 예비 이미지 요청 0회. 최종 빌드에도 삭제한 이미지 파일이 없는지 확인했다.
- 정상 모바일·판독 불가 PC·느린 로딩 모바일 화면을 직접 열어 확인했다. 카드 본문의 터치·휠·키보드 스크롤 검사도 유지했다.

테스트 명령:

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap artifacts/ko-game/src/lib/card-frame-source.test.ts artifacts/ko-game/src/game/qa/sustain-wording-20261219.test.ts artifacts/ko-game/src/game/engine/zero-attack-silence.test.ts
SUSTAIN_QA_OUT=/workspace/outputs/remove-frame-backup-20261219/slow FRAME_MODE=slow SUSTAIN_WIDTHS=390,1440 SUSTAIN_PHASES=after NODE_USE_ENV_PROXY=1 node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs docs/qa/card-rules-layout-20261219.mjs
```

검사 결과와 화면은 `/workspace/outputs/remove-frame-backup-20261219/`에 저장했다.

- [정상 모바일](</workspace/outputs/remove-frame-backup-20261219/relative/after-도적왕 브리간다-390.png>)
- [픽셀 판독 불가에도 등록 이미지 유지](</workspace/outputs/remove-frame-backup-20261219/unreadable/after-도적왕 브리간다-1440.png>)
- [로딩 중에도 카드 정보 표시](/workspace/outputs/remove-frame-backup-20261219/slow/loading-390.png)

## 한계

계정·컬렉션 응답은 모의했으며 운영 자산은 GET으로만 읽었다. 실제 휴대폰·Safari/Firefox·운영 경기에서는 검증하지 않았다. 지속 문구 54장의 운영 저장과 배포도 하지 않았다.
