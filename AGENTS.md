# KO CARD GAME — 작업 매뉴얼 (AI 작업자용)

이 파일은 이 저장소에서 일하는 AI(Codex/GPT 등)가 **작업 전에 반드시 끝까지 읽는** 기준서다.
Claude가 실제로 일해 온 방식(품질 기준·절차·금지사항)을 그대로 적었다. 애매하면 이 문서가 우선이다.
예전 인수인계 메모는 `docs/CODEX_HANDOFF.md`(Draft 2.0 시기)에 있다. 충돌하면 이 문서를 따른다.

---

## 0. 사용자(대표님)와 말하는 법

- 사용자는 **1인 개발자**이고 스스로 "컴맹"이라고 한다. 호칭은 **"대표님"**.
- **항상 한국어**로 말한다. 중간 메모·진행 설명도 영어로 쓰지 않는다. (코드 주석도 가능하면 한국어)
- 설명은 **짧게 대충이 아니라, 상세하지만 쉽게**. 전문용어는 풀어서 쓴다.
  - 나쁨: "API에 GET 엔드포인트 추가, env var로 bearer auth"
  - 좋음: "서버에 '읽기만 되는 창구'를 하나 만들었어요. 비밀 열쇠가 있어야만 열리고, 열쇠는 Render 서버 설정에만 저장돼 있어요."
- **허락을 묻지 말고 판단해서 바로 진행**한다. 단, 아래 '절대 규칙'에 걸리는 것만 예외.
- 사용자가 "ㄱㄷ"라고 하면 즉시 멈춘다. 작업 중 끼어드는 말은 방향 수정이니 바로 반영한다.
- 상품 화면 문구에 고양이 말투("~냥")를 쓰지 않는다.

### 보고 형식 (작업을 마칠 때)
1. 한 줄 결론 ("~했어요. 아직 실제 게임에는 안 올렸어요." / "배포 끝났어요.")
2. **바뀐 것** — 플레이어 눈에 보이는 말로
3. **그대로 둔 것** — 일부러 안 건드린 것
4. **확인한 것** — 실제로 한 검사만. 안 한 건 "확인 못 함"이라고 정직하게
5. **대표님이 하실 일** — 관리자 화면에서 눌러야 할 것 등
6. 다음 단계 한 줄 ("배포하려면 '배포해'라고 해 주세요.")

화면을 바꿨으면 **스크린샷(폰 390×844, 필요하면 PC)** 을, 연출을 바꿨으면 **짧은 영상**을 함께 보여 준다.
배포하지 않았는데 "올렸다"고 말하지 않는다. 검사하지 않은 걸 "확인했다"고 말하지 않는다.

---

## 1. 절대 규칙 (어기면 안 됨)

1. **배포는 사용자가 "배포해"라고 할 때만.** 그 전엔 커밋까지만 한다.
2. **배포할 때 카드·챔피언 정보가 절대 바뀌면 안 된다.** (사용자가 가장 강조한 규칙) → §5의 스냅샷 비교를 매번 한다.
3. 운영 DB를 직접 바꾸지 않는다. 운영 데이터 변경은 사용자가 **명시적으로 요청한 그 건만**, 관리자 화면/관리자 API로 한다.
4. 결제 설정·유료 전환·인프라 생성은 별도 명시 요청 없이 하지 않는다.
5. **폐기된 예전 VFX와 Tower 모드를 복원하지 않는다.** (새 연출은 §7의 새 엔진으로 만든다)
6. 비밀키·환경변수 파일·DB 덤프·node_modules를 커밋/공유하지 않는다. 비밀값을 코드·로그·문서·채팅에 적지 않는다.
7. 다른 작업자(Claude/Codex)의 커밋을 덮어쓰지 않는다. **force push 금지.** 항상 `origin/production` 위로 rebase.
8. 코드·로그·보고서에 비밀번호나 개인정보를 남기지 않는다. 테스트용 관리자 계정은 그 세션에서만 쓰고 저장하지 않는다.
9. 운영 서버는 기본적으로 **읽기(GET)만**. 쓰기는 3번 조건일 때만.

---

## 2. 일하는 순서 (Claude 방식)

