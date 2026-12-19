# Claude 인계 — 운영 기준 공통 개발 환경

- 인계 브랜치: `codex/shared-dev-env-20261219`.
- 기준 운영 커밋: `1e8fd2ea206c1a7a48d0999da418cb3bdfc285a0`.
- Codex의 기존 미배포 튜토리얼·지속 표기·프레임 작업 7개 커밋을 보존한 상태다. 운영과 같은 커밋으로 보지 말고 `/api/preview/status`의 코드/콘텐츠 버전을 구분한다.
- 운영 배포·운영 DB 변경·Render 설정 변경은 하지 않았다.

기존 작업을 보존하고 별도 체크아웃에서 실행한다. `origin`은 이 저장소의 GitHub remote를 뜻하며 환경에 따라 remote 이름이 다르면 해당 이름으로 바꾼다.

```sh
git fetch origin refs/heads/codex/shared-dev-env-20261219
git worktree add -b claude/shared-dev-env-20261219 ../ko-claude-shared-env FETCH_HEAD
cd ../ko-claude-shared-env
pnpm install --frozen-lockfile
bash scripts/dev/preview.sh start --operator claude
```

실행 조건과 비밀 환경변수는 [공통 환경 안내](SHARED_DEV_ENVIRONMENT_20261219.md)를 따른다. `RENDER_API_KEY`가 없는 별도 환경에는 읽기 전용 사본 열쇠와 테스트 관리자 설정만 비밀 환경변수로 주입한다. 값을 인계문이나 코드에 쓰지 않는다.

중요: 현재 운영 점검 모드는 사본 요청도 503으로 막고 있다. 이 브랜치에는 **정확한 GET 경로와 기존 읽기 열쇠를 검증한 요청만** 점검 중에도 허용하는 수정이 들어 있다. 해당 운영 수정의 배포 또는 점검 해제 전에는 신규 자동 수신이 막힐 수 있다. 완료했다고 임의로 우회하거나 예전 QA 목록으로 바꾸지 않는다. 2026-12-19 화면 검사는 점검 전에 정상 수신한 15:03 UTC 사본을 명시적으로 사용했으며, 신규 운영 자료와 비교한 결과로 간주하지 않는다.

비활성 콘텐츠를 플레이하려면 기본 테스트용 해제를 사용한다. 운영과 같은 비활성 차단·무작위 풀을 검사할 때는 `KO_PREVIEW_UNLOCK_HIDDEN=0`으로 새 운영 사본을 받고 실행한다. 관리자 화면 편집은 개발 DB에만 저장되고 상대 작업자 DB에는 전파되지 않는다. 코드 작업 인계 시 공통 커밋을 다시 맞춘다.
