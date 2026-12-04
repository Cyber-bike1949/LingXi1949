# LingXi1949

LingXi 是一套本地优先的 AI 研发工具，包含三个可以独立使用、也可以组合使用的部分：

- **LingXi 插件**：在 Obsidian 中使用本地终端、远程终端、笔记上下文和 AI CLI。
- **LingXi Remote**：连接两台设备，让控制端通过命令或 AI 工具操作被控制端上的项目。
- **自动化研发任务**：在控制端编排需求、开发、测试、CI、RC 和发布，并在 Obsidian 中查看进度。

本 README 是总入口。只使用某一部分时，进入对应章节；要完成完整流程，按“插件 → 远程设备 → 自动化任务”的顺序操作。

## 先分清设备角色

| 角色 | 作用 | 常见内容 |
| --- | --- | --- |
| **控制端** | 你操作的电脑，运行 Codex、编排器、浏览器或 Obsidian | Codex 登录、编排器、SQLite、GitHub API/Actions 凭据 |
| **被控制端** | 被远程操作的电脑，存放目标项目并执行命令 | LingXi Remote Agent、项目仓库、Node.js、测试和构建环境 |
| **Obsidian 所在端** | LingXi 插件运行的电脑 | 可以与控制端相同，也可以只是查看和操作窗口 |

远程操作的方向是：**控制端 → 被控制端**。项目文件不会因为建立连接而自动同步。

登录位置根据使用方式决定：

- Codex 在哪台机器运行，就在哪台机器登录 Codex。
- 自动化研发任务的编排器和 GitHub API 在控制端运行，所以控制端需要登录 GitHub CLI。
- 如果远程命令直接在被控制端执行 git pull、git commit、git push，被控制端也需要对应的 GitHub 凭据。
- LingXi Remote Agent 只负责远程连接和执行，不需要在被控制端登录 Codex。

## 按你的使用方式开始

