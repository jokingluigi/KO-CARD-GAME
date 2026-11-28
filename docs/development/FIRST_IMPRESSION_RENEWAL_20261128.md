# KO CARD GAME 첫인상 개선 결과 · 2026-11-28

## 작업 기준과 운영 상태

- 기준/실제 운영 리비전: `1012b9759d620c05403564182f0ebb9ff0818323`. 작업 시작 시 화면 서버 `/version.json` 및 게임 서버 `/api/healthz`가 같은 리비전이었다.
- 독립 브랜치: `codex/first-impression-20261128`, 작업 폴더 `/workspace/ko-first-impression-20261128`.
- `1012b975`에 포함된 다른 개발자의 화면 개선 1·2·3차와 기존 묶음 A 수정 위에서 작업했다. 원래 공유 작업 폴더와 미커밋 변경은 건드리지 않았다.
- **운영 배포·운영 DB 변경·사용자 데이터 변경 없음.** QA 로그인/가입은 로컬 응답으로 대체했다. 공개 카드/원본 그림/운영 버전 확인만 읽기 요청으로 수행했다.
- 참고 문서 중 `KO_CARD_GAME_GPT_CLAUDE_DEV_BRIEF_2026-11-28.md`는 이전 작업에서 확인한 첨부 파일을 사용했다. `KO_CARD_GAME_READINESS_REVIEW_2026-11-28.md`, `KO_CARD_GAME_FIX_BACKLOG.csv`는 제공된 작업 공간에서 찾지 못했다. 이번 지시서 및 현행 코드를 기준으로 진행했다.

## 조사 결과

| 항목 | 확인한 현행 구현 |
|---|---|
| 비로그인 첫 화면 | `HomeEntry → AuthPage`. 최대 폭 380px 로그인 카드 안에 소개·체험 링크가 들어 있었다. 대표 그림과 전투 화면이 없었다. |
| 로그인 후 메인 화면 | `MainMenu`, `HomeBackgroundImage`, `main-content-client.ts`. 관리자 설정 `/api/main-content`가 배경 원본과 배치를 제공한다. 로그인된 로비는 그대로 보존했다. |
| 마피아 VS 슈퍼히어로 원본 | 저장소의 고정 이미지가 아니라 관리자 공개 업로드였다. `/api/storage/objects/uploads/game-backgrounds/4e351688-093b-4fd2-ae6d-71f75d19654c.png`, 1672×941. 동일 원본을 비례 축소·WebP 압축한 파일을 추가했다. 캐릭터/구도/채색 수정 없음. |
| 체험 | `/practice`는 로그인 없이 준비된 카드로 하는 실습 6개. 일반 AI전과 다르며 상대는 공격하지 않는다. 게스트 보상/소유 카드/전적은 변경하지 않는다. |
| 일반 AI전 | `/ai-match`는 인증된 계정과 유효한 출전 덱이 필요하다. 비로그인 접근 시 첫 화면이 나오고 일반 AI 경기가 시작되지 않는 것을 브라우저에서도 확인했다. |
| 로그인/가입 복귀 | 지정 목적지 복귀를 보완했다. `/?auth=register&next=%2Fdecks`, `/?auth=login&next=%2Fdecks`. 이미 로그인된 경우에도 해당 목적지로 복귀한다. 외부 URL 및 임의 경로는 허용하지 않는다. |
| 신규 계정 덱 | 가입 시 `grantAccountStarterPacks`와 `ensureStarterCollection`이 카드·챔피언·팩을 지급하지만 완성된 출전 덱을 자동 생성하는 흐름은 확인되지 않았다. 기존 덱을 복제하거나 임의로 선택하지 않았다. 자동 출전 덱 지급은 보상/덱 정책 확인이 필요한 별도 범위다. |
| 기존 컴포넌트 | 기존 인증 검증·단일 POST·대기 취소·재시도, Radix 모달/포커스 관리, 로비 메뉴, 읽기 설정을 재사용했다. |
| 기존 계측 | `client-diagnostics`는 오류 수집이며 전환 집계용이 아니다. 게임 이용 통계와 별개로 작은 전환 이벤트 수집 경로를 추가했다. |
| 대사/말풍선 | 비로그인 첫 화면에는 대사 말풍선이 없다. 새 화면에도 추가하지 않았다. 로그인 로비 배경 배치와 전투 말풍선/반응 연출은 변경하지 않았다. 전투 전체 대사 위치 검증은 별도 범위다. |

## 구현 및 수정 파일

