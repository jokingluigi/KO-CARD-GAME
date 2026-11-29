# 챔피언 대사 배치 수정 및 검증

확인일: 2026-11-29 UTC. 운영 배포·운영 DB·사용자 데이터 변경 없음.

작업 브랜치: `codex/champion-dialogue-20261128`.
기준 커밋: `696771b2671a2399275bc3839f792e55a37e9e18`.
기존 작업을 보존하기 위해 별도 worktree에서 수정했다.

## 배포 버전과 비교 기준

운영 화면의 `/version.json`과 게임 API의 `/api/healthz`가 모두 기준 커밋 `696771b`를 반환했다.
이전 첫 화면 리뉴얼이 포함된 동일 버전에서 시작했다. 확인 응답은 [revisions.json](revisions.json)에 보관했다.

전후 화면은 운영 코드를 기준으로 로컬에서 재현한 화면이다. 실제 게임의 컴포넌트·엔진과 저장소의 QA 카드 데이터를 사용했다.
일러스트는 기존 자산이며, 새로운 이미지나 홍보용 가상 UI를 생성하지 않았다.
카드 데이터는 기존 QA fixture이므로 현재 운영 카드의 밸런스를 증명하는 자료로 사용하지 않는다.
운영 서버에서 경기를 만들거나 대사·계정 데이터를 수정하지 않았다.

## 확인된 원인

1. 기존 `ChampionSpeechBubble`은 화자와 무관하게 화면 가로 중앙에 놓였다. 짧은 대사도 PC에서는 560px, 390px 모바일에서는 366px 상자였다.
2. 초상화의 화면 좌표와 대사 높이를 매 프레임 측정해, 위쪽 공간이 부족하면 아래쪽으로 배치를 뒤집었다. 같은 화자·같은 1440×760 화면에서도 문장 길이만 바꾸면 상자의 y가 **15px → 559px**로 바뀌었다. [실측](before/position-switch.json)
3. `event.playerId`로 화자를 찾는 기존 처리는 올바랐다. 현재 턴을 화자로 오인한 버그로 단정하지 않았다.
4. 일반 대사는 전역 슬롯 하나와 고정 2.6초 타이머를 공유했다. 양쪽 대사가 연속 발생하면 뒤쪽 대사가 앞쪽 대사를 덮었고, 긴 문장의 읽기 시간이 부족했다.
5. 화면 밖 portal과 초상화의 변형된 좌표를 결합했다. 새 구현은 일반 대사에서 이 좌표 계산 자체를 제거했다.
6. 모바일 행동 안내는 `fixed` 배치였다. stage에 실제 흔들림·줌 transform이 걸리면 기준 좌표계가 달라졌다. 대사만 옮겼을 때 안내가 새 대사 공간에 겹칠 수 있어, 안내에도 제어 영역의 실제 행을 확보했다.

## 사건별 현재 구현 확인

| 사건 | 확인한 표시 경로 | 처리 |
|---|---|---|
| 등장 | `online-match-intro.tsx`의 별도 등장 장면 | 기존 화자별 등장 연출 유지, 종료 뒤 일반 대사 복귀 검사 |
| 게임 시작 능력 안내 | `CHAMPION_GAME_START_ABILITY` | 실제 소유자의 일반 대사 공간 사용, 내용 유지 |
| 일반 감정 대사 | `CHAMPION_EMOTE` → `championVoiceLine` | 실제 화자별 고정 공간, 전후 퀘스트 대사 선택 유지 |
| 공격·피격·저체력·회복 | `champion-sprite-events.ts`의 스프라이트 반응 | 현재 데이터 형식에는 각각의 별도 대사 텍스트 필드가 없음. 임의 대사를 추가하지 않음 |
| 각성·피니셔 준비 완료 | 기존 `QuestPresentation` + 선택적 `QUEST_COMPLETE` 문장 | 특별 연출 유지, 일반 완료 문장 우선순위 및 종료 뒤 배치 확인 |
| 승리·패배 | `koChampionLines` → `ChampionKoDialogue` | 일반 대사와 상태·배치 분리, 결과용 양쪽 영역 및 넘기기 버튼 |
| 보스 스토리·레전더리 선수 대사 | 별도 `BossDialogue` / `WrestlerDialogue` | 다른 시스템이므로 수정하지 않음 |

공격·피격·회복 검사는 **실제 엔진 공격/회복과 스프라이트 반응 중 기존 감정 대사를 발생시켜** 위치가 유지되는지 확인했다.
해당 사건에 없던 새 대사를 제작했다는 뜻은 아니다.

## 변경 파일

경로는 저장소 루트 기준이다.

