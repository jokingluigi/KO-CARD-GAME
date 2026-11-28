# 첫인상 리뉴얼 검증 자료

운영 기준 `1012b9759d620c05403564182f0ebb9ff0818323`. 변경 브랜치 `codex/first-impression-20261128`.

- `before/`: 변경 전 실제 로컬 화면. 이 단계는 기준 커밋에서 캡처했다.
- `after/`: 수정 후 로컬 프로덕션 빌드, 폭 360/390/430/768/1440. `results.json`의 오류·쓰기 요청 배열 모두 빈 배열.
- `comparison.html`: 5개 폭의 전후 화면 비교. 저장소/작업 공간의 상대 이미지 경로를 유지해서 연다.
- `capture/`: 원본 실습 캡처. 이 화면을 압축하거나 직사각형으로 자른 것만 제품의 `public/welcome/`에 사용했다.
- `flow/results.json`: 로컬 응답을 사용한 인증 복귀 5개 시나리오.
- `full-practice/results.json`: 390×844 및 1440×900에서 6개 실습 실제 조작 완료. 전체 완료 이벤트까지 검증.
- `telemetry-results.json`: 가상 HTTPS 오리진의 요청을 모두 로컬에서 처리. 익명 세션, 표준 UTM 5종, 이벤트 중복 억제 검증. 실제 외부로 보낸 요청 없음.
- `landscape-baseline.json`, `.png`: 운영 버전의 공개 실습에서 확인한 740×360 기존 전투 슬롯 가림. 카드 그림/손패가 슬롯 중앙의 히트 테스트를 가로챈다. 해당 운영 페이지의 API 요청은 모두 로컬 응답으로 처리했으며 쓰기를 전달하지 않았다.
- `tests.log`: 관련 테스트 34개 통과.
- `frontend-build.log`, `api-build.log`: 두 빌드 통과. 화면 빌드의 기존 tooltip/dropdown sourcemap 보고 경고는 실패가 아니다.

## 재실행

기존 설치 의존성을 사용한다. 운영 DB나 운영 계정은 필요 없다. `prepare-fixtures.py`는 공개 카드 그림 6개만 읽는다.

```sh
python3 docs/qa/20261128-first-impression/prepare-fixtures.py
node node_modules/typescript/bin/tsc --build
node node_modules/typescript/bin/tsc -p artifacts/ko-game/tsconfig.json --noEmit
node node_modules/typescript/bin/tsc -p artifacts/api-server/tsconfig.json --noEmit
node artifacts/ko-game/node_modules/vite/bin/vite.js build --config artifacts/ko-game/vite.config.ts
node artifacts/api-server/build.mjs
```

별도 터미널에서 로컬 프로덕션 미리보기:

```sh
PORT=5189 BASE_PATH=/ node artifacts/ko-game/node_modules/vite/bin/vite.js preview --config artifacts/ko-game/vite.config.ts --host 127.0.0.1
```

브라우저 검증:

```sh
KO_LANDING_ORIGIN=http://127.0.0.1:5189 node docs/qa/20261128-first-impression/browser.mjs after
KO_LANDING_ORIGIN=http://127.0.0.1:5189 node docs/qa/20261128-first-impression/auth-flow.mjs
node docs/qa/20261128-first-impression/telemetry-browser.mjs
KO_LANDING_ORIGIN=http://127.0.0.1:5189 KO_TUTORIAL_GUEST_FALLBACK=1 KO_TUTORIAL_LIVE_FIXTURES=1 KO_TUTORIAL_OUT=qa-results/first-impression-practice node docs/qa/20261128-first-impression/full-practice.mjs
```

단위 테스트:

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-isolation=none \
  artifacts/ko-game/src/lib/visitor-journey.test.ts \
  artifacts/api-server/src/lib/visitor-events.test.ts \
  artifacts/ko-game/src/lib/auth-client.test.ts \
  artifacts/ko-game/src/lib/entry-state.test.ts \
  artifacts/ko-game/src/lib/launch-deck.test.ts \
  artifacts/ko-game/src/components/tutorial/lesson-engine.test.ts
```

`black-gold-playwright.mjs`는 이 환경에 설치된 Playwright 및 `/usr/bin/chromium`을 사용한다. 다른 환경에서는 해당 헬퍼가 제공하는 `KO_QA_BOARD_BASE_PLAYWRIGHT`, `KO_QA_CHROMIUM_EXECUTABLE`을 지정한다. 로그인/가입의 정상 응답은 모킹하며 실제 사용자를 만들지 않는다. 전체 전투의 가로 회전·드래그 검증과 실계정 AI 경기 완주는 이 모음의 합격 범위가 아니다.