1. **현재 상태부터 확인**: `git fetch` → `git log origin/production -5` → `git status`. 남의 변경이 있으면 보존.
2. **원인을 코드에서 찾는다**: 추측으로 고치지 않는다. 관련 파일을 grep으로 찾고, 실제 흐름(서버 → 엔진 → 화면)을 따라가서 원인을 한 줄로 말할 수 있을 때 고친다.
3. **가장 좁고 확실한 수정**: 공통 함수 한 곳을 고쳐 전체가 맞게 되는 방법을 우선. 같은 수정을 여러 곳에 복붙하지 않는다.
4. **검사 추가**: 바뀐 동작을 확인하는 테스트를 같이 만든다(§4). 기존 테스트가 "예전 규칙"을 기대하면, 사용자가 규칙을 바꾼 경우에만 기대값을 고치고 커밋 메시지/주석에 이유를 적는다.
5. **화면 확인**: UI/연출 변경은 Playwright로 폰(390×844, deviceScaleFactor 2, isMobile/hasTouch)과 PC(1440×900) 스크린샷을 찍어 **직접 눈으로** 본다. 겹침·잘림·빈칸을 찾는다.
6. **커밋**: 한국어 커밋 메시지, 무엇을 왜 바꿨는지. 작은 단위로.
7. **보고**: §0 형식.

품질 기준: "돌아가게만"이 아니라 **하스스톤 수준의 편의성·완성도**. 폰에서 먼저 확인한다(플레이어 대부분이 폰).

---

## 3. 저장소 지도

- pnpm 모노레포. 배포 브랜치는 **`production`** (Render가 이 브랜치를 본다).
- `artifacts/ko-game/` — 게임 화면(React + Vite)
  - `src/game/` — 게임 엔진(카드·효과·턴·전투). 서버와 **같은 코드**를 공유한다.
    - `game/effects/effect-engine.ts` — 효과 실행의 중심
    - `game/engine/balance-effects.ts` — 특수 효과(balance operation) 모음
    - `game/cards/published-cards.ts` — DB 카드 기록 → 게임 카드 정의 변환
    - `game/cards/reviewed-admin-content-YYYYMMDD.ts` — 관리자 카드 글에 맞춘 효과 구현(§6)
    - `game/champions/published-champions.ts`, `balance-content-YYYYMMDD.ts` — 챔피언 능력
  - `src/components/` — 화면. 대전 화면은 `game-state-preview.tsx`, 연출 큐는 `presentation-feedback*.ts(x)`
  - `src/components/tutorial/` — 튜토리얼(8개 실습, 고정 실습 카드)
  - `public/vendor/` — 효과음·이펙트 그림(전부 CC0, 각 폴더에 LICENSE/README)
- `artifacts/api-server/` — 게임 서버(Express). `src/routes/`, `src/lib/structured-effects.ts`(카드 글 분석기)
- `lib/game-engine/` — 엔진을 서버용으로 묶는 패키지. **ko-game의 게임 파일을 새로 만들어 서버가 import하면 `lib/game-engine/tsconfig.json`의 files 목록에 추가해야 한다.**
- `lib/db/` — DB 스키마(drizzle)

---

## 4. 개발 환경·명령

운영과 같은 콘텐츠로 실제 화면·흐름을 검수할 때는 `docs/development/SHARED_DEV_ENVIRONMENT_20261219.md`의 공통 환경을 쓴다. 각자 체크아웃에서 `bash scripts/dev/preview.sh start --operator codex` 또는 `--operator claude`를 실행한다. 비공개·비활성은 테스트 전용 해제로 확인하고, 상태 제한·무작위 풀 회귀 검사는 `KO_PREVIEW_UNLOCK_HIDDEN=0`으로 한다. 모의 데이터 검사는 보조 수단이며 운영과 같은 화면이라고 보고하지 않는다.

```sh
pnpm install --frozen-lockfile
pnpm exec tsc --build                                   # 라이브러리/엔진 타입 검사(필수)
(cd artifacts/ko-game && pnpm exec tsc --noEmit -p .)   # 화면 타입 검사
(cd artifacts/api-server && pnpm exec tsc --noEmit -p .)
pnpm --filter @workspace/api-server build
pnpm --filter @workspace/ko-game build
```

