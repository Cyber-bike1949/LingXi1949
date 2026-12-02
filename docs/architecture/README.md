# LingXi1949 Architecture

## Repository topology

This monorepo contains three product boundaries:

- `packages/obsidian-plugin`: the Obsidian plugin, its TypeScript UI/services, and the native PTY backend.
- `packages/remote`: the LingXi Agent, controller CLI, MCP server, installers, and remote release package.
- `packages/core`: shared protocol, identity, pairing, and filesystem operations. It must remain independent of the products that consume it.

`packages/orchestrator` is an additive local control-plane package. It stores approved task contracts and evidence, dispatches existing Remote/AI/Actions capabilities, and must not change manual control, pairing, persistent PTY, or strict AI bindings.

## Execution boundaries

```text
Obsidian plugin / task progress panel
        ↓ existing authenticated Iroh file-transfer channel (read-only status mirror)
LingXi Agent on the controlled device
        ↑ sanitized snapshots over existing LingXi session
Orchestrator on the controller (task state, locks, evidence)
        ↓                          ↓
AI CLI with existing MCP binding   GitHub Actions
        ↓                          ↓
LingXi Remote controller ─────→ Linux/Windows runners
        ↓
Remote Agent on controlled device
```

Remote sessions bind a device, work directory, and shell. Parallel development therefore uses distinct Git worktrees. The same canonical worktree must never be modified by multiple task sessions.

The orchestrator stays on the controller so Codex/Claude credentials and GitHub credentials do not need to move to the controlled device. The controlled device's existing Agent hosts only a durable, read-only task snapshot outside the project checkout. Obsidian reads it over the paired device connection; it does not make direct public HTTP requests or replace existing terminal, manual-control, or AI CLI bindings.

## Build and test boundaries

- Plugin: `pnpm build:plugin`, `pnpm lint:plugin`, `pnpm test:plugin`.
- Remote: `pnpm build:remote`, `pnpm test:remote`, `pnpm test:e2e:remote` plus Rust checks in its own package instructions.
- Core changes require validation through both plugin and Remote consumers.
- Orchestrator: `pnpm build:orchestrator`, `pnpm test:orchestrator`; its runtime requires Node 24 because it uses `node:sqlite`.

The existing GitHub workflows provide Monorepo CI, real Obsidian UI validation, and separate plugin/Remote release lines. Real UI testing is dispatch-driven and must be correlated with the precise delivery SHA.

## Release boundary

RC artifacts and formal releases are different security domains. Formal plugin tags must be stable `x.y.z`; formal Remote tags must be stable `remote-x.y.z`.  The plugin workflow validates manifest, package metadata, versions map and changelog; the Remote workflow validates Node, Rust Agent, MCP, installer and archive version metadata. Both workflows rebuild platform artifacts from the verified tag and publish non-draft GitHub Releases. Formal release credentials belong only in protected GitHub Environments. No automation may create a formal release without a recorded user approval.

## v6 Orchestrator durability and release controls

The additive `packages/orchestrator` worker persists quota waits, wake-up times, notification outbox entries, task events, and execution locks in SQLite. Task state transitions and corresponding outbox entries commit together. Quota recognition requires explicit limit evidence; ordinary process failures remain failures. A background timer wakes due quota waits and retries Feishu delivery while task subprocesses run, so long AI/Actions stages do not delay scheduling or notifications. A running task renews its per-task lease while external work is in flight, so it does not become claimable merely because an initial lease expired; if renewal fails, the runner stops before starting another stage. Worker startup runs recovery before scheduling. Read-only verification nodes (`git-verify`, `ci`, `rc`) and repeatable local quality checks (`local-verify`) return to `PENDING`; the workflow waiter re-queries the recorded SHA. Interrupted stages with ambiguous external side effects remain `UNKNOWN`, block the task, and enqueue a notification instead of being replayed.

Formal publication is controlled by the approved task contract. Release retry treats a remote tag at the already-verified SHA as an existing trigger, rejects a tag at another SHA, and records `RELEASED` only after required release workflows pass and GitHub returns a published, non-draft Release for the exact tag. The approved v6.0 baseline authorizes release after every required gate succeeds, without a second experience-approval step. When `runtime.release.autoAfterGate` is enabled, the project must explicitly set `approvedBy` as an auditable reference to that authorization; the worker records it before starting a formal release. RC creation remains downstream of required local, E2E, and Actions gates. Missing release configuration or approval reference must stop automation.

The Orchestrator package README documents configuration and operating commands. Its dashboard is an authenticated controller view; the Obsidian panel consumes only the existing encrypted file-transfer status mirror. Neither is a replacement for the task database or the LingXi device/session authorization boundary.

