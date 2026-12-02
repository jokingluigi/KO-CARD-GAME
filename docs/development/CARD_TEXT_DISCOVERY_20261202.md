# 관리자 텍스트 변경 및 선발 선택 연출

기준 커밋: 9e7a2fc6. 운영 관리자 목록을 읽기 전용으로 비교했고, 마무리 시 재조회에서도 작업 중 추가 텍스트 변경이 없음을 확인했다. 카드 205개. 운영 데이터 저장/공개 상태 변경/배포는 수행하지 않았다.

## 실제 변경

| 카드 | 현재 정의 | 처리 |
|---|---|---|
| 길드 접수원 v7 | 무작위 선수 카드 3장 선발 후 선택한 1장 손패 추가 | 기존 즉시 1장 생성 대신 필수 선택 상태를 생성. 공개된 일반 선수 풀(토큰·챔피언 토큰·비공개·비활성·기술 제외)에서 중복 없이 3장. 후보 부족 시 가능한 수만 제시. 선택 전 지급 없음. |
| 관찰자 리베라 v23, DRAFT | 완전히 무작위 챔피언 3명 선발 → 교체 → 회복 5 | 새 문장과 이전 문장 모두 해석. 사용자 답변에 따라 FULL은 공개+비공개(DRAFT), 현재 챔피언 및 DISABLED 제외. 선택 후 한 번 회복. |
| 암시장 상인 v6 | ‘맨위’ → ‘맨 위’ | 표시 문구만 변경. 보관된 효과 텍스트의 기존 실행 결과 유지 확인. |
| 스칼렛 파우더 v12 | 등장 공격력 총4 / 업그레이드 피해 총4 | 이미 반영된 수치. 중복 변경 없이 회귀 확인. |

## 변경 파일과 공통 처리

- `artifacts/ko-game/src/game/cards/text-effect-repair.ts`: 명시적 등장 선발 문장과 N 후보 수를 해석. 작성된 DSL이 있으면 기존처럼 DSL 우선. 새 리베라 문장의 ‘그 후’, ‘그 중’, ‘선발합니다’ 지원.
- `lib/effect-registry/src/index.ts`: 챔피언 교체 `championRandomScope` STANDARD/FULL 검증. 기존 STANDARD 동작 유지.
- `artifacts/ko-game/src/game/engine/champion-change.ts`: FULL의 DRAFT 포함, 현재/비활성 제외, 후보 ID 정렬로 카탈로그 순서에 관계없는 시드 재현.
- `artifacts/ko-game/src/game/engine/create-initial-game-state.ts`: 비공개 교체 후보도 경기 시점 정의로 보관. 삭제된 타워용 챔피언 제외.
- `artifacts/api-server/src/online/service.ts`, `artifacts/api-server/src/lib/ai-match-quest-service.ts`: 온라인/AI 경기 준비에 비공개 교체 후보를 함께 제공. 시작 챔피언과 덱의 기존 사용 권한 검사는 유지한다.
- `artifacts/api-server/src/online/sanitizer.ts`: 온라인 상대에게 미선발 비공개 정의를 전달하지 않음. 실제 제시된 후보는 선택권자에게, 교체되어 공개된 챔피언은 양측에 제공.
- `artifacts/ko-game/src/pages/home.tsx`: 관리자 카드/챔피언 테스트도 실제 공개·비공개 챔피언 후보 사용. 일반 챔피언 선택 목록을 전부 공개하도록 바꾸지는 않았다.
- `artifacts/ko-game/src/components/battle-choice-stage.tsx`와 `.css`: 기존 챔피언 선택 무대를 공통화. 멀리건 배경/순차 펼침/선택 도장/확정 버튼/중복 확정 차단/타이머 정리/모션 감소 대응 재사용.
- `champion-choice-stage.tsx`: 공통 무대에 챔피언 정보 전달. 기존 CSS는 `battle-choice-stage.css`로 이동.
- `catalog-choice-stage.tsx`: 선수/카드 선발도 같은 무대 사용. 실제 CardRenderer(일러스트·프레임·비용·공격력·체력·토큰 정보)와 전체 효과 설명을 제공. 긴 본문은 선택한 카드의 상세 영역에서 확인한다.
- `battle-card-choice-dialog.tsx`: 챔피언/카탈로그 선택은 각 어댑터로 분기. 전투판의 복수 피해 대상 선택은 기존 방식 유지.
- `game/engine/card-text-discovery.test.ts`, `game/qa/fixtures/card-text-discovery-2026-12-02.json`: 실제 최신 레코드 기반 회귀 검증.

## 검증

- 엔진·효과·카드·챔피언·온라인 sanitizer·AI 서버 리플레이 **1,132개 통과**. 최초 서버 리플레이 테스트는 DATABASE_URL 없이 초기화가 실패했으며, DB에 연결하지 않는 가짜 로컬 URL로 모듈을 초기화한 뒤 다시 전체 실행해 통과했다. 운영 DB 연결/변경 없음.
- 공용 라이브러리 선언 빌드, 프런트 및 API 타입 검사, Vite 및 API 빌드 통과.
- 신규 실제 레코드 테스트: 선발 전 미지급, 세 후보 중복 방지, 잘못된 대상/다른 플레이어 선택 차단, JSON 재접속 복원, 후보 부족/없음, 토큰(레전더리 포함) 제외, 손패7장 초과 시 기존 카드1장 버린 후 수령, 비공개 챔피언 교체 및 회복, 미선발 비공개 정의 숨김, 카탈로그 역순 재현, DSL 검증.
- 실제 컴포넌트+엔진 로컬 Chromium: 선수 선택 8조건(360/390/430/768/1440px, 844×390 가로, 모션 감소, 손패 초과 연결)에서 후보 선택→확정→수령 통과. 확정 더블클릭도 한 번만 전달. 가로 넘침/버튼 이탈/브라우저 예외 없음. 챔피언 공통 무대도 7조건 재검증.
- 실제 카드 원본과 저장소 기본 카드 프레임을 로컬 QA에서 사용했다. 스크린샷/로그: `/workspace/outputs/card-text-discovery-20261202/`.

실제 운영 두 계정 온라인 경기, 실제 장치 소리 청취, 실제 DB와의 경기 준비 통합 테스트는 미실행. 운영 배포하지 않았으며, 리베라는 DRAFT로 유지한다.