테스트 실행(로더 경로 고정):
```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-reporter=tap <테스트 파일들>
```

- 전체 테스트에는 **원래부터 실패하던 테스트가 수십 개** 있다(DB·HTTP·예전 규칙). "실패 0"을 목표로 하지 말고,
  **고치기 전/후 실패 목록을 비교**해서 **새로 생긴 실패가 없는지**를 본다:
  ```sh
  # 후: ... | grep -E "^\s*not ok" | sed -E 's/^\s*not ok [0-9]+ - //' | sort -u > after.txt
  git stash -u -- <바꾼 폴더>   # 전 상태로 같은 테스트 → before.txt
  git stash pop
  comm -13 before.txt after.txt   # 비어 있어야 함
  ```
- `@workspace/db`를 import하는 파일은 DB 없이 테스트가 안 된다 → 판단 로직은 DB 없는 별도 파일로 빼서 테스트한다.
- JSON 고정 자료는 `import x from '*.json'` 대신 `JSON.parse(readFileSync(new URL(..., import.meta.url)))`.
- 로컬 실행: API는 8080(`ENABLE_TEST_AUTH=true`면 `POST /api/test-auth/login {role:'ADMIN'|'USER'}`), 화면은 Vite 5173.

---

## 5. 배포 절차 ("배포해"를 들었을 때만)

1. `git fetch && git rebase origin/production` → `git merge-base --is-ancestor origin/production HEAD` (빨리감기 가능 확인)
2. **배포 전 스냅샷**:
   ```sh
   R=https://ko-card-game-vr69.onrender.com
   curl -s $R/api/cards -o before-cards.json; curl -s $R/api/champions -o before-champions.json
   ```
3. `pnpm exec tsc --build` + api-server/ko-game 빌드가 통과해야 한다.
4. `git push origin HEAD:production`
5. Render **승인 잠금**: 두 서비스 모두 환경변수 `APPROVED_PRODUCTION_COMMIT` = 방금 올린 **전체 커밋 해시**로 바꾸면 배포가 시작된다.
   - API: `srv-daml9kqd0e5s73fsnjs0`, 정적 사이트: `srv-damlm4gu01pc73ao3mb0` (workspace `tea-damkofsri2ms73domipg`)
   - 승인 잠금 자체를 끄거나 우회하지 않는다.
6. `curl $R/api/healthz` 의 `revision`이 새 해시가 될 때까지 기다린다.
7. 새 정적 파일이 실제로 나오는지 확인(예: 새 이미지/소리는 `curl -sI`로 content-type이 image/audio인지. 200이어도 index.html일 수 있음).
   Render가 만든 JS/CSS 파일 이름은 로컬 빌드와 다르다 → 사이트 index에서 실제 파일명을 찾아 확인.
8. **배포 후 스냅샷**을 받아 `cmp before-cards.json after-cards.json`, 챔피언도 동일 → **둘 다 같아야 한다.** 다르면 즉시 보고.
9. **테스트 서버도 같은 커밋으로 맞춘다**: Render `ko-sprite-preview`(`srv-dbgc9lgu01pc73anufm0`, 무료). 이 서비스가 보는 브랜치(`fix/champion-arena-composition`)에 운영 커밋을 **빨리감기로만** push(`git push github HEAD:fix/champion-arena-composition`, force 금지)하고 배포를 건다.
   시작하면 운영 콘텐츠 사본을 자동으로 받아 운영과 같은 카드·챔피언·전장·AI 덱이 된다(`scripts/sprite-preview/README.md`).

---

## 6. 카드·챔피언 효과 작업

### 원칙
- 카드 효과는 관리자 화면에 적힌 **카드 글**이 기준이다. 글과 다르게 동작하면 버그.
- 공개 카드의 효과가 **의도치 않게 바뀌면 안 된다** → 작업 전/후 공개 카드 182장의 정의(abilities/keywords)를 계산해 비교하고, 바꾸려던 카드만 달라졌는지 확인.

