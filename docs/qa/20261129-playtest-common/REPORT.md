# 플레이 테스트 공통 구조·렉·이미지 로딩 수정

2026-11-29. 작업 브랜치 `codex/playtest-common-20261129`, 기준 `e275f4f`.
이전 대사 배치(`e4026f6`)와 모바일 체력 표시(`e275f4f`)를 보존했다.
이 브랜치의 변경은 운영에 배포하지 않았다. 운영 DB·사용자 데이터·계정 설정 변경 없음.
공개 카드/챔피언 API와 이미지의 GET만 사용했다. 브라우저 QA의 API 요청은 로컬에서 가로챘다.

## 재현·수정 결과

|항목|확인한 원인과 변경|공통 적용 범위·검증|
|---|---|---|
|입력 상태|상단 상태는 연출 잠금을 확인하지 않지만 실제 입력은 확인했다. 공통 입력 상태 모델로 연결/응답 대기/등장/전투 연출/상대 선택/내 행동을 구분했다. 버튼·카드 강조·드래그·안내에서 같은 잠금 사유를 사용한다.|온라인 상태 표시와 공통 전투 화면. 같은 카드의 새 연출에 이전 완료 콜백이 적용되지 않도록 객체 식별·조건부 해제도 추가.|
|턴 시간|서버는 턴 시작부터 시간을 차감하고 클라이언트는 이후 연출로 입력을 막았다. 서버가 실제 새 이벤트로 유한한 재생 구간을 만들고 **실제 제한 시각**을 늘린다. 클라이언트도 같은 종료 시각을 사용한다.|온라인·드래프트·로컬 AI 공통 정책. 로컬 HTTP에서 실제 deadline 증가, 중복 요청 무추가, EMOTE 무추가 검사. 화면만 멈추는 방식이 아니다.|
|유효 대상/실패 이유|고유 능력 버튼은 비용/턴만 확인하고 서버는 실제 합법 행동을 검사했다. 버튼도 합법 행동 목록을 사용하고, 실패 설명은 복제 상태에 실제 엔진 행동을 실행해 얻는다.|카드·공격·능력 등 공통 사유 경로. 무대상 블랙마카롱을 실제 UI에서 눌러 이유 표시·비용 미지불 확인. 필드가 차도 합법인 업그레이드 카드는 일괄 금지하지 않음.|
|다단계 선택|직렬화된 SCRIPT 선택 단계·레지스터가 있는데 UI는 현재 단계의 대상 수만 표시했다. 전체 단계·이전 대상 이름/강조·비용 확정·취소 의미를 공통으로 표시한다. 설명창에도 동일하게 반영.|공개 최신 생명의 교환으로 실제 UI/엔진 검사. 첫 확인에 비용 지불/묘지 이동, 두 번째 단계 포기에 기존 비용·처리 유지가 현재 규칙임을 확인. 환불 버그로 변경하지 않음. 온라인 숨김 undo 상태 대신 안전한 환불 여부만 전달.|
|참조 이름/보상|블랙마카롱 설명의 ‘따까리’와 실제 기계적 참조 ‘신입’이 같은 소환물을 가리키는 것을 확인했다. 검증된 기존 텍스트만 신입으로 맞추고 실제 참조 목록을 설명창에 제공.|현재 카드 정의를 참조하며 임의 대사 일괄 치환 없음. 피니셔 우선 보상 설명 helper는 이미 맞아 중복 구현하지 않고 회귀 검사. 운영 원문 데이터는 변경하지 않음.|
|대사/중계|앞선 화자별 대사 공간과 체력 수정 보존. 중계는 별도 떠다니는 상자 대신 기존 명령 영역 안에 배치. 중요 턴/퀘스트 알림 중 일반 대사를 억제한다.|중계는 최신 한 건만 대기, 오래된 대기는 1.5초 후 폐기, 동일 문구 6초 간격. 7개 화면 조건에서 양쪽 화자/양쪽 턴·긴 문장/이름·회전·모션 감소·글자 확대·보호 영역 비중첩 검사.|
|손패/일시 알림|숨은 가로 스크롤만 있던 손패에 장수·양쪽 잔여 카드·44px 이동 버튼 제공. 선택 확대가 비용/공격/체력 표시를 자르지 않게 실제 공간 확보. 순간 피드백 문구는 별도 폭/줄바꿈 제한.|390/1440에서 12장 손패 스크롤·선택 미충돌·수치 영역·페이지 가로 넘침 검사. 아비터 실제 소환의 PC/모바일 전후 캡처에서 제보한 아머 문구 잘림은 재현되지 않음. 완치로 주장하지 않음.|
|기록/다음 경기|드래프트는 raw action-turn을 그대로 표시해 HUD의 공통 턴 번호와 달랐다. 저장 수치를 보정하지 않고 기존 matchTurnNumber로 표시 통일. 새 드래프트 경로는 currentId를 다시 열지 않게 함.|raw 22 → 표시 11을 실제 결과 컴포넌트로 검사. 긴 덱 목록 앞에 새 드래프트 버튼, 누르면 새 진입 화면, 새 경로 재접속에도 종료 세션 미조회. 일반전 덱 변경 경로 유지.|