| 수정 파일 | 기존 문제 | 구체적인 변경 |
|---|---|---|
| `artifacts/ko-game/src/components/welcome-landing.tsx` | 로그인 전 실제 게임의 그림·특징을 파악하기 어려움 | 대표 대결 그림, 장르/핵심 문구, 가장 강조된 무료 체험 CTA, 실제 실습 캡처와 특징 3개, 읽을 수 있는 전체 화면 미리보기, 계정 연결 모달. |
| `artifacts/ko-game/src/components/welcome-landing.css` | 좁은 인증 카드 중심 레이아웃 | PC는 글/그림을 분리하고 모바일은 제목 → 설명 → 그림 전체 → 체험 버튼 순서로 배치. 검정·금색, 기존 픽셀 제목을 보존하고 설명은 기존 Noto Sans KR로 구분. 터치 크기·포커스·안전영역·reduced motion 대응. |
| `artifacts/ko-game/src/components/auth-page.tsx` | 소개와 인증이 한 카드에 섞임 | 기존 폼을 `AuthForm`으로 재사용해 모달 안에 배치. 입력 검증, 요청 중 중복 방지, 취소, 서버 오류 표시 유지. 점검 관리자 로그인은 기존 독립 폼 유지. |
| `artifacts/ko-game/src/components/home-entry.tsx` | 체험 후 인증 목적지 복귀가 불명확 | 허용된 목적지로 인증 후 복귀. 이미 로그인된 세션의 복귀 처리. 루트↔실습 이동 시 세션 확인 효과가 갱신되도록 의존성 보완. |
| `artifacts/ko-game/src/components/tutorial/lesson-ui.tsx` | 게스트에게도 계정 보상이 지급되는 듯한 안내, 완료 후 계정/덱 준비 동선 부족 | 게스트 보상 제외 명시, 성공/실습 목록에서 가입 또는 로그인 후 덱 준비 링크 제공. 모든 실습 완료/재실습 동작 유지. |
| `artifacts/ko-game/src/components/tutorial/tutorial.css` | 계정 연결 안내 스타일 없음 | 완료 모달/실습 목록의 링크 스타일과 포커스만 추가. 전투판 배치 변경 없음. |
| `artifacts/ko-game/src/pages/home.tsx` | 게스트가 덱 준비를 누르면 인증 목적지가 불명확, 전환 이벤트 없음 | 게스트를 덱 편집기 목적지의 계정 화면으로 연결. 실습 시작/전체 6개 완료 및 일반 AI 시작/완료의 관찰 이벤트만 추가. 전투 판정·카드·보상 로직 변경 없음. |
| `artifacts/ko-game/src/lib/visitor-journey.ts` | 전환 단계/유입 정보 연결 없음 | 표준 UTM 5종 보존, 탭별 익명 세션, 중복 억제, 최대 40개 로컬 기록, 실패해도 게임을 막지 않는 전송. |
| `artifacts/ko-game/src/lib/visitor-journey.test.ts` | — | 복귀 경로 제한, 개인정보/불필요한 쿼리 제외, 내부 계정 분류, 저장소 차단/중복 억제 검증. |
| `artifacts/api-server/src/lib/visitor-events.ts` | 전환용 수집 경로 없음 | 엄격한 입력 스키마와 제한된 요청률, 최대 1000개 제한 상태만 유지. 구조화 서버 로그에 익명 이벤트 기록. 인증된 관리자/테스트 계정은 집계 로그 제외. DB 스키마·유저 데이터 기록 없음. |
| `artifacts/api-server/src/routes/visitor-events.ts` | — | 기존 인증 확인 함수와 이벤트 라우터 연결. |
| `artifacts/api-server/src/routes/index.ts` | — | `/api/visitor-events` 등록. |
| `artifacts/api-server/src/lib/visitor-events.test.ts` | — | 임의 필드·PII·잘못된 이벤트 거부, 내부 계정 제외, 요청 제한·로그 내용 검사. |
| `artifacts/ko-game/public/welcome/` | 로그인 전 사용할 로컬 대표 자산/게임 캡처 없음 | 대표 그림 3개 크기, 실제 실습 캡처 3개, 해당 화면의 UI 일부 3개. `provenance.json`에 출처·처리·크기·해시 기록. 합성 UI/생성 캐릭터/가짜 영상 없음. |
| `docs/qa/20261128-first-impression/` | — | 전후 캡처, 브라우저 검증 스크립트, 단위 테스트/빌드 로그, 공개 운영 버전에서 확인한 가로 화면 문제의 재현 증거. |

### 실제 플레이 소개 이미지

