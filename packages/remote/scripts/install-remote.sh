#!/usr/bin/env bash
set -euo pipefail
VERSION="${LINGXI_REMOTE_VERSION:-5.0.10}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'Invalid LINGXI_REMOTE_VERSION' >&2; exit 1; }
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo '仅支持 Linux x64；Windows 请使用 install-remote.ps1。' >&2; exit 1; }
for tool in curl tar sha256sum mktemp xz; do
  command -v "$tool" >/dev/null || { echo "请先安装 $tool" >&2; exit 1; }
done
BASE="${LINGXI_REMOTE_HOME:-$HOME/.local/share/lingxi-remote}"
mkdir -p "$BASE"
BASE="$(cd -- "$BASE" && pwd -P)"
DEST="$BASE/$VERSION"
LOCK="$BASE/$VERSION.lock"
mkdir "$LOCK" 2>/dev/null || { echo "安装正在进行；如已中断，请移除 $LOCK 后重试。" >&2; exit 1; }
STAGE=''
cleanup() {
  [[ -z "$STAGE" ]] || rm -rf -- "$STAGE"
  rmdir -- "$LOCK"
}
trap cleanup EXIT
if [[ ! -e "$DEST" ]]; then
  STAGE="$(mktemp -d "$BASE/.download.XXXXXXXX")"
  ASSET="lingxi-remote-$VERSION-linux-x64.tar.gz"
  OFFICIAL_BASE="https://github.com/Cyber-bike1949/LingXi1949/releases/download/remote-$VERSION"
  MIRRORS="${LINGXI_REMOTE_MIRRORS:-${LINGXI_REMOTE_MIRROR:-$OFFICIAL_BASE}}"
  IFS=',' read -r -a MIRROR_BASES <<< "$MIRRORS"
  download_release_file() {
    local file="$1" base
    for base in "${MIRROR_BASES[@]}"; do
      base="${base%/}"
      if curl --proto '=https' --proto-redir '=https' --tlsv1.2 -fSL --retry 5 --retry-all-errors --connect-timeout 20 --max-time 600 "$base/$file" -o "$STAGE/$file"; then return 0; fi
    done
    echo "下载失败：$file。请检查网络，或设置 LINGXI_REMOTE_MIRRORS 为可访问的 Release 下载根地址（逗号分隔）。" >&2
    return 1
  }
  echo "正在下载 LingXi Remote $VERSION…"
  download_release_file "$ASSET"
  download_release_file "$ASSET.sha256"
  read -r EXPECTED NAME < "$STAGE/$ASSET.sha256"
  [[ "$EXPECTED" =~ ^[0-9a-fA-F]{64}$ && "$NAME" == "$ASSET" ]] || { echo 'Invalid checksum file' >&2; exit 1; }
  printf '%s  %s\n' "$EXPECTED" "$ASSET" | (cd "$STAGE" && sha256sum -c -)
  mkdir "$STAGE/package"
  tar -xzf "$STAGE/$ASSET" -C "$STAGE/package"
  [[ -f "$STAGE/package/scripts/setup.sh" && -f "$STAGE/package/scripts/setup.mjs" && -f "$STAGE/package/bin/lingxi1949" ]] || { echo 'Incomplete platform package' >&2; exit 1; }
  printf '%s\n' "$EXPECTED" > "$STAGE/package/.lingxi-installed"
  mv -T -- "$STAGE/package" "$DEST"
elif [[ ! -f "$DEST/.lingxi-installed" || ! -f "$DEST/scripts/setup.sh" || ! -f "$DEST/scripts/setup.mjs" || ! -f "$DEST/bin/lingxi1949" ]]; then
  echo "目录 $DEST 已存在但不是此脚本安装的完整包；请设置 LINGXI_REMOTE_HOME 为其他目录。" >&2
  exit 1
fi
# Repair only the published 5.0.0 startup files; preserve identity and configuration.
if [[ "$VERSION" == 5.0.0 ]]; then
  FIX_URL="https://raw.githubusercontent.com/Cyber-bike1949/LingXi1949/main/packages/remote"
  while read -r HASH FILE; do
    if [[ -f "$DEST/$FILE" ]] && printf '%s  %s\n' "$HASH" "$DEST/$FILE" | sha256sum -c - >/dev/null 2>&1; then continue; fi
    [[ -n "$STAGE" ]] || STAGE="$(mktemp -d "$BASE/.repair.XXXXXXXX")"
    PATCH="$STAGE/$(basename "$FILE").fixed"
    curl --proto '=https' --proto-redir '=https' --tlsv1.2 -fsSL --retry 2 --connect-timeout 20 --max-time 120 "$FIX_URL/$FILE" -o "$PATCH"
    printf '%s  %s\n' "$HASH" "$PATCH" | sha256sum -c -
    mv -f -- "$PATCH" "$DEST/$FILE"
  done <<'LINGXI_FIXES'
b041884a67e66704245efb74d54610ee4160217f5162fe7dae381b12f6082fbe package-lock.json
af91aada3fcb31985cdce0a607f6ad39d754bc339ded986762a72be4745a5f90 scripts/setup.sh
745548a7c7203658ba4e05c4e7f9f0a93beb2b1a820ac2b4604b2d8fc1ef934a control.sh
d568a57615a60479cce48f76da2f557ae8a38126a366bc60ef0f3649019951a2 packages/lingxi-mcp/cli.mjs
c3658b2d1a0faf1ba9bdf862e1738b9235c690396a964f427ac78a4551822d63 packages/lingxi-mcp/strict-ai.mjs
b8cb10aaa46faed3413b2d0f7ec67a58b8d3e25e800c7392cee0c55d03a69d03 packages/lingxi-mcp/terminal-binding.mjs
30a738482add2281aad9c095bdd70b1d26cd5dba9543bf8ba8301e900f8082ec packages/lingxi-mcp/ai-bridge.mjs
e8a9f261238f46515ce07efb85dab98df7d2db73e271e4b4634552e09d3d4bd0 packages/lingxi-mcp/mcp-socket-proxy.mjs
LINGXI_FIXES
  chmod +x "$DEST/control.sh" "$DEST/scripts/setup.sh"
fi
echo "安装目录：$DEST"
printf '日常手动控制：bash %q\n' "$DEST/control.sh"
# Run from a file, preserving stdin for the interactive setup wizard.
bash "$DEST/scripts/setup.sh" "$@"