### 효과가 정해지는 순서
1. 관리자가 저장한 `effectConfig`(구조화 효과) / `effectId`
2. `reviewed-admin-content-*.ts`의 **글 일치 구현** (카드 id + 글이 띄어쓰기 무시하고 정확히 같을 때만 적용)
3. 관리자가 글만 고치고 "효과 유지"를 고르면 `effectConfig.effectText`에 **예전 글**이 남아, 효과는 예전 글 기준으로 계산된다.
   → 새 글의 효과를 적용하려면 새 글로 일치 구현을 추가한다.
4. 글 표기만 정리할 때는 `card-text-revisions-YYYYMMDD.ts` + `reviewedWordingFor()` 연쇄(효과는 예전 글로 계산)를 쓴다.
   - 최신 정리표는 `card-text-revisions-20261217.ts`: `cardRecordToDefinition()` 맨 앞에서 '정리 전 글'로 예전과 똑같은 길을 다시 거쳐 효과를 만들고 화면 글만 바꾼다(관리자 효과 글 경로까지 보존). 대사·설명 말줄임표는 `CARD_LINE_REVISIONS_20261217`. 관리자 카드 화면의 '카드 글 통일 적용'이 둘 다 적용한다.

### 새/바뀐 카드 효과를 넣는 법 (Claude 방식)
1. 운영 데이터를 읽는다(§8). 비공개(DRAFT)·비활성(DISABLED) 카드도 포함.
2. 각 카드를 로컬에서 `cardRecordToDefinition()`으로 변환해 **abilities가 비었거나 글과 다른 카드**를 찾는다.
3. 새 날짜 파일 `reviewed-admin-content-YYYYMMDD.ts`를 만들고 `TEXTS`(id → 정확한 글)와 구현을 넣는다.
   가장 최근 연쇄(`reviewed-admin-content-20261202.ts`의 `reviewedDecember2Abilities`) 맨 앞에 연결한다.
4. 엔진에 없는 동작은 `balance-effects.ts`에 operation을 추가한다(이름은 대문자_스네이크, 주석은 한국어로 "무엇을 하는지").
5. 챔피언 능력은 `champions/balance-content-YYYYMMDD.ts` 패턴(능력 글 일치 + 관리자 효과가 비었을 때만 채움).
6. 테스트: `game/qa/fixtures/`에 해당 카드 기록을 저장하고 `game/engine/*.test.ts`에서
   `applyEffect`/`resolveTriggeredAbilities`로 **실제 결과(체력·수배·손패·소환 등)** 를 확인한다.
7. 글이 비어 있거나, 참조하는 카드/챔피언이 없거나(예: 이름으로 소환하는데 그 카드가 없음), 비활성이라 게임에 안 들어가는 경우는 **고치지 말고 사용자에게 알린다.**

### 게임 규칙·용어 (사용자가 정한 것)
- 카드 글 용어(2026-12-17 대표님 결정): 내 쪽 영역은 **내 필드·내 손패·내 묘지·내 덱·내 챔피언**(아군 필드·자신의 필드·내 손 X), 선수는 **아군 선수**, 상대는 **상대**(적·상대방 X), **HP X → 체력**, 대사 말줄임표는 **...**. 천사 카드가 임명하는 것은 **'~의 기사'**(어둠의 기사·파괴의 기사·지식의 기사, 예전 이름 '~의 사자'). '퇴장:'(퇴장 효과)·'리타이어'(쓰러짐)와 '치유'(키워드)·'회복'(동작)은 서로 다른 말이라 섞어 쓰지 않는다.
- 효과 글의 피해 표현은 **"데미지"**. '무적' = 데미지를 절대 입지 않고 파괴·리타이어도 불가.
- 키워드 **포지션**: 글에 `(L)`/`(R)`이 있으면 발동. 필드 왼쪽 두 칸(1·2) = L, 오른쪽 두 칸(3·4) = R. 시점이 없으면 등장 시 발동.
- **챔피언 고유 능력에는 이름이 없다**(화면에 표시하지 않음).
- **피니셔 준비(퀘스트 완료) 후 그림·대사·각성 표시는 바뀌지 않는다.** 음악과, 달성하는 순간 딱 한 번 하는 **피니셔 달성 대사**만 나온다(2026-12-30 대표님: 피니셔마다 다르게 `presentationLines.FINISHER_LINES`, 예전 공통 칸은 `QUEST_COMPLETE`). 컨셉이 바뀌어야 하면 챔피언 자체를 바꾼다(예: 대폭주 → '판도라(폭주)' 챔피언으로 변경).
- 개발자 계정의 컬렉션·덱 편집: **미공개(DRAFT)는 보이고, 비활성(DISABLED)만 숨긴다.**
- 하스스톤과 비슷한 메커니즘은 하스스톤 방식으로 맞춘다(동시 리타이어는 턴 주인·왼쪽 칸부터, 광역은 다 맞은 뒤 반응, 핀폴 효과는 쓰러짐 처리보다 먼저).