The Obsidian task mirror carries event IDs, timestamps, inferred stage duration, severity-relevant fields, and a bounded recent history. The read-only view filters by stage or error and supports keyword search with incremental rendering; when transfer fails it retains the last snapshot and labels the connection as interrupted with the last successful local sync time. Full events remain in controller SQLite; the device mirror intentionally reports when its event window is truncated.


Controller-local Codex sessions can be checkpointed when JSONL events expose the native thread ID. The Orchestrator writes each session ID to the task event log as it arrives and can substitute it into project-configured resume arguments on a later attempt. Native resume is opt-in and cannot be combined with ephemeral execution; approved documents and durable task events remain the fallback checkpoint. Remote AI processes still return one final LingXi result and do not stream native session identifiers.

On Linux, an approved trusted project may opt into a rootless Docker runner for local Codex stages. Each stage uses a fresh container from a pinned image. A private per-task and per-role directory retains Codex state across containers. A task-scoped Unix socket connects to the existing controller-side LingXi MCP session. The worker's GitHub and Feishu credentials and the LingXi pairing profile stay on the controller.


The task status mirror additionally scrubs common credential forms (Bearer tokens, named secrets and Feishu webhook URLs) from projected strings before transfer. This is defense in depth, not a guarantee against arbitrary secrets; the mirror continues to omit raw agent output and retains its event-field allowlist.


Each newly created task persists its project configuration in its controller SQLite record. Task execution, mirroring, and release use that task snapshot rather than the latest project file; manual remote operations check the configured executor and session. Legacy tasks without a snapshot fail closed. The snapshot pins configured session identifiers, and device identity must additionally be enforced by the LingXi session boundary. Credentials are not project configuration and must remain in environment variables or a credential store.

Persistent local AI execution requires its role-specific MCP arguments to name the configured LingXi CLI and exactly the corresponding session; mismatches and missing bindings fail before task creation or execution. The manual AI entry point uses the same frozen role configuration and rejects executable overrides. This validates configuration consistency, not the identity of a remote peer; the LingXi session boundary must still verify that identity.


New task snapshots record the LingXi session's device ID, work directory and shell. Remote command, upload, task mirror, persistent MCP and container bridge pass the recorded values to the LingXi CLI; it rejects a changed session file before connection. The SDK checks the connected peer identity, and reconnect retains the original binding. Legacy snapshots lacking these values fail closed and require reconciliation. This does not replace real cross-device or service-restart acceptance.


Remote-path approvals record a device ID, paths, approval metadata, and byte hashes. The controller downloads each document through the pinned session into a private temporary directory, verifies its bytes, and removes the temporary files. Each task stage and release action repeats the verification; a mismatch or inaccessible source blocks the task. The historical local-body intake continues to use private task document copies and does not verify an external source path.

The sanitized task mirror exposes remote approval device ID, document paths, hashes and approval time so the Obsidian task view can display them. It does not include the approved document bodies; the view can retrieve and preview the file through the matching paired device after verifying its approved hash; it does not approve or edit files.

Windows Agent bindings may use extended-length drive or UNC paths. Remote document containment comparisons normalize those prefixes before checking the requested path; device namespace paths are rejected. The original bound directory still governs remote file access.

The task mirror preserves explicit event level and component fields through the existing sanitized allowlist. The Obsidian view intersects category, level, component and keyword filters; missing level/component metadata is selectable as unrecorded rather than inferred. Filtering does not change controller logging or recover events outside the bounded mirror.

Approved-document preview keeps read/verification progress and final success or failure beside its action, in addition to transient notices. Content is still displayed only after the approved hash matches.

Event filters also intersect the explicit stage kind, so users can select one stage rather than only the stage-event category. Missing stage metadata remains visibly unrecorded.

The controller exposes GET /tasks/:id/events?after=<event-id>&limit=100 under the existing API authentication. Pages retain stable event IDs and sanitize data with the same public event projection. Cursors resolve only within their task; pages follow insertion order and can poll for later appends. The page size is bounded to 100. This controller endpoint is not yet wired to the device mirror or Obsidian historical-event transport; the 100-event mirror limitation remains.

Task publication now projects all retained structured events into sanitized files of at most 100 events and 512 KiB each. Each task mirror lists content hashes and paths; pages publish before the main mirror. Obsidian reads one page on demand over its paired connection, verifies the hash and task ID, merges by event ID and updates filter choices while rendering at most the selected page size. The bounded recent-event mirror remains the initial view. Automatic reconnect catch-up and controller-to-device worker acceptance remain outstanding. After publishing the index, retention cleanup removes unreferenced generated pages older than 24 hours only for task owners present in the current index. Current references, recent files, other tasks and unrelated files are preserved; a symbolic-link archive directory is not traversed. Cleanup failure is recorded as a task event.

The Obsidian snapshot fallback is scoped to device ID, mirror path and data type. A failed read from a different source cannot render the previous source cache, and a response arriving after source selection changes is discarded.
