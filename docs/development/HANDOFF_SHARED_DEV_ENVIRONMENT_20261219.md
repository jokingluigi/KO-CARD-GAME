# Claude 인계 — 운영 기준 공통 개발 환경

- 운영과 같은 코드용 인계 브랜치: `codex/dev-sync-release-20261219`.
- 기준 운영 커밋: `1e8fd2ea206c1a7a48d0999da418cb3bdfc285a0`.
- 동기화 구성만 기존 운영 코드에 적용한다. 미배포 튜토리얼·지속 표기·프레임 작업 7개는 기존 `codex/shared-dev-env-20261219`에 보존하고 이 배포에는 포함하지 않는다.
- 사용자가 동기화 패치 배포를 승인했다. 운영 DB 콘텐츠는 변경하지 않는다. 배포 후 운영·화면·호스팅 테스트 서버의 커밋과 사본 수신을 확인한다.

기존 작업을 보존하고 별도 체크아웃에서 실행한다. `origin`은 이 저장소의 GitHub remote를 뜻하며 환경에 따라 remote 이름이 다르면 해당 이름으로 바꾼다.

```sh
git fetch origin refs/heads/codex/dev-sync-release-20261219
git worktree add -b claude/shared-dev-env-20261219 ../ko-claude-shared-env FETCH_HEAD
cd ../ko-claude-shared-env
pnpm install --frozen-lockfile
bash scripts/dev/preview.sh start --operator claude
```

실행 조건과 비밀 환경변수는 [공통 환경 안내](SHARED_DEV_ENVIRONMENT_20261219.md)를 따른다. `RENDER_API_KEY`가 없는 별도 환경에는 읽기 전용 사본 열쇠와 테스트 관리자 설정만 비밀 환경변수로 주입한다. 값을 인계문이나 코드에 쓰지 않는다.

이 브랜치에는 **정확한 GET 경로와 기존 읽기 열쇠를 검증한 요청만** 점검 중에도 허용하는 수정이 들어 있다. 운영 적용 후에도 사본 수신 실패 시 예전 QA 목록으로 바꾸지 않는다. 이전 공통 개발 브랜치의 2026-12-19 화면 검사는 점검 전 15:03 UTC 사본을 사용한 기록이다. 현재 실행이 최신 운영 자료인지 `/api/preview/status`의 `mirrorSource:live`, 코드 커밋, 사본 시각으로 다시 확인한다.

비활성 콘텐츠를 플레이하려면 기본 테스트용 해제를 사용한다. 운영과 같은 비활성 차단·무작위 풀을 검사할 때는 `KO_PREVIEW_UNLOCK_HIDDEN=0`으로 새 운영 사본을 받고 실행한다. 관리자 화면 편집은 개발 DB에만 저장되고 상대 작업자 DB에는 전파되지 않는다. 코드 작업 인계 시 공통 커밋을 다시 맞춘다.