- 큰 전투 이미지: 주문 실습에서 실제 손패 카드를 선택한 상태. 전투판·상대 선수·손패·챔피언·비용 UI가 함께 보인다.
- 챔피언 이미지: 실습에서 준비된 여울의 초상과 능력/준비 진행도.
- 피니셔 이미지: 같은 실습에서 실제 능력을 사용해 준비 완료가 된 뒤의 화면.
- 실습은 진행도를 미리 준비하므로 이를 일반 대전의 시작 상태로 소개하지 않는다. 화면에 실습 캡처임을 표시했다.
- 특징 이미지는 원본의 UI 일부만 자른 이미지다. 클릭하면 합성하지 않은 전체 화면을 연다. 모바일 미리보기는 내부 가로 스크롤을 허용해 UI를 무조건 축소하지 않는다.
- 영상은 만들거나 삽입하지 않았다.

## 검증

명령은 작업 브랜치 루트 기준이다. 단위 테스트는 운영 DB에 연결하지 않는다.

| 검증 | 실행 명령/방법 | 결과 |
|---|---|---|
| 라이브러리 타입 생성/검사 | `node node_modules/typescript/bin/tsc --build` | 통과 |
| 프런트 타입 | `node node_modules/typescript/bin/tsc -p artifacts/ko-game/tsconfig.json --noEmit` | 통과 |
| API 타입 | `node node_modules/typescript/bin/tsc -p artifacts/api-server/tsconfig.json --noEmit` | 통과 |
| 관련 테스트 | `node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs --test --test-isolation=none`에 `visitor-journey.test.ts`, `visitor-events.test.ts`, `auth-client.test.ts`, `entry-state.test.ts`, `launch-deck.test.ts`, `lesson-engine.test.ts` 지정 | **34/34 통과** |
| 화면 빌드 | `node artifacts/ko-game/node_modules/vite/bin/vite.js build --config artifacts/ko-game/vite.config.ts` | 통과. 기존 tooltip/dropdown sourcemap 보고 경고는 남음. |
| API 빌드 | `node artifacts/api-server/build.mjs` | 통과 |
| 첫 화면/접근성 | `KO_LANDING_ORIGIN=http://127.0.0.1:5189 node docs/qa/20261128-first-impression/browser.mjs after` | 360/390/430/768/1440px. 가로 넘침 없음, 첫 화면 CTA, 이미지 로드, 로그인/가입 모달, 포커스 복귀, 미리보기 내부 스크롤, reduced motion, 실습 진입 검사. |
| 인증 복귀 | 같은 origin으로 `auth-flow.mjs` | 로그인/가입 성공, 거부, 이미 로그인된 세션, 외부 복귀 주소 차단의 5개 시나리오 통과. 인증 POST는 성공/실패 시나리오별 1회. 실제 계정 생성 없음. |
| 게스트 실제 UI | `full-practice.mjs`를 게스트/공개 고정 카드 설정으로 실행 | 390×844 및 1440×900에서 6개 실습 실제 조작 완료, 선택 취소→확정, 실제 액티브/피니셔 준비, 재시작·새로고침 진행도, 전체 완료 이벤트 검사 통과. |
| 계측 전송 | `telemetry-browser.mjs`, 모든 요청을 로컬로 처리하는 가상 HTTPS 오리진 | 방문→체험 클릭→실습 시작→회원가입 시작의 이벤트 4개 각 1회. 익명 세션/표준 UTM 5종 유지, 토큰·이메일 제외. 비로그인 일반 AI 진입 차단도 확인. |
| 차이 검사 | `git diff --check` | 통과 |

### 화면 비교

| 화면 | 수정 전 | 수정 후 |
|---|---|---|
| PC 1440px 첫 화면 | [이전](../qa/20261128-first-impression/before/viewport-1440.png) | [이후](../qa/20261128-first-impression/after/viewport-1440.png) |
| 모바일 390px 첫 화면 | [이전](../qa/20261128-first-impression/before/viewport-390.png) | [이후](../qa/20261128-first-impression/after/viewport-390.png) |
| 전체 페이지 | 로그인 카드 중심 | [PC 전체](../qa/20261128-first-impression/after/landing-1440.png), [모바일 전체](../qa/20261128-first-impression/after/landing-390.png) |
| 회원 인증 | 페이지 중심 폼 | [PC 모달](../qa/20261128-first-impression/after/login-1440.png), [모바일 모달](../qa/20261128-first-impression/after/login-390.png) |

다른 폭의 전후 화면과 JSON 결과도 같은 QA 폴더에 있다. 캡처는 로컬 프로덕션 빌드의 실제 화면이다. 운영 화면에 적용된 결과로 보아서는 안 된다.

## 전환 계측 계약과 한계

새 경로: `POST /api/visitor-events`.

```json
{
  "event": "trial_click",
  "session": "탭별 무작위 UUID",
  "audience": "visitor",
  "attribution": {"utm_source":"discord","utm_campaign":"season4"}
}
```