---

## 7. 화면·연출·소리 기준

- 색감: **블랙 메인 + 골드 하이라이트**. 번쩍이는 금 그라데이션·빛 번짐 같은 "AI 티" 나는 금색 금지.
- 연출은 **하스스톤 스타일**. 데미지는 **주황 폭발**. 빨간 피 색·카툰 느낌 금지.
- 소리: 금속성 "띵~" 울림 금지. 타격감 있는 소리. 새 소리/그림은 **CC0 등 상업 사용 가능한 오픈소스**만, 폴더에 LICENSE/출처를 남긴다.
- 렉 대책은 품질 설정을 낮추는 게 아니라 **연출 자체를 가볍게** 만든다.
  - 큰 연출 층에 `mix-blend-mode`·`filter`(blur/opacity/drop-shadow)를 쓰지 않는다(휴대폰에서 매 프레임 화면 전체를 다시 그림). transform·opacity만 움직인다.
  - 캔버스는 화면 전체가 아니라 **효과가 닿는 상자만큼만** 만든다. 같은 순간에 큰 등장 연출은 **한 번만**(`card-arrival.ts`의 겹침 방지).
- 챔피언 전투 그림은 관리자가 '내 쪽'에 정한 자르기 설정을 **양쪽에 똑같이** 쓴다(크기를 예전처럼 크게 유지).
- 이번 턴에 낸 카드(공격 불가)를 반투명·흑백으로 만들지 않는다. 공격 가능한 카드만 테두리로 구분한다.
- 전장 모드 연출: `components/battlefield-cinematic*.ts(x)` (3턴 공개·6턴 발동). 전장 효과 출처는 `battlefield:<id>`이고 전장 버튼에서 날아간다.
- 효과 연출 엔진(2026-12):
  - `components/fx-particles.ts` — 화면 캔버스 1장, 효과가 있을 때만 동작. 그림은 `public/vendor/kenney-particles/`(Kenney Particle Pack, CC0).
  - `components/effect-missile*.ts` — 데미지(불꽃)·회복(민트)·강화(호박)·약화/상태(보라)가 **출처 → 대상**으로 날아가고 닿는 순간 숫자·타격음이 나온다.
  - 효과음은 전부 `public/vendor/ko-mix/`(CC0, 출처 `manifest.json`, 만드는 법 `docs/audio/ko-mix/`). 코드는 예전 이름으로 불러도 `src/audio/external-assets.ts` 이름표가 새 파일로 바꿔 준다.
  - 모든 연출은 "움직임 줄이기" 설정과 그래픽 품질(LOW/MEDIUM/HIGH)을 존중해야 한다.