## 렉·이미지 로딩

확인한 비용은 카드 텍스트를 맞추려고 반복 강제 레이아웃을 수행하는 경로, 카드 정의 배열 재구성/선형 검색, 모든 챔피언 자세의 동시 디코딩·Image 참조 유지, 원본과 축소본의 중복 예열이었다.

- 카드 이름/설명/손패 표시를 메모화하고 동일 크기의 재측정을 생략한다. 폰트 교체 시에는 다시 측정한다.
- 카드 면의 요약은 네이티브 줄 제한을 사용한다. 상세 설명은 전체 텍스트를 유지하고, 글자 크기 탐색은 동일 0.25px 후보의 이진 탐색으로 바꿨다.
- 카드 정의 Map/병합 목록 캐시는 카탈로그 교체 시 무효화한다. 반환 배열을 외부에서 수정해도 캐시를 손상하지 않는다.
- 현재 자세를 우선 로딩하며 다른 자세는 한 번에 하나씩 낮은 우선순위로 준비한다. 완료된 Image 객체를 경기 내내 보관하지 않는다.
- 등장 예열도 실제 표시와 동일한 축소 URL을 사용한다.
- 서버는 640px 이하 명시적 요청에 한해 작은 WebP 변환을 최대 150ms 기다릴 수 있다. 기존 변환 동시성/RSS/대기열 제한은 유지하며, 변환 불가·시간 초과 시 기존 원본 fallback을 유지한다.

### 측정

`profile.mjs`: Chromium 개발 빌드, CPU 4배 제한, 1440×900, 동일 12장 손패·6회 선택. 공개 실제 아트를 로컬 캐시에 받아 양쪽에 동일하게 제공했다. 네트워크 지연 측정은 아니다. 1500개 이력은 0 골드 변경을 삽입한 부하용 합성 이력이다.

|이력 이벤트|기준 긴 작업 총시간|수정 총시간|기준 최대 단일 작업|수정 최대 단일 작업|
|---|---:|---:|---:|---:|
|0|3723ms|2411ms|989ms|774ms|
|1500|4304ms|2723ms|948ms|730ms|

이 실행에서는 긴 작업 총시간 약 35~37%, 최대 단일 작업 약 22~23% 감소. 이전 반복 결과와 CPU 프로파일도 보관했다. 개발 빌드의 절대 수치는 운영 체감 속도로 대입할 수 없으며, 아직 700ms 이상 작업이 남아 있다. 사용자의 ‘응답 없음’ 현상 자체가 해결됐다고 단정하지 않는다.

이미지 검사에서는 2,394,790바이트 PNG가 첫 요청에서 7,142바이트 WebP로 전달된 실행을 확인했다(`regressions.log`, 33ms). 이것은 검사 이미지 결과이며 모든 이미지의 전송량 감소 보장이 아니다. 메모리 압박 시 원본 fallback은 의도적으로 가능하다.

## 실제 변경 파일

|영역|파일(저장소 기준)|
|---|---|
|서버 판정/시각|`lib/game-engine/src/presentation-window.ts`, `lib/game-engine/src/index.ts`, `artifacts/api-server/src/online/service.ts`, `artifacts/api-server/src/lib/draft-service.ts`, `artifacts/api-server/src/online/sanitizer.ts`|
|입력/선택|`artifacts/ko-game/src/lib/battle-input-state.ts`, `lib/target-choice-progress.ts`, `lib/presentation-identity.ts`, `lib/battle-action-explanation.ts`, `game/actions/action-availability.ts`, `game/types/game-state.ts`, `pages/online-match.tsx`, `pages/home.tsx` (축약 경로의 기준은 `artifacts/ko-game/src/`)|
|전투 화면|`artifacts/ko-game/src/components/game-state-preview.tsx`, `battle-turn-clock.tsx`, `audience-layer.tsx`, `hand-scroll-controls.tsx`, `playtest-readability.css`, `player-ux/policy.ts`（같은 components 디렉터리）|
|참조/기록|`artifacts/ko-game/src/lib/effect-reference-labels.ts`, `components/alt-inspector.tsx`, `components/admin-draft-manager.tsx`, `components/match-result-overlay.tsx`, `components/player-tools/result-tools.tsx`, `game/champions/balance-content-20261111.ts`, `game/champions/reviewed-admin-content-20261118.ts`（동일 src 기준）|
|성능/이미지|`artifacts/ko-game/src/components/fitted-card-name.tsx`, `fitted-card-rules.tsx`, `card-rules-text.tsx`, `champion-battle-actor.tsx`, `online-match-intro.tsx`; `artifacts/ko-game/src/lib/fit-font-size.ts`, `lib/background-image-warmup.ts`, `game/cards/test-cards.ts`, `game/portrait-loading.ts`; `artifacts/api-server/src/lib/image-delivery.ts`|
|검증|`artifacts/ko-game/qa/black-gold-board.tsx`, `qa/playtest-common-fixture.ts`, `qa/playtest-draft.html`, `qa/playtest-draft.tsx`; `artifacts/ko-game/src/game/portrait-loading.test.ts`, `artifacts/api-server/src/lib/image-delivery.test.ts`, `lib/db/qa/draft-http.test.ts`, 본 폴더의 검사 스크립트/데이터/로그/화면|

