# 테스트 서버 (Isolated sprite preview deployment)

Codex·Claude의 일상 개발·실제 화면 검수는 [공통 개발 환경](../../docs/development/SHARED_DEV_ENVIRONMENT_20261219.md)의 `scripts/dev/preview.sh`를 사용한다. 이 경로는 운영 콘텐츠 사본을 필수로 받고 운영과 같은 PostgreSQL 드라이버를 쓴다. 아래 PGlite 서버는 무료 호스팅용이다.

## 운영과 똑같이 맞추기 (2026-12-19)
- 테스트 서버는 Render의 `ko-sprite-preview` 서비스다. 코드는 운영과 같은 커밋을 쓴다(운영 배포 때 같이 올린다, AGENTS.md §5).
- 시작할 때마다 운영 서버의 읽기 전용 창구 `GET /api/dev/mirror`에서 **게임 내용 표**(카드·챔피언 비공개/비활성 포함, 전장, AI 덱, 팩, 상점, 보상 설정, 꾸미기 정의 등 — 목록은 `artifacts/api-server/src/lib/content-mirror.ts`)를 받아 테스트 DB에 그대로 덮어쓴다.
  계정·보유 카드·재화·경기·통계는 받지 않는다.
- 필요한 환경변수(테스트 서버 쪽): `KO_PREVIEW_MIRROR_URL=https://ko-card-game-vr69.onrender.com/api/dev/mirror`, `KO_PREVIEW_MIRROR_TOKEN`(운영 API의 `DEV_CATALOG_READ_TOKEN`과 같은 값, Render에만 저장).
  로컬에서는 `KO_PREVIEW_MIRROR_FILE=<사본 JSON 경로>`로도 된다.
- 테스트 전용: 비활성(DISABLED) 카드·챔피언은 테스트 DB 안에서만 미공개(DRAFT)로 바꿔 개발자(관리자) 계정이 컬렉션·덱·대전에서 써 볼 수 있다. 끄려면 `KO_PREVIEW_UNLOCK_HIDDEN=0`. 운영 데이터는 바뀌지 않는다.
- 관리자 계정에는 시작할 때마다 모든 카드 3장·모든 챔피언을 준다. 덱이 없으면 운영 AI 덱 두 개를 복사해 준다.
- 사본을 못 받으면(열쇠가 틀리거나 비어 있음) 서버는 예전 자료로 켜지고, 위쪽 띠에 '운영 사본 못 받음(열쇠 확인)'이 보인다.
- 화면 위쪽 가운데 작은 띠에 "테스트 서버 · 운영 사본 (시각)"이 보인다.


This is a separate disposable Render web service, not the production entry point. It serves the built game frontend and the real API/WebSocket routes with an independent on-disk PGlite database and an authenticated local upload store. No production database URL, Supabase secret, account, or inventory is copied. Startup refuses inherited database/storage configuration. Original public media GET/HEAD requests are read through the preview origin so frame pixel measurement works on the same origin; resize queries and audio ranges are preserved. Account requests and writes are never forwarded to production.

Build (Node 24):

```sh
pnpm install --frozen-lockfile --prod=false
pnpm --filter @workspace/ko-game build
node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs scripts/sprite-preview/build.mjs
```

Start:

```sh
node --max-old-space-size=128 artifacts/api-server/dist-sprite-preview/index.mjs
```

Required environment: `KO_ISOLATED_SPRITE_PREVIEW=1`, dedicated `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`. Render provides `PORT` and `RENDER_EXTERNAL_URL`. For local smoke tests use `PREVIEW_ORIGIN` and optionally `PREVIEW_DATA_DIR`. Do not configure `DATABASE_URL` or Supabase credentials.

The build worker creates a closed database template containing only the dated 2026-10-12 QA card/champion catalog, without users or credentials. Runtime copies this template to its disposable directory to avoid memory-heavy initdb on a 512MB instance. The first start generates an independent administrator, collection, two legal decks and AI opponents. These are test-only inventory grants; the production grant/battle policies are unchanged. This catalog is not a claim that current production balance has been synchronized. Credentials belong only in host environment variables, never commits.

Signed uploads are limited to a 15-minute token bound to the object path. Signing, direct writes and backend downloads require a random server-only storage key. Image completion and manifest saving still pass the existing authenticated admin APIs and decoded-image validation. Uploaded objects are saved inside the isolated preview database, not in production storage.

**Free Render instances have ephemeral disk. Redeployment or instance replacement can erase the entire test database and uploaded sprites.** In-process/session reloads and normal process restarts on retained disk preserve data, but durable hosted retention is not promised. The page displays this limitation. Keep source sprite files locally. The local database file is not exported to production.

Administrator workflow: log into the preview address with the dedicated preview account; open `/admin/champions`, edit a champion, open **대사**, register the default appearance's battle sprite and save. For a selected skin use `/admin/cosmetics`, create/edit that champion skin and register its independent normal/awakened set. Use existing test-match or AI battle flows to inspect the resulting actual shared battle UI. No development QA page is published by the frontend production build.
