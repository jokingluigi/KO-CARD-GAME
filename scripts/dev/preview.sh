#!/usr/bin/env bash
# 두 작업자가 같은 Node로 공통 개발 서버를 실행한다. 설치는 저장소의 .local 안에서만 한다.
set -euo pipefail
cd "$(dirname "$0")/../.."
required_version="$(tr -d '\r\n' < .node-version)"
if [[ "$(node --version 2>/dev/null || true)" != "v${required_version}" ]]; then
  runtime_root="$PWD/.local/dev-runtime/node-${required_version}"
  if [[ ! -x "$runtime_root/bin/node" ]]; then
    [[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo '이 자동 설치는 Linux x64용입니다. .node-version에 적힌 Node를 설치해 주세요.' >&2; exit 1; }
    archive="node-v${required_version}-linux-x64.tar.xz"
    mkdir -p "$runtime_root"
    download_root="$(mktemp -d)"
    trap 'rm -rf "$download_root"' EXIT
    curl -fsSL --max-time 120 "https://nodejs.org/dist/v${required_version}/${archive}" -o "$download_root/$archive"
    curl -fsSL --max-time 30 "https://nodejs.org/dist/v${required_version}/SHASUMS256.txt" -o "$download_root/checksums"
    (cd "$download_root"; awk -v file="$archive" '$2 == file {print}' checksums | sha256sum -c -)
    tar -xJf "$download_root/$archive" -C "$runtime_root" --strip-components=1
    rm -rf "$download_root"
    trap - EXIT
  fi
  export PATH="$runtime_root/bin:$PATH"
fi
command -v pnpm >/dev/null || { echo 'pnpm을 설치한 뒤 pnpm install --frozen-lockfile을 실행해 주세요.' >&2; exit 1; }
exec node --import ./docs/qa/checkpoints/20261006/qa-loader.mjs scripts/dev/preview.mjs "$@"
