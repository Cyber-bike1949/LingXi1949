# 研发编排 Web 试验记录

日期：2026-12-05。执行环境：Windows，Node.js 24.18.0，pnpm 10.33.4。

## 本次修复

- 区分开发与测试角色的 Git 指令，测试角色不再收到提交／推送要求。
- 自动测试、直接调用 tester 和自动质量命令前后验证交付 SHA 与工作区洁净状态，发现修改时阻止继续。
- 开发修复后的测试使用新 attempt 目录，保留旧工作区，不执行删除或强制重置。
- 开启自动重试时，FIXING 可在单次调用剩余步数内继续修复，仍受三轮重试上限约束。

## 验证结果

| 检查 | 结果与范围 |
| --- | --- |
| 编排器 build | 语法检查通过 |
| 编排器 test | 77 项通过 |
| 新增真实 Git／HTTP 回归 | 初次 HTTP 测试失败后修复并达到 RC_READY；测试角色弄脏文件、改变 HEAD、质量命令修改文件、直接 tester 入口修改文件均被拦截 |
| 回归中的外部服务 | AI、传输、GitHub 使用明确的测试替身；Git worktree、提交推送到本地 bare 仓库、HTTP 请求和测试命令是真实执行 |
| Web 项目本机验证 | 6 项 HTTP 测试及构建通过 |
| 真实 GitHub CI／RC | 均通过，RC 产物下载后页面、健康检查及任务接口验证通过 |
| 真实 Codex 自动研发 | 尚未运行：可访问 Windows 设备的 Codex 未登录，当前会话本地也无可用 Codex CLI／控制端会话 |

## 独立 Web 项目

私有仓库：[lingxi-web-trial-20261205](https://github.com/Cyber-bike1949/lingxi-web-trial-20261205)。

它是无第三方运行依赖的 Node HTTP 任务清单，用于隔离试验。运行 npm test、npm run build、npm start；本机地址为 http://127.0.0.1:43195/，数据在内存中，重启会清空。

本轮验证提交：746892b7cbc3625b493dde3a199e2b5193536bba。

- [Trial CI 运行](https://github.com/Cyber-bike1949/lingxi-web-trial-20261205/actions/runs/47508313977)
- [Trial RC 运行](https://github.com/Cyber-bike1949/lingxi-web-trial-20261205/actions/runs/47508409458)

使用编排器的工作流查询逻辑，按上述完整 SHA 核验两个运行均成功。下载产物包含 server.mjs 和 public/index.html，清单 SHA-256 为 1e3422eafca60c081ccb7fdff1cc8dfdb37e4b710d56335ccaab2a4305c4bd39。

没有发布正式版本或部署公开站点；本次只做 HTTP 验证，尚未做浏览器交互测试。

## 继续真实 AI 试跑

提供可访问的、已登录 Codex 的控制端后，使用该项目 docs/next-task.md 中的“完成／取消完成任务”需求：

1. 在控制端生成真实 project.json，绑定实际 LingXi 会话，禁用正式自动发布。
2. 运行 preflight，审核需求和测试用例。
3. 通过编排器创建新任务，观察开发、独立测试、CI 和 RC，记录真实交付 SHA。
4. 验证首次成功流程后，再进行带失败注入的真实 AI 修复试验。

现有测试证明了修复逻辑与 Web／GitHub 分项链路；不能将分项结果宣称为真实 AI 端到端任务已经成功。