- 이벤트: `landing_visit`, `trial_click`, `practice_start`, `practice_complete`, `signup_start`, `signup_complete`, `first_ai_start`, `first_ai_complete`.
- `practice_complete`는 게스트 **전체 6개 실습 완료**다. 실습 하나만 끝났다고 전체 완료로 세지 않는다.
- `first_ai_*`는 **해당 탭/전환 세션에서 첫 일반 AI 경기**이며 계정 생애 첫 경기를 증명하는 값은 아니다. 보스전·관리자 테스트전·실습은 제외한다.
- 같은 탭의 같은 단계는 한 번만 전송한다. 로그 분석에서는 `(session,event)`의 고유 조합을 세면 된다.
- 유입 보존: `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`. 64자 이내의 한글/영문/숫자/`_`/`-` 레이블만 허용한다. 이메일·URL·전체 쿼리·리퍼러·로그인 토큰·사용자 ID·닉네임·전투 내용은 저장하지 않는다.
- 프런트 로컬 개발 및 명시된 관리자/테스트 계정은 내부용으로 구분하며 외부 집계 전송을 생략한다. API도 실제 인증 정보를 확인해 해당 계정은 집계 로그에서 제외한다. 로그인 전 익명 방문자가 이후 관리자/테스트 계정으로 로그인할지 미리 알 수는 없다.
- 분석 대시보드/장기 저장 DB를 새로 만들지는 않았다. 서버 구조화 로그에 `visitorJourney`로 남으며 보관 기간은 호스팅 로그 정책에 따른다. 네트워크 실패·저장소 차단 시 플레이를 우선하고 이벤트의 완전한 도달을 보장하지 않는다.
- 이 이벤트를 운영에서 수집하려면 검토 후 화면과 API 코드를 함께 배포해야 한다. **이번에는 배포하지 않았다.**

## 남은 문제·미검증 사항

1. **기존 가로형 전투판 문제**: 740×360에서 손패/플레이어 하단 패널이 첫 전투 슬롯 중앙을 가려 클릭이 막혔다. 신규 코드에서도 발견했고, 운영 리비전 `1012b975`의 공개 실습에서도 동일하게 재현했다. 운영에 전달된 쓰기 요청은 0회다. `landscape-baseline.json`의 슬롯 좌표/히트 요소, `landscape-baseline.png` 참조. 이번 첫 화면/계정 동선 변경과 분리해 전투판 반응형 수정이 필요하다. 이 가로 조건을 통과했다고 보고하지 않는다.
2. **완성된 출전 덱 자동 준비**: 신규 가입의 카드/팩 지급과 완성된 출전 덱은 별개다. 덱 생성/선택 정책과 보상 정책을 확정하는 별도 작업이 필요하다. 이번에는 덱 편집기로 안내하며 기존 덱을 중복 생성하거나 교체하지 않는다.
3. **실제 계정 DB 쓰기 및 일반 AI 실전 완주**: 운영 가입·로그인·덱 생성·보상·실전 AI 경기의 종단 검사는 수행하지 않았다. 인증은 로컬 응답, 실습은 실제 엔진/공통 UI로 검증했다. AI 시작/완료 이벤트는 실제 상태 관찰 훅 및 공통 전송 테스트까지이며 실제 계정 경기에서의 이벤트 종단 확인은 남았다.
4. **전체 전투 말풍선**: 첫 화면에 해당 연출이 없어 위치를 새로 만들지 않았다. 전투 전체 캐릭터 반응·말풍선은 별도 화면 조합별 검증이 필요하다.
5. **실기기/성능/접근성**: Chromium의 화면 폭·축소 동작·키보드 포커스·모션 설정으로 검사했다. 실제 iOS Safari, Android 키보드/노치, 저사양 기기, 스크린리더 전수 및 네트워크별 LCP 측정은 하지 않았다. 대표 그림은 모바일 640px 약 95KiB, 960px 약 179KiB이며 아래 화면 캡처는 지연 로드한다. 전환율 상승을 실측한 결과는 아니다.
6. **외부 초심자 5명 검수**: 사람 대상 검수를 수행하지 않았다. 5초 내 장르 파악/무료 체험 버튼 발견/실습과 일반 AI 차이 이해를 실제 사용자에게 확인해야 한다.
7. **P2 후속**: 실제 다수 챔피언 소개와 게임플레이 영상은 별도 준비가 가능하다. 가짜 영상이나 새 캐릭터는 만들지 않았다. 대표 그림은 이번에 확인한 관리자 원본을 고정했으므로 향후 시즌 이미지 교체 때 첫 화면 자산도 함께 갱신해야 한다.