| 你想做什么 | 从这里开始 |
| --- | --- |
| 只在 Obsidian 里使用本地终端和 AI | [只使用 LingXi 插件](#一只使用-lingxi-插件) |
| 从一台电脑操作另一台电脑的项目 | [只使用 LingXi Remote](#二只使用-lingxi-remote) |
| 让 Codex 自动完成开发、测试和推送 | [使用自动化研发任务](#三使用自动化研发任务) |
| 三者一起使用 | 按一、二、三顺序完成 |

---

## 一、只使用 LingXi 插件

插件适合在 Obsidian 中打开本机终端，把笔记、选中内容或文件路径交给本机的 Codex、Claude Code 或其他 AI CLI。

### 安装和首次使用

1. 打开 Obsidian“设置 → 第三方插件”。
2. 关闭安全模式。
3. 点击“浏览”，搜索 LingXi。
4. 安装并启用 LingXi1949。
5. 在命令面板运行“LingXi1949：打开终端”，选择“本机”。

Codex、Claude Code 等 AI CLI 需要在本机单独安装并登录。插件只支持 Obsidian 桌面版。

完整插件功能、远程目录树和更新说明：

- [插件中文说明](packages/obsidian-plugin/README_ZH.md)
- [插件英文说明](packages/obsidian-plugin/README.md)

### 插件开发和打包

在仓库根目录执行：

```sh
pnpm install --frozen-lockfile
pnpm build:plugin
pnpm test:plugin
```

---

## 二、只使用 LingXi Remote

Remote 适合这样的场景：

> 我在控制端操作，但项目实际位于另一台被控制端；我希望通过终端、Codex 或 Claude 操作那台设备上的项目。

### 首次连接

必须先在**被控制端**安装，再在**控制端**连接。

1. 在存放项目的被控制端执行对应系统的 Remote 一键安装命令。
2. 选择“被控制端”，等待 Agent 启动并复制连接码。
3. 在控制端执行同一安装命令，选择“控制端”。
4. 粘贴连接码，选择设备名称、被控制端工作目录和 Shell。
5. 选择配置 Codex、Claude、两者或暂不配置。
6. 让 AI 或手动终端执行只读检查，确认设备、工作目录和 Shell 正确。

工作目录必须填写**被控制端路径**，例如 Linux 的 /home/alice/my-project 或 Windows 的 C:\\Projects\\my-project，不要填写控制端路径。

安装器支持 Linux x64 和 Windows x64，会准备 Node.js 与运行依赖。完整命令、升级、网络镜像和自启动说明：

- [Remote 首次使用和手动控制](packages/remote/README.md)
- [Remote 进阶配置、AI CLI 和工具参数](packages/remote/REMOTE_TASKS.md)

### 手动远程控制

控制端打开安装目录中的 control.cmd（Windows）或 control.sh（Linux），选择被控制端后：

- 直接输入命令：命令在被控制端执行
- /ls：查看绑定目录
- /upload：从控制端上传到被控制端
- /download：从被控制端下载到控制端
- /exit：退出控制入口

传输时，“本地”指控制端，“远程”指被控制端。终端中的 cd 只影响当前终端；要改变文件工具的根目录，需要重新创建绑定。

### 通过 AI 操作被控制端

在控制端启动绑定的 AI 会话，选择设备、工作目录和 Shell，然后启动 Codex 或 Claude。建议使用这样的任务要求：

> 先确认当前 LingXi 远程设备和工作目录。本轮所有文件读取、修改和命令执行都必须在被控制端完成。完成后运行测试并报告退出码。

---

## 三、使用自动化研发任务

自动化研发任务适合这样的场景：

> 给 Codex 一份需求或缺陷文档，让它自动完成开发、独立测试、本地检查、GitHub Actions、RC 和可选发布，并保留任务证据。

当前架构：

- 编排器运行在**控制端**
- Codex 和 GitHub Actions/API 使用控制端登录状态
- Codex 通过 LingXi 连接**被控制端**执行项目操作
- 被控制端保存项目工作树和脱敏进度镜像
- Obsidian 只读显示任务进度，不替代控制端任务数据库

详细架构见[自动化研发技术架构说明](docs/研发编排-技术架构说明.md)。

### 准备条件

控制端需要：

- Node.js 24+
- Codex CLI 和 GitHub CLI
- Codex 已登录
- GitHub CLI 已登录
- 已连接的 LingXi 被控制端

检查登录：

```sh
codex login
gh auth status
```

被控制端需要已有目标项目仓库，并能执行项目测试和构建命令。自动化编排使用控制端的 GitHub 凭据；如果 AI 被配置为直接在被控制端执行 git 命令，被控制端也需要 GitHub 凭据。

### 本项目 LingXi1949 的任务示例

本项目的 v6.0 缺陷文档是：

```text
迭代\v6.0\缺陷.md
```

给 Codex：

> 检查并修复本项目迭代\v6.0\缺陷.md中的问题。完成后运行相关测试和构建，提交改动并推送到当前远程分支。不要修改无关文件。

这里的“本项目”是当前 LingXi1949 仓库；v6.0 只针对这个仓库。

### 其他项目的任务模板

```text
检查并修复本项目 <需求或缺陷文档路径> 中的问题。
完成后运行 <测试命令> 和 <构建命令>，
检查通过后提交改动并推送到当前远程分支。
不要修改无关文件。
```

换项目时，替换项目名、需求文档、测试命令和构建命令。没有指定分支时，Codex 使用当前分支；发现多个仓库、设备或分支时会先让你选择。

### 第一次配置

从示例复制项目配置：

```sh
mkdir -p ~/.lingxi-orchestrator
cp packages/orchestrator/project.example.json ~/.lingxi-orchestrator/my-project.json
```

Windows PowerShell：

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.lingxi-orchestrator"
Copy-Item .\packages\orchestrator\project.example.json "$env:USERPROFILE\.lingxi-orchestrator\my-project.json"
```

只替换仓库、设备会话、路径、测试命令、构建命令和 workflow 名称。不要提交 token、私钥或个人配置。

详细字段说明：

- [自动化研发第一次使用指南](docs/研发编排-新手使用指南.md)
- [编排器 README](packages/orchestrator/README.md)
- [项目配置 Schema](packages/orchestrator/project.schema.json)

### 预检、启动和执行

预检：

```sh
node packages/orchestrator/src/cli.mjs preflight \
  --project ~/.lingxi-orchestrator/my-project.json
```

Windows PowerShell 把项目路径换成用户目录下的 my-project.json。

预检通过后启动控制端服务：

```sh
export LINGXI_ORCHESTRATOR_TOKEN="$(openssl rand -hex 32)"
node packages/orchestrator/src/cli.mjs serve \
  --project ~/.lingxi-orchestrator/my-project.json
```

浏览器打开 http://127.0.0.1:43194/。服务默认只监听控制端本机，保持服务终端运行。

页面中填写任务标题、审批人、需求文档和测试用例，确认后创建并执行。任务阶段通常为：

```text
准备开发工作树
→ AI 开发
→ Git 提交和 SHA 校验
→ 准备测试工作树
→ 独立测试
→ 本地检查
→ GitHub Actions / E2E
→ RC 检查
→ 人工批准后发布
```

任务失败时不会自动覆盖主分支，也不会把不匹配的 CI 结果当作当前提交的证据。

命令行、恢复和发布流程见：

- [编排器 README：最小流程](packages/orchestrator/README.md#minimal-flow)
- [自动化研发第一次使用指南](docs/研发编排-新手使用指南.md)
- [自动化研发技术架构说明](docs/研发编排-技术架构说明.md)

### 在 Obsidian 查看任务

如果已使用插件连接被控制端：

1. 打开设备主页。
2. 进入“研发任务”。
3. 选择对应被控制端设备。
4. 填入项目配置中的 runtime.taskMirror.remoteFinalPath。
5. 点击刷新。

这是只读进度镜像。任务主库和调度器仍在控制端。

---

## 四、完整组合流程

1. 在 Obsidian 安装并启用 LingXi 插件。
2. 在被控制端安装 LingXi Remote Agent。
3. 在控制端连接被控制端，确认工作目录和 Shell。
4. 在运行 Codex 的控制端执行 codex login。
5. 在运行自动化编排器的控制端执行 gh auth login。
6. 确认目标项目已存在于被控制端。
7. 创建自动化项目配置并运行 preflight。
8. 启动编排器服务。
9. 用项目对应的需求文档创建任务。
10. 让 Codex 完成修改、测试、构建、提交和推送。
11. 在 Obsidian 中查看只读进度镜像。

只使用插件时，不需要 Remote 或自动化编排。只使用 Remote 时，不需要 Obsidian 或自动化编排。只使用自动化研发时，Remote 是被控制端会话的基础，Obsidian 只用于可选的进度查看。

---

## 五、遇到问题先看哪里

| 问题 | 先看 |
| --- | --- |
| 插件安装、终端、笔记上下文 | [插件中文说明](packages/obsidian-plugin/README_ZH.md) |
| Remote 安装、连接码、工作目录、Shell、传输 | [Remote README](packages/remote/README.md) |
| AI CLI 接入、MCP 工具、任务记录 | [Remote 进阶文档](packages/remote/REMOTE_TASKS.md) |
| 自动化配置、预检、任务执行 | [自动化研发第一次使用指南](docs/研发编排-新手使用指南.md) |
| 任务状态、恢复、安全和数据边界 | [自动化研发技术架构说明](docs/研发编排-技术架构说明.md) |
| 编排器命令行和 API | [编排器 README](packages/orchestrator/README.md) |

常见判断：

- Codex 无法工作：在 Codex 实际运行的控制端检查登录和 MCP 绑定。
- 无法连接设备：检查被控制端 Agent 是否在线、设备是否配对、工作目录是否存在。
- 无法推送 Git：检查实际执行 Git 的设备上的 GitHub 凭据和仓库权限。
- 测试或构建失败：把完整输出交给 Codex，要求它继续修复；不要跳过失败检查。
- Obsidian 进度不更新：检查控制端服务、被控制端连接和镜像路径。

## 六、开发者构建和验证

Node.js 24+、pnpm 10.33.4：

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
```

分别验证：

```sh
pnpm build:plugin
pnpm test:plugin
pnpm build:remote
pnpm test:remote
pnpm build:orchestrator
pnpm test:orchestrator
```

## 相关目录

- packages/obsidian-plugin：Obsidian 插件
- packages/remote：Remote Agent、控制端 CLI、MCP 和安装器
- packages/orchestrator：自动化研发任务编排器
- packages/core：共享协议、身份、配对和文件操作库
- docs：架构、上手和验证文档
