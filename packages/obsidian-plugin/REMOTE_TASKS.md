> 5.0 提示：本文保留 4.0 接口与历史使用说明。远程组件已移至 [LingXiRemote](https://github.com/Cyber-bike1949/LingXiRemote)，新版安装请使用该项目 README 中的 setup 脚本。

# 远程模型任务（4.0）

首次配置请先阅读 [A、B、C 三端首次使用指南](https://github.com/Cyber-bike1949/LingXi1949/blob/main/docs/remote-tasks-first-run.zh-CN.md)，按设备和顺序完成安装、配对、模型配置与验证。本文保留工具参数、限制和开发验证说明。

A 的 Obsidian 是操作窗口，B 运行 Codex/Claude 与 `lingxi-mcp`，C/D 运行升级后的 LingXi Agent。B 直接连接目标设备；文件不自动同步到 B。

## 安装与首次使用

B 需要 Node.js 24（使用内置 SQLite）、pnpm 和本仓库。C 需要本版本 Agent，不需要模型 CLI。

也可下载 Release 中的 `lingxi-mcp-4.0.0.tar.gz`，解压后执行 `npm install --omit=dev`，再直接运行下方 `node packages/lingxi-mcp/cli.mjs ...` 命令。发行包已经包含 SDK 构建产物，无需 pnpm 或 Rust；目标 C 的 Agent 使用 Release 中对应平台的二进制。

```sh
pnpm install --frozen-lockfile
pnpm build:mcp
cargo build --release --locked --manifest-path agent/Cargo.toml
```

将构建好的 Agent 部署到 C，按既有方式启动并取得连接码。以下命令在 B 的终端执行（可以从 A 的灵犀终端输入）：

```sh
node packages/lingxi-mcp/cli.mjs init
node packages/lingxi-mcp/cli.mjs pair --name C --ticket-file /path/to/c-ticket.txt
node packages/lingxi-mcp/cli.mjs devices --probe true
node packages/lingxi-mcp/cli.mjs select --device DEVICE_ID --workdir /workspace/app --shell /bin/bash
```

`pair` 保存连接码中的设备身份；`select` 实际连接並檢查工作目錄和 Shell，返回新的 `session`。該選擇不可變，模型工具沒有切換設備的參數。Windows 目標應提供 Shell 的絕對路徑，例如 `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`。

默認數據目錄是 B 的 `~/.lingxi-mcp`；所有命令支持 `--home /absolute/path`。`profile.json` 保存 B 自己的控制端身份與配對設備；不會讀取 A 的 Obsidian 身份。連接碼沿用既有 LingXi 信任語義，不是新增的雙向人工批准或設備 ACL。

既有 Agent 同時只允許一個控制連接。B 連接 C 前，需要先關閉 A→C 的連接；A→B 的終端可以繼續使用。不同模型會話可分別綁定 C、D 並發；同一目標同時只運行一個命令，衝突返回 `DEVICE_BUSY`。同一個 selection 不可被兩個 MCP 進程同時打開。

## 接入模型 CLI

先生成包含實際 Node 與腳本絕對路徑的配置資料：

```sh
node packages/lingxi-mcp/cli.mjs config --session SESSION_ID
```

Codex 的配置放在 B 的 `~/.codex/config.toml`，例：

```toml
[mcp_servers.lingxi]
command = "/absolute/path/to/node"
args = ["/absolute/path/to/LingXi1949/packages/lingxi-mcp/cli.mjs", "serve", "--session", "SESSION_ID"]
startup_timeout_sec = 180
tool_timeout_sec = 3660
```

也可用 `codex mcp add lingxi -- /absolute/path/to/node /absolute/path/to/LingXi1949/packages/lingxi-mcp/cli.mjs serve --session SESSION_ID` 註冊，再調整上述超時。使用 `/mcp` 檢查連接。配置格式和超時字段依據 [Codex 官方 MCP 文檔](https://developers.openai.com/codex/mcp)。

Claude Code 在 B 註冊：

```sh
claude mcp add --transport stdio lingxi -- /absolute/path/to/node /absolute/path/to/LingXi1949/packages/lingxi-mcp/cli.mjs serve --session SESSION_ID
```

也可將 `config` 輸出中的 `mcpServers` 對象寫入項目 `.mcp.json`。通過 `/mcp` 查看連接；註冊參數依據 [Claude Code 官方 MCP 文檔](https://code.claude.com/docs/en/mcp)。兩種 CLI 的真實模型登錄與完整任務測試仍需在用戶環境完成，現在驗收覆蓋標準 MCP 協議客戶端。

給模型的任務建議明確寫出：“先調用 remote_target 確認目標。本輪所有文件和命令僅通過 lingxi 的 remote_* 工具執行，不能用本地工具代替。讀取文件、完成修改並運行測試，最後報告 taskId 和退出碼。”MCP 只能約束自己的遠程工具，無法禁用模型 CLI 自帶的本地 Shell/文件工具。

## 工具與結果

| 工具 | 必填參數 | 行為 |
| --- | --- | --- |
| `remote_target` | 無 | 當前設備身份、目錄、Shell、連接狀態 |
| `remote_read` | `requestId`, `path` | 讀取 UTF-8 文件 |
| `remote_write` | `requestId`, `path`, `content` | 原子創建/覆蓋，父目錄須已存在 |
| `remote_delete` | `requestId`, `path` | 刪除文件或空目錄，不遞歸刪除 |
| `remote_list` | `requestId`, `path` | 列目錄；根目錄使用 `.` |
| `remote_exec` | `requestId`, `command` | 在固定目錄與 Shell 執行；可傳 `timeoutMs` |
| `remote_tasks` | 可選 `taskId` | 當前 selection 的最近 100 條任務或單任務詳情 |
| `remote_cancel` | `taskId` | 請求取消；以最終 `CANCELLED` 為確認 |

每個操作保存 taskId、設備、會話、綁定版本、目標路徑/命令、時間、狀態、stdout/stderr 和結果。`requestId` 相同且內容相同返回原記錄，內容不同返回衝突；想手動重試須使用新 requestId。取消也支持 MCP `notifications/cancelled`。進度以 MCP progress 通知回傳；客戶端未請求進度時仍記錄輸出。

文件限制 128 KiB UTF-8，目錄最多 1000 項，命令輸出最多 1 MiB，默認超時 120 秒、最大一小時。超限有明確錯誤；不靜默截斷為成功。命令為非交互執行，stdin 关闭。文件路徑限制在綁定目錄內，拒絕 `..` 和符號鏈接越界；Shell 命令以當前用戶權限運行，工作目錄不是操作系統沙箱。不要將路徑檢查當作抵禦同一用戶並發替換目錄的隔離機制。

正常退出碼 0 為 `SUCCESS`，非零為 `FAILED`；取消為 `CANCELLED`，超時為 `TIMED_OUT`，超量輸出為 `OUTPUT_LIMIT`，斷線或結果無法確認為 `UNKNOWN`。Unix 終止獨立進程組，Windows 使用 Job Object。主動脫離進程組/Job 的守護程序不屬於支持的命令生命週期。

## 查看記錄與恢復

```sh
node packages/lingxi-mcp/cli.mjs tasks
node packages/lingxi-mcp/cli.mjs tasks --session SESSION_ID
```

B 的 `tasks.sqlite` 為完整記錄，`tasks.json` 為最近 30 條任務的輕量快照（每個輸出流只保留末尾 512 字符）。A 的 Obsidian 命令面板選擇“遠程模型任務”，選 B，再填寫 B 的 `tasks.json` 絕對路徑即可查看。此入口復用 A→B 的文件傳輸，不轉發 B→C 的執行。

連接斷開後當前操作保留已收輸出、標為 UNKNOWN；服務不自動重連或重放。重新啟動相同 selection 會建立新的遠程會話，舊的 QUEUED/RUNNING 記錄恢復為 UNKNOWN；已記錄 requestId 繼續去重。快照有保存時間，B 異常退出時舊快照可能仍顯示 RUNNING，需結合連接情況判斷，不能視作實時狀態。

## 開發驗證

```sh
pnpm build:mcp
pnpm test:mcp
cargo test --manifest-path agent/Cargo.toml
cargo build --manifest-path agent/Cargo.toml
node packages/lingxi-mcp/e2e.mjs
pnpm lint:obsidian
pnpm build
pnpm test:remote
pnpm test:terminal
```

`e2e.mjs` 在臨時配置目錄啟動兩個真實 Rust Agent 和兩個 Node MCP 控制端，通過 loopback QUIC 檢查身份、設備隔離、文件、命令、取消和斷線。不訪問用戶真實項目，不調用付費模型。測試結果與未測項見 [實施記錄](IMPLEMENTATION_4.0.md)。
