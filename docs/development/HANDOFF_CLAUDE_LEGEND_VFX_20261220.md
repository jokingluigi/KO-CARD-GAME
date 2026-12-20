# Claude 인계: 레전더리·챔피언 고유 연출 20종 (2026-12-20)

- 브랜치: `claude/legend-vfx-20261220` (운영 `5896a2c8` 기준, 운영 배포 안 함)
- 작업 커밋: `15776b41`(연출 20종), 피니셔 겹침·빈 그림 수정 커밋은 아래 참고
- 확인 환경: 공통 개발 환경(`preview.sh start --operator claude`, 운영 사본 live, 비활성 해제 끔), Node 24.21.0

## 바뀐 파일
- `artifacts/ko-game/src/components/signature-fx/legends2.ts` — 카드 18장 연출 설정, 수배·기절·침묵·키워드·소멸을 연출 대상으로 읽음
- `artifacts/ko-game/src/components/signature-fx/styles.ts` — 스타일 19종 추가
- `artifacts/ko-game/src/components/signature-fx/finishers.ts` — 피니셔 2종(전설의 드래곤, 프로젝트 P)
- `artifacts/ko-game/src/components/signature-fx/index.ts` — 같은 이름 '프로젝트 P'(선수/피니셔) 분리(sigOf/finOf)
- `belmort.ts`, `legends.ts` 등 — 효과음 경로를 `VENDOR('hs-mixes/…')`로 수정(기존 경로 파일 없음)
- `artifacts/ko-game/src/components/game-state-preview.tsx`
  - 고유 연출에 넘기는 사건 묶음: 손패 공개(CARD_REVEALED)부터 시작(스타킬러)
  - 기절·침묵·키워드 부여 대상도 연출에 넘김
  - 판 카드 위치 기억 방식 수정: 떠나는 순간 재지 않음 + 화면이 잠잠해지면 0.5초 뒤 다시 잼
- `scripts/build-signature-vfx.py`, `artifacts/ko-game/public/vendor/vfx/*` — 새 그림 25장(약 432KB)

## 검증
- `pnpm exec tsc --noEmit -p artifacts/ko-game` 통과
- `artifacts/ko-game/src/components/*.test.ts` 283개 통과, signature-fx 5개 통과
- 개발 환경 실험실에서 20장 모두 휴대폰 크기(390×844)로 녹화해 확인

## 미완료·발견 사항
- **가람 바르케인**: 운영 사본에서 효과 데이터가 비어 있음(effectId 없음, effectConfig `{}`, 12-20 03:14 UTC 수정분). 실험실에서 등장해도 효과가 안 나감. 콘텐츠 쪽 확인 필요(코드 변경 안 함).
- **엄청난 현상수배서 퇴장**: 엔진을 직접 부르면 정상 작동(수배·스타 킬러 올림 확인)하지만, 실험실 화면에서 처형·파멸 의식으로 파괴했을 때는 효과가 안 남음. 원인 미확인.
- 관찰자 리베라: 챔피언 고르기 창이 바로 떠서 등장 연출 뒷부분이 가려짐.
- 다이아몬드 군주 루나 합체 발동, 지휘관 예거·아르겐튬 턴 시작 발동은 따로 녹화하지 않음.

## 추가 수정 (15:5x)
- `game-state-preview.tsx`: 피니셔 주문이 소환하는 카드가 주문 카드 위로 먼저 튀어나오던 문제. 효과 연출 목록에 피니셔 주문이 있으면 그 카드만 먼저 보여 주고 나머지는 뒤에 보낸다(`finisherGeneratedPlay`).
- `card-artwork.tsx`: 150px 이상으로 크게 그리는 카드 그림은 큰 그림이 올 때까지 `?w=256` 작은 그림(손패에서 받아 둔 것)을 깔아 둔다.
- 검증: tsc 통과, components·signature-fx 테스트 288개 통과, 실험실에서 전설의 드래곤·프로젝트 P·대폭주 녹화 확인.

## 추가 수정 2 (`725e4614`): 크게 띄운 카드 밖 검은 네모
- `battle-board.css`: 대전 화면 카드 공통 검은 받침을 `.card-play-animation` 안의 카드에서는 끔.
- `lib/card-frame-windows.ts`: 틀 그림 바깥이 불투명한 검정이면 `opaqueOuter`(테두리 선 위치)를 알려 주고, `frameWithTransparentExterior()`로 가장자리에서 이어진 검정만 투명하게 만든 사본(틀마다 한 번, 최대 768px)을 만든다.
- `card-renderer.tsx`: 사본이 준비되면 틀 그림을 사본으로 바꾸고, 카드 그림은 테두리 선 +1.2% 안쪽까지만 보이게 자른다. 이미 만든 사본·틀 측정값은 카드가 새로 나타날 때 바로 쓴다.
- 영향 범위: 관리자가 올린 틀(frameUrl)을 쓰는 모든 카드 표시(손패·판·컬렉션 등). 바깥이 원래 투명한 틀은 변화 없음.
- 검증: 휴대폰·PC에서 전설의 드래곤·대폭주 확인, tsc 통과, components·signature-fx·lib 테스트 590개 통과.
- 컬렉션 화면(휴대폰) 눈으로 확인: 이상 없음. 덱 편집 화면은 확인 못 함.

## 추가 수정 3: 등장 음악 끊김
- `pages/home.tsx`: 배경음악이 없는 경기(gameState.bgmId가 목록에 없음)에서 카드를 낼 때마다 `audioManager.stopBgm()`이 불려 레전더리 등장 음악이 약 1초 만에 끊겼다. `stopMatchBgm()`(바탕 음악만 끔)으로 바꿈.
- `audio/audio-manager.ts`: `stopMatchBgm()` 추가. 테스트 1개 추가(audio-manager 35개 통과).
- 확인: 실험실에서 소리까지 녹음(게임 안 Web Audio·<audio> 출력을 한 곳으로 모아 녹음)해 등장 음악이 10초 이어지는 것 확인.
- 확인 못 함: 운영 경기에서 실제로 배경음악이 비는 경우가 얼마나 있는지.

## 운영 배포 (2026-12-20 22:47 KST, 대표님 "배포해")
- 운영 `production` = `e9052f15`(5896a2c8에서 빨리감기). API·정적 사이트 승인 잠금 값 갱신, 둘 다 live, healthz revision 확인.
- 운영은 점검 모드라 공개 `/api/cards`·`/api/champions`가 503 → 대신 `/api/dev/mirror`·`/api/dev/catalog`로 배포 전후 비교: cards 240·champions 17·태그·틀·스킨·AI 덱·전장 모두 같음.
- 새 그림(image/webp)·manifest·효과음(audio/x-wav)·새 JS(stopMatchBgm 등) 실제 응답 확인.
- 테스트 서버 `ko-sprite-preview`: `fix/champion-arena-composition`을 `e9052f15`로 빨리감기 후 배포, live.
- Codex 브랜치 `codex/dev-sync-release-20261219`는 건드리지 않음(아직 5896a2c8).
