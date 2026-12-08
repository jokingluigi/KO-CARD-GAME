# 태그 설정의 주문 카드 누락 수정

기준 커밋: `09ef3b3c74a0af95451bdbc509f186b4eaf2997e`

## 원인과 수정

| 파일 | 확인한 문제 | 수정 |
| --- | --- | --- |
| `artifacts/api-server/src/routes/admin-tags.ts` | 목록 조회와 개별·일괄 연결 대상이 `WRESTLER`로 제한됨 | `WRESTLER`, `TECHNIQUE` 모두 지원하고 목록에 `cardType` 반환 |
| `artifacts/ko-game/src/components/admin-tag-manager.tsx` | 선수 전용 안내, 주문의 공격력·체력 표시, 상태·비용 필터의 메모 의존성 누락 | 선수·주문 전체/종류 필터, 종류별 정보와 공통 안내, 필터 변경 즉시 반영 |
| `lib/db/qa/tag-management-http.test.ts` | 주문 카드 제외가 기존 테스트의 기대 동작이었음 | 두 종류의 조회·개별 변경·혼합 일괄 변경을 검증하도록 갱신 |

카드 효과·수치·태그 이름·권한·DB 구조는 변경하지 않았다. 기존 포지션 키워드 작업도 보존했다.

## 실행한 검증

- `node_modules/.bin/tsc --build`: 통과.
- `node_modules/.bin/tsc -p artifacts/ko-game/tsconfig.json --noEmit`: 통과.
- `node_modules/.bin/tsc -p artifacts/api-server/tsconfig.json --noEmit`: 통과.
- `scripts/node_modules/.bin/tsx --tsconfig lib/db/tsconfig.json --test lib/db/qa/tag-management-http.test.ts`: 9/9 통과. 실제 Express 라우트와 격리된 PGlite DB 사용.
- 개별·일괄 붙이기/떼기의 반복 요청, 중복 ID, 존재하지 않는 카드가 포함된 요청의 원자성, 다른 태그·효과·수치 보존, 일반 사용자 거부를 확인했다.
- 로컬 실제 컴포넌트의 Playwright 검증: 1440px·390px 통과. API는 모의 응답 사용. 주문 표시, 종류·상태·비용 필터, 검색, 주문 개별 붙이기/떼기, 선수·주문 혼합 일괄 붙이기 확인. 브라우저 예외 없음.
- `artifacts/ko-game/node_modules/.bin/vite build --config artifacts/ko-game/vite.config.ts`: 통과.
- `node artifacts/api-server/build.mjs`: 통과.
- `git diff --check`: 통과.

로그·화면: `/workspace/outputs/tag-settings-fix-20261208/`.

## 미검증·배포

운영 배포와 운영 데이터 변경은 하지 않았다. 운영 데이터에 실제 태그를 붙이거나 떼는 검증은 수행하지 않았다. 운영 반영에는 API와 프런트 배포가 모두 필요하다.
