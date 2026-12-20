# Claude 인계: 스타킬러 공포 등장 + 연출 잔렉 줄이기 (2026-12-21)

- 브랜치 `claude/starkiller-horror-20261220` (운영 `e7b81b9b` 기준), 운영 배포 안 함(대표님 승인 대기)
- 커밋: `0e73b47c`(스타킬러 공포 등장), `72b983c7`(잔렉: fxRoot), `948539f7`(검은 카드 제거)

## 바뀐 것
- `lib/fx-root.ts`(새 파일): 연출 조각을 붙이는 `display: contents` 공통 자리. body 바로 아래에 붙였다 떼면 형제 선택자 때문에 게임 화면 전체 스타일을 다시 계산하던 문제.
  - `document.body.appendChild` / `createPortal(..., document.body)`를 쓰던 일시적 연출 층을 `fxRoot()`로 바꿈. 대상: signature-fx, battle-juice, battle-moments, battle-event-fx, impact-burst, hit-feel(4), card-arrival, fx-particles, visual-polish, spell-dissolve, champion-life, physical-feedback, reward-burst, haptics, 드래그 유령 카드, 대사·전장·피니셔 연출 포털 등.
  - 계속 떠 있는 층(턴 시계, 말풍선 층, 감정표현 메뉴, 관리자 화면)은 그대로 둠.
- `signature-fx/legends2.ts`: 스타킬러 등장(어둠, 깜빡임, 심장 소리, 발소리, 붉은 두 눈, 사슬, 발톱 자국). `hideUntilLand`, `pre` 설정과 `stalk` 움직임 추가.
- `signature-fx/cards.ts`, `index.ts`: `preShort`. 효과로 소환된 짧은 판에서도 pre를 실행함.
- `cinematic-layer.tsx`: 고유 연출이 있는 카드의 CARD_REVEALED는 '공개 판'을 띄우지 않음. 움직임 줄이기 설정이면 판을 그대로 보여 줌.
- 새 그림: `eyes-crimson`, `claw-crimson`(build-signature-vfx.py 6차).

## 검증
- tsc 통과. components·signature-fx·lib·player-ux·tutorial 테스트 623개 통과.
- 실험실(dev 모드)에서 스타킬러 6.5초를 측정함.
  - 스타일 재계산: 1232ms → 약 800ms
  - 20ms가 넘는 재계산: 12번 → 4번
  - 40ms가 넘는 프레임: 22개 → 18개
- 다른 연출(헌터 에델바이스, 대폭주 피니셔, 튜토리얼 표시)이 정상으로 보이는 것을 녹화로 확인함.

## 확인 못 함
- 실제 휴대폰 GPU에서의 체감 차이. 실험실은 소프트웨어 그리기라 숫자가 실제와 다름.

## 운영 배포 (2026-12-21 02:37 KST, 대표님 "배포해")
- 운영 `production` = `d8b91f80`(e7b81b9b에서 빨리감기). API·정적 사이트 승인 잠금 갱신, 둘 다 live, healthz revision 확인.
- 새 그림(eyes-crimson, claw-crimson) image/webp, 새 화면 파일에 fxRoot 포함 확인.
- `/api/dev/mirror` 배포 전후 비교: cards 240·champions 17·태그·틀·스킨·AI 덱·전장 모두 같음.
- 테스트 서버 `fix/champion-arena-composition` → `d8b91f80` 빨리감기 후 배포, live.