| 파일 | 변경 내용 |
|---|---|
| `artifacts/ko-game/src/components/champion-speech-bubble.tsx` | 일반 대사의 portal·RAF·좌표 측정 제거. 내용에 맞는 폭, 전체 텍스트 스크롤, 이름/본문 구분, 중복 ‘챔피언’ 접두어 정리, 읽기 유지·Escape 지원 |
| `artifacts/ko-game/src/components/champion-caption-dock.tsx` | 내/상대 화자별 상시 레이아웃 공간, 독립 대사와 44px 닫기 버튼 |
| `artifacts/ko-game/src/components/champion-caption-layout.css` | PC/모바일 화자별 방향·행 지정, 안내 패널 공간 확보, 텍스트 확대·모션 감소, 짧은 화면의 세로 스크롤 |
| `artifacts/ko-game/src/components/champion-caption-policy.ts` | 화자별 최신 한 문장, 완료 > 시작 안내 > 감정 > 일반 반응 우선순위, 반복 문장으로 만료 연장 방지, 길이에 따른 표시 시간 |
| `artifacts/ko-game/src/components/use-champion-captions.ts` | 일반 대사의 독립 이벤트 커서·안정적인 이벤트 ID·만료 타이머·읽기 유지. 재접속 snapshot의 과거 대사 재생 방지 |
| `artifacts/ko-game/src/components/game-state-preview.tsx` | 기존 전역 대사 상태를 새 화자별 dock/hook으로 교체. 기존 타기팅·등장·승패·모달 표시 조건 유지 |
| `artifacts/ko-game/src/components/champion-ko-dialogue.tsx` | 승패 전용 장면, 화자별 독립 위치, 두 화자의 읽기 유지가 서로 취소되지 않도록 처리, 넘기기 |
| `artifacts/ko-game/src/components/champion-ko-dialogue.css` | 결과 장면 양쪽 배치·모바일 세로 배치·긴 문장 스크롤 |
| `artifacts/ko-game/src/components/champion-caption-policy.test.ts` | 신규 정책 테스트 6개 |
| `artifacts/ko-game/qa/champion-caption-motion.tsx` | DEV 전용으로 기존 실제 screen impact hook을 호출하는 검증 도구. 운영 진입점에서 import하지 않음 |
| `docs/qa/20261128-champion-dialogue/` | 재현·브라우저 검사 스크립트, 실측 JSON, 로그, 전후 화면, 이 보고서 |

게임 규칙·엔진·카드/챔피언 데이터·서버·키워드/상태 표시 시스템은 변경하지 않았다.

## 동작과 화면 변화

- 일반 대사는 **내 화자 왼쪽 / 상대 화자 오른쪽**의 확보된 공간을 사용한다. 모바일에서도 해당 화자 HUD 옆의 지정 행을 사용한다.
- 대사가 등장·교체·만료돼도 예약된 행 높이는 유지되어 카드 위치가 밀리지 않는다.
- 짧은 대사는 내용 폭만 사용한다. 긴 문장과 이름은 줄바꿈하며, 지정 영역 안에서 전체 내용을 스크롤할 수 있다. 말줄임이나 작은 글자로 해결하지 않았다.
- 일반 대사 본문 18px, 기존 대사 확대 설정을 반영한다. 1.3배에서도 확인했다.
- 문장 길이에 따라 3.2–30초 표시한다. 마우스를 올리거나 키보드로 대사에 포커스를 두면 **대사 만료만** 멈춘다. 전투 상태·턴 진행을 멈추지 않는다.
- 화자마다 최신 문장 하나만 유지한다. FIFO가 없으므로 묵은 반응이 순서대로 뒤늦게 재생되지 않는다. 중요한 완료 문장은 일반 반응이 덮지 못한다.
- 일반 대사는 화면 좌표 추적을 하지 않는다. 전투판과 같은 레이아웃/좌표계 안에 있으므로 기존 화면 효과를 별도로 재현하거나 끄지 않는다.
- 모바일 HUD의 아트는 바꾸지 않았으며 높이를 균일하게 줄여 대사 공간을 마련했다.
- **매우 짧은 화면은 세로 스크롤이 생긴다.** 844×390 가로 화면과 390×640의 큰 글자에서도 카드를 덮거나 글자를 축소하는 대신 실제 공간을 유지하는 선택이다. 한 화면에 모든 요소를 강제로 욱여넣는 방식은 유지하지 않았다.

### 같은 상태의 전후 화면

| 조건 | 수정 전: 기준 696771b | 수정 후 |
|---|---|---|
| PC 1440×900, 상대 ‘안녕!’ | [화면](before/opponent-1440.png) | [화면](after/opponent-1440.png) |
| 모바일 390×844, 상대 ‘안녕!’ | [화면](before/opponent-390.png) | [화면](after/opponent-390.png) |
| 가로 844×390 | [화면](before/opponent-844.png) | [화면](after/opponent-844.png) |
| 같은 화자·같은 1440×760에서 길이 변경 | [짧은 문장](before/switch-HELLO.png), [긴 문장](before/switch-THANKS.png) | 아래 자동 검사에서 상단·화자 쪽 끝점 유지 확인 |

### 추가 검증 화면

- [PC 양쪽 화자 동시 표시](verified/both-1440x900.png)
- [모바일 양쪽 화자 동시 표시](verified/both-390x844.png)
- [430px, 텍스트 1.3배](verified/both-430x932.png)
- [긴 문장 스크롤](verified/long-390x844.png)
- [승패 대사 분리](advanced/result-lines-390-false.png)
- [등장 연출 뒤 복귀](intro/restored-390.png)

## 검증 결과

