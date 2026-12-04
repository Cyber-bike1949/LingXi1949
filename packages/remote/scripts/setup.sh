#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo '当前支持 Linux x64；Windows 请用 setup.ps1' >&2; exit 1; }
VERSION=v24.22.1
RUNTIME="$ROOT/.runtime"
if ! command -v node >/dev/null || ! node -e 'if(+process.versions.node.split(".")[0]<24)process.exit(1)' || ! command -v npm >/dev/null; then
  mkdir -p "$RUNTIME"
  if [[ ! -x "$RUNTIME/node-$VERSION-linux-x64/bin/node" ]]; then
    STAGE="$(mktemp -d "$RUNTIME/download.XXXXXXXX")"
    trap 'rm -rf -- "$STAGE"' EXIT
    ASSET="node-$VERSION-linux-x64.tar.xz"
    NODE_MIRRORS="${LINGXI_NODE_MIRRORS:-${LINGXI_NODE_MIRROR:-https://nodejs.org/dist}}"
    IFS=',' read -r -a NODE_BASES <<< "$NODE_MIRRORS"
    download_node_file() {
      local file="$1" base
      for base in "${NODE_BASES[@]}"; do
        base="${base%/}"
        if curl --proto '=https' --tlsv1.2 -fsSL --retry 5 --retry-all-errors --connect-timeout 20 --max-time 600 "$base/$VERSION/$file" -o "$STAGE/$file"; then return 0; fi
      done
      echo "无法下载 Node.js $file；请设置 LINGXI_NODE_MIRRORS 为可访问的 Node 镜像（逗号分隔）。" >&2
      return 1
    }
    download_node_file "$ASSET"
    download_node_file SHASUMS256.txt
    (cd "$STAGE" && grep "  $ASSET$" SHASUMS256.txt | sha256sum -c -)
    tar -xJf "$STAGE/$ASSET" -C "$RUNTIME"
  fi
  export PATH="$RUNTIME/node-$VERSION-linux-x64/bin:$PATH"
fi
cd "$ROOT"
if ! node -e "require('@number0/iroh')" >/dev/null 2>&1; then
  NPM_ARGS=(ci --omit=dev --ignore-scripts --no-audit --no-fund --fetch-retries 5 --fetch-retry-mintimeout 2000 --fetch-retry-maxtimeout 30000)
  [[ -z "${LINGXI_NPM_REGISTRY:-}" ]] || NPM_ARGS+=(--registry "$LINGXI_NPM_REGISTRY")
  npm "${NPM_ARGS[@]}"
fi
node -e "require('@number0/iroh')"
exec node scripts/setup.mjs "$@"