## 실행한 검증

- `node node_modules/typescript/bin/tsc --build` 통과.
- 프런트/API 각 `tsc -p …/tsconfig.json --noEmit` 통과.
- Vite 웹 빌드·API `build.mjs` 통과.
- QA loader를 통한 최종 핵심 회귀 118/118 통과 (`final-regressions.log`). 앞선 넓은 회귀 실행은 144/144 통과 (`regressions.log`). 서로 겹치는 검사이므로 합산하지 않는다.
- 격리 PGlite DB의 Draft HTTP 19/19 통과 (`draft-http.log`). 운영 DB 접속 없음.
- 실제 전투 컴포넌트 브라우저 390/1440px 모두 통과: 무대상 능력, 생명의 교환 두 단계/상세/포기, 강제 구간 시계/턴 버튼, 손패 이동/수치 비잘림. 페이지 오류/쓰기 요청 0.
- 기존 대사·체력 회귀 7조건 통과: 360×740, 390×844, 430×932, 768×1024, 1440×900, 844×390, 390×640. 1.3배 텍스트·모션 감소 포함.
- 실제 드래프트 결과/새 작성 경로 통과 (`browser/draft-results.json`).
- 실제 아비터 소환 전후 4조건 캡처. 아머 잘림 재현 없음 (`browser/arbiter-results.json`).
- `git diff --check` 통과.

## 화면·동작 자료

- 선택: [첫 단계](browser/stage1-390.png) → [두 번째 단계/이전 대상·지불 비용](browser/stage2-390.png).
- 손패: [모바일](browser/many-390.png), [PC](browser/many-1440.png).
- 드래프트: [종료 결과](browser/draft-finished-390.png) → [새 작성 진입](browser/draft-new-390.png).
- 아비터 순간 연출: [이전](browser/arbiter-before-390-220.png) / [수정 후](browser/arbiter-after-390-220.png). 어느 쪽에서도 제보한 잘림은 재현되지 않았다. 일부 미캐시 카드 아트는 QA에서 빈 그림으로 보일 수 있으며 가짜 그림으로 대체하지 않았다.
- 대사 회귀 화면과 JSON은 `dialogue-regression/`, CPU 측정 원자료는 `profile/`.

## 남은 문제·미검증

1. 실제 운영 중 두 계정 온라인 장시간 경기, 물리 iOS/Android·Safari, 서버 메모리 지표/사용자의 응답 없음 재현은 미검증. 로컬 개선 수치가 완전 해결의 증거는 아니다.
2. 강제 연출은 서버 이벤트 기반의 보수적인 유한 재생 예산이다. 1회 8초, 한 플레이어 턴 누적 30초를 상한으로 두고 초과한 남은 강제 재생은 해제한다. 사용자 기기의 임의 지연을 서버가 정확히 계측·무한 보상하는 방식은 아니다. 선택적 로그/설명/이모트는 시간을 늘리지 않는다.
3. 모든 카드·모드·피니셔 조합을 실제 플레이하지 않았다. 공통 경로/현재 공개 생명의 교환·블랙마카롱·아비터/침묵·업그레이드 등 회귀를 검사했다. 카드별 수치 예고 전체 확장, 선택 효과의 되돌리기 단계 신설은 하지 않았다.
4. 모든 튜토리얼·도움말 문장의 의미를 일괄 감사한 것은 아니다. 확인된 참조 불일치만 고쳤다. 영문 대사·캐릭터 말투·전투 규칙·밸런스 보존.
5. 130% 글자 설정을 검사했지만 브라우저 전체 200% 확대·모든 노치/동적 주소창 조합은 미검증. 아비터 제보는 영상/정확한 상황이 추가로 있으면 재현이 필요하다.
6. 운영 배포는 별도 승인 필요. 현재 운영의 렉·로딩에 이 로컬 수정이 아직 반영되지는 않았다.