- 모바일 우선. 탭 대상은 최소 44px. 폰 세로 화면에서 글자 겹침·잘림 확인.
- **플레이어 화면 문구는 한국어.** 영어는 로고(KO CARD GAME)·상징 도장(K.O.!·WANTED·VICTORY·DEFEAT) 정도만. 카드 등급 표시는 '일반·에픽·레전더리·챔피언·토큰'.
- 플레이어 화면의 데미지 표기는 **'데미지'** (‘피해’ 쓰지 않기. 동사 '피해(피하다)'는 예외). 데미지는 받침이 없어 조사(를/가/는/와/로)는 그대로.
- 필드 카드 등급 장식: 레전더리·챔피언=금, 에픽=보라(위 모서리 꺾쇠+윗변 보석, `field-frame.css`). 액티브는 카드 위 테두리의 블랙·골드 작은 배지.
- 전장 발동 중 판 가장자리 빛: `battlefieldTone()`(봉인=파랑, 공격=붉음, 성장·회복=초록, 자원=금).
- 관리자 편집 화면은 **한 화면 안에서** 해결되게(다른 화면으로 넘어가는 구조 싫어함).
- 필드 카드 칸은 불투명 바탕을 유지한다(투명 일러스트 뒤로 판이 비치지 않게). 단 **새까만 바탕은 '검은 구멍'처럼 보여 부자연스럽다(대표님 2026-12-09)** → 카드 그림 가장자리의 검은 부분만 어두운 녹회색 조명으로 바꾼다(`field-frame.css`의 lighten 층, 가운데 캐릭터는 그대로).

연출 확인 방법: Playwright로 페이지를 열고, 필요하면 `performance.now`/`requestAnimationFrame`을 가상 시계로 바꿔 **1/30초씩 진행하며 JPEG(품질 92)로 찍은 뒤 ffmpeg로 영상**을 만들어 사용자에게 보여 준다(헤드리스는 느려서 실시간 녹화는 끊긴다).

---

## 8. 운영 데이터 읽기 (비공개·비활성 포함)

- 공개 카드: `GET https://ko-card-game-vr69.onrender.com/api/cards`, `/api/champions` (공개분만 나옴).
- 비공개·비활성까지: **`GET /api/dev/catalog`** — 읽기 전용. `Authorization: Bearer <DEV_CATALOG_READ_TOKEN>` 이 있어야 열리고, 없으면 404.
  - 열쇠 값은 Render API 서비스(`srv-daml9kqd0e5s73fsnjs0`)의 환경변수 `DEV_CATALOG_READ_TOKEN`에만 있다.
  - 열쇠는 Render에서 그때그때 꺼내 쓰고, **파일·로그·커밋·채팅 어디에도 적지 않는다.** 쓰고 나면 임시 파일 삭제.
  - 이미지·음성 주소·대사 같은 큰 값은 빠져 있다. 대사(`presentationLines`)가 필요하면 사용자가 로그인한 관리자 화면/관리자 API로 읽는다.
- **운영 콘텐츠 사본: `GET /api/dev/mirror`** — 같은 열쇠로 열리는 읽기 전용 창구. 게임 내용 표 전체(그림 주소·대사 포함, 비공개·비활성 포함)를 그대로 준다. 계정·보유·재화·경기·통계는 절대 안 준다(`content-mirror.ts`, 새 표를 만들면 여기서 '복사/제외'를 정해야 검사가 통과).
- **테스트 서버**(`ko-sprite-preview`)는 시작할 때 이 사본을 받아 운영과 똑같이 맞춘다. 비활성 카드·챔피언은 테스트 DB 안에서만 미공개로 바꿔 관리자 계정으로 써 볼 수 있다. 연출·효과 확인은 여기서 하고, 운영 서버에는 쓰지 않는다.
- 운영 데이터 **쓰기**는 사용자가 그 건을 명시적으로 요청했을 때만, 관리자 API(`PATCH /api/admin/...`, `version` 포함, 바꿀 필드만 보냄)로 한다. 저장 후 다시 읽어 다른 값이 안 바뀌었는지 확인한다.

---

## 9. 자주 하는 실수 (하지 말 것)

- 증상만 가리는 수정(예: 화면에서 숨기기)으로 원인을 덮는다 → 원인을 고친다.
- "추천"·"미공개"를 숨기라는 말을 넓게 해석한다 → 사용자가 말한 범위만 정확히. 애매하면 좁게 하고 보고에서 확인.
- 비공개 카드가 안 보인다고 그 카드를 건너뛴다 → §8로 읽어서 처리한다.
- 테스트만 통과하고 화면을 안 본다 → UI는 반드시 스크린샷으로 확인.
- 배포 후 카드 스냅샷 비교를 빼먹는다.
- 보고를 영어로, 또는 전문용어로 한다.
