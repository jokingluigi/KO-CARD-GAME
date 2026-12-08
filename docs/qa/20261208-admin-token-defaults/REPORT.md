# 관리자 토큰 설정과 신규 생성 상태

기준 커밋: `09ef3b3c74a0af95451bdbc509f186b4eaf2997e`.
앞선 태그 설정 수정은 보존했다.

## 확인한 원인과 변경

- 상세 편집에는 선수·주문 공통 토큰 체크박스가 있었지만, 기본 빠른 편집 화면에는 두 종류 모두 토큰 설정이 없었다.
- `admin-card-studio.tsx`, `admin-card-studio.css`: 기본 편집에도 토큰 카드·챔피언 토큰 체크박스를 추가했다. 챔피언 토큰을 켜면 토큰도 켜지고, 토큰을 끄면 챔피언 토큰도 꺼진다. 레거시 TOKEN 등급도 토큰으로 표시하며, 해제 시 선수는 일반·주문은 에픽으로 바뀐다는 안내를 제공한다. 레전더리 토큰의 등급과 기존 효과는 보존한다.
- 같은 화면의 등급 선택은 공통 `allowedCardRarities` 정의를 사용해 실제 저장된 챔피언·토큰 등급도 표시한다. 게임의 등급 판정 규칙은 변경하지 않았다.
- `artifacts/api-server/src/routes/admin.ts`: 관리자 카드·챔피언 신규 생성과 복제 API 네 경로의 생성 상태를 `DRAFT`에서 `DISABLED`로 변경했다. 기존 항목 편집·상태 변경·멱등 생성 재요청은 기존 상태를 유지한다.
- `admin-card-manager.tsx`, `admin-champion-manager.tsx`, `admin-champion-studio.tsx`와 빠른 카드 편집의 생성·복제 안내도 비활성으로 맞췄다. 각성 세트를 별도 챔피언으로 만드는 경로는 같은 복제 API를 사용한다.
- 기존 DB 행이나 DB 기본값은 변경하지 않았다. 관리자 생성 경로에서 비활성 상태를 지정한다.

컴포넌트 경로: `artifacts/ko-game/src/components/`.

## 검증

- `scripts/node_modules/.bin/tsx --tsconfig lib/db/tsconfig.json --test lib/db/qa/card-publication-http.test.ts lib/db/qa/tag-management-http.test.ts`: **15/15 통과**. 실제 Express와 격리 PGlite 사용.
- 신규 생성·공개 요청이 포함된 생성·공개 원본 복제의 비활성 상태, 기존 원본 보존, 챔피언 생성 재요청의 멱등성, 레전더리 선수·주문 토큰 저장·해제를 확인했다. 기존 공개/미공개/비활성 전환·권한·참조 보호 및 태그 테스트도 통과했다.
- Playwright에서 실제 빠른 편집 컴포넌트를 같은 격리 API와 연결해 **1440px·390px** 검증: 선수·주문 생성 → 토큰·챔피언 토큰 저장 → 새로고침 → 재선택 → 토큰 해제 → DB 재조회. 각 단계와 챔피언 신규 생성의 비활성 상태 확인. 브라우저 예외 없음.
- 타입 검사: `tsc --build`, 프런트·API 각각 `tsc --noEmit` 통과.
- 프런트 Vite 빌드·API 빌드, `git diff --check` 통과.

로그, 검증 스크립트, PC·모바일 화면: `/workspace/outputs/admin-token-defaults-20261208/`.

## 미검증·배포

운영 배포·운영 데이터 변경은 하지 않았다. 각성 스프라이트 분리의 실제 이미지 조합, 모든 기존 카드의 상세 편집, 운영 데이터 변경은 이번 브라우저 검증 대상이 아니다. 운영 반영에는 앞선 태그 수정과 함께 API·프런트 배포가 필요하다.
