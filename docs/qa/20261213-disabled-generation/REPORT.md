# 비활성 카드 무작위 생성 제외 — 2026-12-13

## 기준과 원인

대표님이 확인한 최신 규칙: **비활성(DISABLED)은 모든 무작위 생성 후보에서 제외한다.** 완전히 무작위(FULL)의 미공개(DRAFT)·일반 토큰·챔피언 토큰·전용 토큰 허용은 유지한다.

운영 조회에서 `피 스타 세븐 & 만드릴쿤`은 DISABLED/version 35, `로지양`은 PUBLISHED/version 15였다. 카드 상태가 공개로 바뀐 현상이 아니다. 이전 FULL 후보 판정이 상태 검사를 생략했고, 로지의 `REFILL_RANDOM_HAND`는 공통 후보 판정도 거치지 않았다. 전체 효과용 카탈로그도 비활성을 포함했다.

## 변경

| 파일 | 변경 |
| --- | --- |
| `artifacts/ko-game/src/game/cards/generation.ts` | STANDARD/FULL 공통 후보에서 DISABLED 제외. 일반 생성·소환·무작위 텍스트 복제에 적용. |
| `artifacts/ko-game/src/game/champions/minion-a.ts` | 새 경기의 전체 효과용 카탈로그에서도 비활성 제외. |
| `artifacts/ko-game/src/game/engine/balance-effects.ts` | 로지 손패 채우기에 공통 후보 필터 적용. 검증된 후보를 공통 카드 생성·손패 추가 함수로 전달해 FULL의 전용 토큰이 이름 지정 생성 제한에 막히지 않게 함. |
| `artifacts/ko-game/src/game/engine/champion-system.ts` | 옛 저장 경기에 비활성 후보만 남아 있으면 미니언 A 능력을 비활성화하고 비용을 지불하기 전에 거절. |
| `artifacts/ko-game/src/lib/rules-glossary.ts`, `lib/effect-registry/src/index.ts` | 사용자 설명과 관리자 규칙 안내에 비활성 제외를 명시. |
| 관련 테스트, `game/qa/fixtures/disabled-generation-2026-12-13.json` | 실제 운영 카드 기록 재현, 기존 FULL의 DISABLED 허용 기대값을 새 규칙으로 변경. |

이미 필드·손패에 있는 카드의 무작위 대상 지정에는 생성 후보 제한을 적용하지 않는다. 관리자가 명시적으로 비활성 카드를 테스트하는 기능도 유지한다. 챔피언 변경 후보는 원래부터 비활성을 제외했으며 중복 구현하지 않았다.

## 확인 결과

- 새 재현 검사 13개: 변경 전 8개 실패, 최종 전부 통과.
- 공통 생성·FULL 범위·미니언 A·설명·최근 카드 효과·판도라·챔피언 능력·챔피언 변경 회귀 **224/224 통과**.
- 기존 로지 선수/챔피언 검사 **2/2 통과**. 합계 **226/226**.
- 로지 혼합 후보를 난수 시드 40개로 검사: 비활성 생성 없음, 손패 7장·서로 다른 인스턴스·출처 기록·비용/공격력/체력 감소 유지.
- 미니언 A 6,000개 시드 검사: 비활성 생성 없음, 나머지 후보가 균등하게 도달 가능.
- 비활성만 있는 후보는 생성하지 않음. DRAFT/전용 토큰만 있는 FULL 후보는 생성 가능. 이전 저장 상태를 JSON으로 복원한 경우도 검사.
- 라이브러리·화면·API 타입 검사 통과. 서버·화면 빌드 통과.
- 카드 230장의 변환된 정의를 기준 커밋과 비교: 모두 동일. 카드·챔피언 기록에 쓰기 요청하지 않음.
- 실제 `CardRulesText` 팝업을 모바일 390×844/DPR 2/터치, PC 1440×900에서 확인: 비활성 제외 설명, 창 안쪽 배치, 가로 넘침 없음, 브라우저 오류 없음. 캡처 직접 검토.

## 한계와 작업 상태

운영 경기를 실제로 진행한 검사는 아니다. 현재 운영 코드에는 이 수정이 아직 배포되지 않았다. 운영 데이터와 계정 설정을 바꾸지 않았다.

화면 빌드는 성공했지만 기존 튜토리얼 모듈의 청크 순환 참조·청크 크기·소스맵 경고가 남는다. 이번 카드 후보 수정과 별도 범위다.

실행 로그와 캡처: `/workspace/outputs/disabled-card-20261213/` (`regression-final.log`, `rosie-legacy.log`, `definition-comparison.json`, `browser-result.json`, `full-random-390.png`, `full-random-1440.png`, `types-*.log`, `build-*.log`).
