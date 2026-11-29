# 모바일 체력 숫자 가림 수정

2026-11-29. 기존 대사 수정 커밋 `e4026f6`에 이어서 작업했다. 운영 배포·운영 데이터 변경 없음.

## 원인과 재현

- 모바일 체력판 높이는 28px인데, 라벨 8px + 숫자 20px에 padding·border까지 들어갔다. 체력바는 별도 공간 없이 absolute로 아래에 겹쳤다.
- 390×844에서 숫자 행과 체력바 영역이 14px 겹쳤다. 기존 배포 기준 `696771b`를 보존한 로컬 화면에서도 같은 현상을 재현했다. 대사 수정본에만 생긴 현상은 아니다.
- 기본 배치를 고친 뒤 일반 모션으로 검사하니, 기존 숫자 확대 애니메이션도 순간적으로 라벨/체력바 영역에 들어왔다.
- 이전 대사 검사는 체력판 **바깥 영역**과 대사의 충돌만 검사해 체력판 **안쪽**의 이 문제를 놓쳤다. 이번 검사는 숫자·라벨·막대를 각각 측정한다.

## 수정

| 파일 (`artifacts/ko-game/src/components/` 아래) | 내용 |
|---|---|
| `champion-portrait-frame.tsx` | 라벨 → 숫자 → 막대 순서. 체력 숫자는 색상 반응을 사용 |
| `champion-portrait-frame.css` | 세 요소에 독립 grid 행과 간격 확보. 기본 패딩·이름 간격 정리 |
| `player-ux/player-ux.css` | 체력바를 absolute 겹침에서 정상 흐름의 세 번째 행으로 변경 |
| `battle-viewport.css` | 작은 화면 체력판 42px, 이름·받침·초상화 영역 간격 조정 |
| `mobile-champion-layout.css` | 높은 우선순위로 적용되던 28px 규칙도 동일하게 수정 |
| `admin-battle-sprites.css` | 관리자 모바일 프레임 미리보기도 같은 배치 적용 |
| `presentation-motion.tsx` | 선택적 `motion="color"` 지원. 체력판에서만 사용하며 다른 숫자의 기존 기본 모션 유지 |

체력 숫자를 작게 만들지 않았다. 모바일 현재 체력 글자 20px 유지.
체력바의 피해 잔상·감소·회복 처리도 유지한다. 체력 계산·판정·카드/챔피언 데이터 변경 없음.
초상화 원본과 전투판 행 높이를 변경하지 않았고, 초상화 내부에서 아래쪽 이름/체력판 공간을 확보했다.

## 화면

| 조건 | 수정 전 | 수정 후 |
|---|---|---|
| 모바일 초상화 확대 | [보기](before/portrait-390x844.png) | [보기](after/portrait-390x844.png) |
| 모바일 전체 화면 | [보기](before/board-390x844.png) | [보기](after/board-390x844.png) |
| PC 초상화 | [보기](before/portrait-1440x900.png) | [보기](after/portrait-1440x900.png) |

운영 코드를 로컬 QA 상태로 재현한 화면이다. 기존 실제 자산과 QA fixture를 사용했으며 운영 경기를 조작하지 않았다.

## 검증

- `node docs/qa/20261129-mobile-health/browser.mjs after`: **6개 화면 통과**.
  - 360×740, 390×844, 430×932, 768×1024, 844×390, 1440×900.
  - 양쪽 챔피언, 체력 25/25·4/25·0/25·12.5/25·125/150.
  - 라벨/숫자/막대가 체력판 안에 있고, 숫자-막대와 이름-체력판이 겹치지 않음.
  - 같은 화면에서 가로/세로 전환, 양쪽 일반 대사와 카드/주요 UI 충돌 없음.
  - [결과](after/results.json).
- `node docs/qa/20261129-mobile-health/motion.mjs after`: **3개 화면 통과**.
  - 실제 `MotionNumber`와 `HealthTrack`에 25→4→12→25 변화 적용.
  - 390px 세로, 844px 가로, 1440px PC에서 각 변화 36프레임씩 측정. 숫자-라벨/막대 겹침 **0프레임**.
  - [결과](after/motion.json). 모션 감소를 끈 상태에서 검사했다.
- `node docs/qa/20261129-mobile-health/admin-preview.mjs`: **390px/1440px에서 MOBILE·PC 프레임 4조합 통과**.
  - 실제 `ChampionPortraitFrame`과 관리자 CSS를 로컬 렌더링했다. 관리자 로그인이나 데이터 저장은 수행하지 않았다.
  - [결과](admin-preview/results.json).
- `node docs/qa/20261129-mobile-health/dialogue-regression.mjs`: **대사 화면 7조건 통과**.
  - 1.3배 대사 글자, 양쪽 화자, 긴 문장/이름, 회전 포함. [결과](dialogue/results.json).
- 기존 관련 대사·승패·스프라이트·이벤트 테스트 **104/104 통과**. [로그](tests.log)
- `node node_modules/typescript/bin/tsc --build` 및 프런트 `tsc --noEmit`: 통과.
- Vite 프런트 build: 통과. [로그](build.log)
- `git diff --check`: 통과.

물리적인 모바일 기기와 Safari는 미검증이다. 모바일은 Chromium 터치/화면 에뮬레이션으로 검사했다.
운영 사이트에는 아직 적용하지 않았다.
