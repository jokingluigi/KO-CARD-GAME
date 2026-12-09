# 컬렉션·덱 편집 효과 글 검색 — 2026-12-09

기준: `d16a6ae261a76a5f8d6c54cf238d2319fcbeabd1`. 운영 배포·운영 데이터 변경 없음.

## 원인과 변경

컬렉션 카드 목록, 제작하기 목록, 덱 편집의 카드 목록이 모두 `card.name`만 검사했다. 각 화면에서 이미 받은 `card.text`도 검색하는 공통 함수를 사용하도록 바꿨다. 카드 이름 또는 효과 글 중 한 곳에 검색어가 있으면 결과에 포함된다.

- 예: 이름에 '회복'이 없어도 효과 글에 '체력을 회복합니다'가 있으면 '회복' 검색에 나온다.
- 이름 부분 검색, 영문 대소문자 무시, 앞뒤 공백 제거, 검색어 지우기는 유지한다.
- 기존 종류·비용·등급·태그·키워드·보유 여부·즐겨찾기 필터, 정렬, 토큰·공개 상태 제한은 수정하지 않았다.
- `effectConfig.effectText`에 남은 과거 효과나 로어 등 다른 자료를 검색 결과에 섞지 않는다. 효과 해석·규칙·카드 데이터는 수정하지 않는다.
- 검색창 안내는 '이름 · 효과 검색', 접근성 이름은 '카드 이름 또는 효과 검색'으로 통일했다.
- 검색 때문에 새로운 서버 요청이나 이미지 재다운로드를 추가하지 않는다. 검색어 정리는 목록 계산마다 한 번만 실행한다.

## 파일

| 경로 | 내용 |
|---|---|
| `artifacts/ko-game/src/lib/card-search.ts` | 이름·효과 글 공통 검색 |
| `artifacts/ko-game/src/lib/card-search.test.ts` | 검색 동작 검사 5개 |
| `artifacts/ko-game/src/pages/collection.tsx` | 카드/제작 목록에 적용, 검색 안내 수정 |
| `artifacts/ko-game/src/pages/decks.tsx` | 덱 편집 목록에 적용, 검색 안내 수정 |
| `docs/qa/20261209-card-effect-search/check-browser.mjs` | 실제 화면 검색·필터 회귀 검사 |

## 검증

- `node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap artifacts/ko-game/src/lib/card-search.test.ts`: **5/5 통과**.
- `node_modules/.bin/tsc --build`: 통과.
- `node_modules/.bin/tsc -p artifacts/ko-game/tsconfig.json --noEmit`: 통과.
- `artifacts/ko-game/node_modules/.bin/vite build --config artifacts/ko-game/vite.config.ts`: 통과.
- `node docs/qa/20261209-card-effect-search/check-browser.mjs`: **4개 화면 흐름 통과**.
  - 컬렉션/덱 편집 × 390×844(터치·2배 해상도)/1440×900.
  - 이름에는 없는 회복·데미지 문구, 기존 이름 검색, 공백 검색, 없는 문구 검사.
  - 효과 검색과 카드 종류·비용·등급·보유 여부 필터를 함께 적용한 결과 검사.
  - 컬렉션 '제작하기'에서도 같은 효과 검색이 유지되는지 검사.
  - 검색 지우기 후 전체 목록 복귀, 가로 넘침 없음, 페이지 JS 오류 없음.
  - 실제 앱 컴포넌트와 테스트용 API 응답 사용. 카드·덱 저장 요청 없음. 운영 계정이나 운영 DB에 접속하지 않음.
- `git diff --check`: 통과.

로그·화면은 `/workspace/outputs/card-effect-search-20261209/`에 보관했다.
`collection-effect-390.png`, `crafting-effect-390.png`, `decks-effect-390.png` 및 PC 버전을 직접 확인했다. 그림이 없는 테스트용 카드로 검색 결과·배치를 검사한 화면이다.

## 범위 밖·미검증

- 검색어의 동의어 추론·여러 단어를 분리한 고급 검색·챔피언 탭 검색은 이번 범위가 아니다.
- 실제 운영 계정의 카드 목록과 덱 저장·프리즘 제작/분해는 실행하지 않았다. 검색은 서버 데이터와 규칙을 변경하지 않는 화면 필터다.
- 과거 QA 스크립트 일부는 이전 검색창 이름('카드 이름 검색')을 사용한다. 이번 UI 검사는 새 접근성 이름/공통 테스트 식별자를 사용했다. 과거 전체 QA를 재실행한 것은 아니다.