| 검사 | 실행 / 증거 | 결과 |
|---|---|---|
| 라이브러리 타입 검사 | `node node_modules/typescript/bin/tsc --build` | 통과 |
| 프런트 타입 검사 | `node node_modules/typescript/bin/tsc -p artifacts/ko-game/tsconfig.json --noEmit` | 통과 |
| 운영용 프런트 번들 빌드 | `node artifacts/ko-game/node_modules/vite/bin/vite.js build --config artifacts/ko-game/vite.config.ts` | 통과, [로그](build.log) |
| 대사/승패/스프라이트/피니셔 표시/이벤트 정책 단위 검사 | 아래 재실행 명령, [로그](unit-tests.log) | **104/104 통과** |
| 기본 화면·내용·회전 검사 | `node docs/qa/20261128-champion-dialogue/browser.mjs`, [결과](verified/results.json) | **7/7 조건 통과** |
| 실제 흔들림·줌·모션 감소·반응·특별 연출 검사 | `node docs/qa/20261128-champion-dialogue/advanced.mjs`, [결과](advanced/results.json) | **3/3 환경 통과** |
| 실제 등장 overlay와 일반 대사 복귀 | `node docs/qa/20261128-champion-dialogue/intro.mjs`, [결과](intro/results.json) | **PC/모바일 통과** |
| 기존 행동 설명·선택·비용·로그·결과 회귀 | `action-regression.mjs`를 PC/터치 모바일 각각 실행 | **양쪽 통과**, [PC](regression-desktop/results.json), [모바일](regression-mobile/results.json) |
| 공백 오류 | `git diff --check` | 통과 |

기본 화면 조건: 360×740, 390×844, 430×932, 768×1024, 1440×900, 844×390, 390×640.
각 조건에서 양쪽 턴의 양쪽 화자, 긴 이름, 긴 문장, 교체 전후 anchor, 가로 넘침, 카드·손패·체력·골드·능력·안내·턴 종료와의 겹침, 같은 scene의 가로/세로 전환을 검사했다.

심화 환경: 390×844 일반 모션, 1440×900 일반 모션, 390×844 OS 모션 감소.
각 환경에서 흔들림 FULL/OFF × 줌 켬/끔, 게임 설정 모션 감소도 검사했다.
실제 impact hook이 움직인 프레임을 샘플링했다. stage 회전의 축 정렬 bounding box끼리는 실제 그림이 닿지 않아도 겹칠 수 있으므로, 해당 후보는 Chromium의 `elementsFromPoint` hit testing으로 실제 겹침 여부를 추가 확인했다.

키보드 포커스 읽기 유지와 만료 재개, 읽는 동안 상태 불변, 실제 공격→저체력→회복, 실제 준비 완료 overlay, 실제 치명타→양쪽 승패 대사→결과 UI→새 경기 일반 대사 복귀를 확인했다.
MutationObserver로 대사가 다른 소유자의 dock에 잠깐 나타나는지도 검사했다. 브라우저 오류와 API 쓰기 요청은 모두 0건이었다.
QA에서는 로컬 API 요청을 가로채며, 운영 쓰기를 수행하지 않는다.

단위 검사 재실행:

```sh
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-isolation=none \
  artifacts/ko-game/src/components/champion-caption-policy.test.ts \
  artifacts/ko-game/src/components/champion-ko-lines.test.ts \
  artifacts/ko-game/src/components/champion-sprite-events.test.ts \
  artifacts/ko-game/src/components/champion-sprite-motion.test.ts \
  artifacts/ko-game/src/components/finisher-sprite-presentation.test.ts \
  artifacts/ko-game/src/components/presentation-event-feedback.test.ts \
  artifacts/ko-game/src/components/presentation-feedback-utils.test.ts \
  artifacts/ko-game/src/components/quest-presentation-policy.test.ts
```

## 미검증·남은 범위

- 물리적인 iOS/Android 기기, Safari, 화면 읽기 프로그램의 실제 낭독 순서는 미검증이다. 모바일·회전·터치 검사는 Chromium 에뮬레이션이다.
- 실제 두 계정의 온라인 경기, 전체 보스 스토리, 모든 챔피언의 개별 피니셔 카드 시전 연출을 일괄 플레이하지 않았다. 준비 완료/각성 overlay와 결과 복귀는 실제 컴포넌트로 확인했으며, 피니셔 스프라이트 정책 회귀 테스트는 통과했다.
- 현재 운영 검정·금색 전투판이 검증 대상이다. 별도 비교용 CLASSIC 화면의 전 조합을 검사하지 않았다.
- 읽기 시간은 문장 길이 예산과 직접 읽기·포커스 테스트 기준이다. 다양한 실제 사용자의 읽기 속도에 대한 사용성 조사는 하지 않았다. 긴 대사는 포커스/호버로 계속 읽을 수 있다.
- 브라우저 전체 200% 확대·운영 모바일의 동적 주소창 및 노치 조합 전체는 미검증이다. 대사 설정 1.3배와 짧은 화면은 검사했다.
- 운영 사이트에는 아직 적용되지 않았다. 이 작업은 로컬 수정·검증 단계까지 완료했다.
