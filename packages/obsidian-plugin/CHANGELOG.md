## [5.0.16] - 2026-12-13

### Fixed
- Prevent inherited letter spacing from distorting terminal character-width measurements.

## [5.0.15] - 2026-12-13

### Fixed
- Register the device pairing view so the Add Device page opens instead of being marked inactive.

## [5.0.14] - 2026-12-10

### Changed
- Remove the optional automated orchestration workflow from the plugin and its task-progress UI.
- Preserve existing terminal, pairing, Remote MCP, and direct AI CLI functionality.

## [5.0.13] - 2026-12-01

### Fixed
- Package Windows Remote release archives with a relative tar output path so Git Bash does not interpret the destination as a remote host.

## [5.0.12] - 2026-11-20

### Fixed
- Keep AI-bound terminals available in the note send picker before the plugin has connected directly to the bound device.
- Connect using the active AI session ticket before transferring notes and linked notes; report connection failures without sending to the controller instead.
- Capture the selected target device and working directory together to prevent mismatches if the AI binding changes while the picker is open.
- Allow the Linux Agent service installer to reuse the invoking user when projects are stored in that user's home, avoiding a mismatched dedicated service account.
- Clarify the persistent service account selected by the installer.

## [5.0.11] - 2026-11-20

### Fixed
- Send notes from the note toolbar to the device bound to the active AI CLI session, including local terminals with a remote binding.
- Refresh the directory tree after confirmed transfers while preserving expanded folders and modification markers.
- Discard stale directory responses and callbacks from disposed watchers so older listings cannot overwrite newer results.

## [5.0.10] - 2026-11-19

### Fixed
- Connect the directory tree with the active AI session ticket even when the target is absent from the plugin pairing list; preserve existing device identities and configuration.
- Wait for concurrent connection attempts and report directory connection errors without the unrelated send-note prompt.

## [5.0.9] - 2026-11-19

### Added
- Show the bound remote device's working directory in the local AI CLI terminal and route note transfers to that device for the duration of the AI session.

## [5.0.8] - 2026-11-19

### Fixed
- Use Obsidian's network request path for native runtime downloads so configured proxy access works.
- Install each version of the remote terminal runtime to a separate file, avoiding Windows `EPERM` errors when an older native module is locked.

## [5.0.7] - 2026-11-19

## [5.0.6] - 2026-11-12

- Prepared the plugin release metadata for 5.0.6.

## [5.0.3] - 2026-11-10

- Fixed Linux Agent installation on hosts where `/tmp` is mounted with `noexec` by staging the verified download in the invoking user's cache directory.
- Simplified the Linux persistent-service installation command to a single pipeline.

## [5.0.2] - 2026-11-10

- Added a Linux x64 one-command Agent installation mode that creates a dedicated system user and a persistent, auto-starting systemd service.
- Documented how to retrieve the Agent connection code from the service journal, choose a dedicated account, or use the current-user foreground mode.

## [5.0.1] - 2026-11-09

- Republished the Obsidian release assets to recover reliable Community Plugins installation after an intermittent GitHub Release asset delivery failure.

## [5.0.0] - 2026-11-06

- 将主控端、Agent、MCP 和远程发布移至独立 LingXiRemote 项目。
- 将帧协议、配对身份模型及 Rust 文件操作抽离至 LingXiCore，插件采用固定来源快照。
- 增加 Linux/Windows 真实 Obsidian 界面自动化脚本、逐项报告与失败截图。
- 保留插件标识、配置和已有设备记录；正式标签与发布待确认。
- 修复插件热更新后，旧终端视图缺少目录刷新方法而将“复制到 Vault”误报为失败的问题。

# Changelog

All notable changes to LingXi1949 will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- Added the root-level `versions.json` required by the Obsidian Community Plugins installer when resolving a compatible release.

### Added
- Added current-user Linux x64 and Windows x64 installers for B (Agent + MCP) and C (Agent), pinned to the published 4.0.0 assets, with SHA-256 checks, staged activation, stable launchers, and no automatic identity or service changes.
- Added cross-platform installer smoke checks and first-run one-command installation instructions. B requires an existing Node.js 24+ installation with npm.

## [4.0.0] - 2026-10-24

### Added
- Added `lingxi-mcp` for fixed-device remote file and command tools, persistent SQLite task history, request deduplication, cancellation and explicit unknown outcomes on disconnect.
- Added structured Agent task streams on the existing Iroh connection, with separate stdout/stderr, exit codes, bounded file access and atomic writes.
- Added the remote model task command in Obsidian to inspect task snapshots from the model host through the existing file transfer connection.
- Added a headless remote SDK, Codex and Claude configuration instructions, a standalone MCP archive, and two-Agent cross-language integration tests.

### Limitations
- The MCP host requires Node.js 24. Existing Agents must be upgraded; one controller connection and one active command per target are supported.
- Windows runtime behavior, physical cross-network/relay sessions, the Obsidian desktop UI and authenticated model CLI workflows require user-environment acceptance testing; see `IMPLEMENTATION_4.0.md`.

## [2.1.0] - 2026-09-24

### Added
- Added built-in installation command groups for Claude Code, Codex, and OpenCode, with platform and shell selection and editable copies.
- Added directory-tree deletion with confirmation and internal drag-to-move for compatible local helpers and remote agents, backed by shared file-operation validation and operation receipts.
- Added a fixed feedback website shortcut in the device home header; opening it sends only the plugin version, language, and local operating system as URL parameters.

### Fixed
- Open the dedicated feedback form directly from the device home shortcut.
- Resolve remote home aliases before file-operation validation so deletion and moves work from `~`.
- Reveal moved files after loading the destination and retain capability failure codes in directory-tree hints.

### Changed
- Reworked the Linux x86_64 Agent installer to install a pinned release for an ordinary user selected with `--user`, verify the download checksum, and restore the previous installation when activation fails.

## [2.0.2] - 2026-09-16

### Fixed
- Removed the redundant word "Obsidian" from the plugin description to satisfy the Community Plugins directory guidelines.

## [2.0.1] - 2026-09-16

### Changed
- Simplified the English and Chinese README feature overviews by removing the duplicated highlight galleries and using concise feature-section headings.

## [2.0.0] - 2026-09-16

### Added
- Added an optional directory metadata API for local files and agents that negotiate metadata version 1; older agents retain directory listing support. Directory rows now show the modification time after a guarded 500 ms hover, with collision-aware placement that avoids covering file names.
- Added a command-group manager for viewing, renaming, adding, editing, reordering, and deleting saved command steps.
- Directory-tree same-name conflict handling is now configurable: a new "Overwrite same-name files" setting (on by default) makes a tree-to-vault drop overwrite an existing same-name file in place instead of appending "(2)"; turning it off keeps the previous append-a-suffix behavior. Applies to files inside a dropped folder too.
- Double-clicking a file row in the terminal's directory tree now inserts that file's path into the agent-cli input at the cursor, as a faster alternative to dragging the row there.
- Directory-tree and remote-drop transfers now show an immediate "Transferring…" notice with a running file count, and reject a repeat drag/drop of the same source while a transfer for it is still in flight.
- The two "send to terminal" entries (right-click "send to terminal and execute", note toolbar button) now also collect notes that link back to the note being sent, recursively, in addition to the existing forward-link walk - configurable via the new "Include backlinked notes when sending to terminal" setting (on by default). Menu/tooltip text now discloses that linked notes are included, the success notice reports the actual file count sent, and a confirmation dialog gates the send once the collected file count or total size exceeds a configurable threshold (default 20 files / 20 MB).

### Fixed
- README highlight screenshots now use a stable, clickable gallery instead of browser-dependent grouped disclosure widgets; the feature summary now focuses on the user problems each capability solves.
- Clickable device-card and terminal controls now consistently show a pointer cursor.
- Dropping a Vault note onto a file in the terminal directory tree now copies it to that file's containing directory instead of falling back to the tree root.
- Shortcut-group replay now waits for Codex permission UI milestones, confirms the Full Access warning when requested, and closes the replay status bar after successful completion. Steps without an output match use a configurable fallback delay (default 160 ms).
- Failed file-end validation or file creation no longer counts as a completed agent transfer file.
- Directory list and metadata requests time out after 10 seconds and close late-opened streams without sending a stale request.
- Production builds dispose the esbuild context instead of forcing process exit while its service is still active.
- Explain that another controller already occupies the remote agent when a connection is refused, and state that simultaneous connections from multiple devices are not currently supported.
- Dragging a folder (empty, or containing only subfolders) from the terminal's directory tree onto the Vault no longer fails with "复制到 Vault 失败：PULL_FAILED: nothing to send"; the vault folder is created and populated correctly, including nested subfolders that didn't exist yet. The reverse direction (dropping an empty Vault folder onto the terminal tree) now creates the matching empty directory instead of silently doing nothing. Dragging a folder onto a device still running a pre-upgrade agent now shows an explicit "please upgrade the agent" notice instead of the old generic error.

### Changed
- Reorganized device cards, shortcut split buttons, the terminal toolbar, and the history dialog so primary actions and management actions have clear, consistent locations.
- Renamed the remote terminal agent from `termesh-agent`/`TermeshAgent` to `lingxi1949`/`LingXi1949` (binary, config directory, systemd service, lock file, default device name, install script, release assets). Upgrading is transparent: the agent migrates its old config directory - including the Ed25519 device identity - to the new location on first run, so paired devices do not need to re-pair. Internal-only identifiers (CSS classes, the device-home view type, the plugin-ID allowlist) intentionally keep their historical `termy`/`termesh` values for backward compatibility and are not part of this rename.

### Removed
- Removed the per-device "Configure Agent" / "Launch \<agent\>" flow from the device home cards (auto-installing and auto-launching a configured CLI agent on a remote device). The status bar's local AI-launcher menu (install/launch a coding-agent CLI in the current terminal) is unaffected.

## [1.6.5] - 2026-08-31

### Changed
- Expanded the Chinese and English usage guides with screenshots for drag-and-drop file transfer and one-click note transfer.
- Replaced the embedded operation video with an animated GIF so the demonstration displays and plays reliably on GitHub.

## [1.6.4] - 2026-08-30

### Added
- Added streamlined Chinese and English usage guides with screenshots and video demonstrations for local and remote terminal workflows.

### Changed
- Updated the plugin logo and applied it consistently across the ribbon, status bar, settings, note toolbar, and context menu.

## [1.6.3] - 2026-08-27

### Changed
- Reframed the community plugin description and README overview around concrete before/after pain points (note-to-terminal-AI context handoff, multi-device terminal management, repeated workflows, file-reference navigation) instead of a technical feature list, so the marketplace listing communicates value at a glance.
- Corrected the README installation section, which still said the plugin was awaiting Community Plugins directory approval — it is now listed.

## [1.6.2] - 2026-08-26

### Changed
- Renamed the public plugin display name from LingXi back to **LingXi1949**. The community plugin ID stays `lingxi-bridge` (unaffected — plugin IDs can't contain digits).

## [1.6.1] - 2026-08-26

### Fixed
- Changed the Obsidian community plugin ID from `lingxi1949` to `lingxi-bridge`. Plugin IDs may only contain lowercase letters and hyphens, so the digits in `lingxi1949` made it invalid.

### Changed
- Simplified the public plugin name from LingXi1949 back to **LingXi**; only the community plugin ID keeps the `lingxi-bridge` disambiguation.

## [1.6.0] - 2026-08-26

### Changed
- Renamed the plugin to LingXi1949 (Obsidian community plugin ID `lingxi1949`), replacing the `Lingxi`/`lingxi` name and ID from 1.5.0 because that name/ID was already taken. Internal protocol, binary, and service identifiers remain `termy`/`termesh` for compatibility; only the plugin's public name, ID, and repository references changed.

## [1.5.0] - 2026-08-23

### Changed
- Renamed the plugin to Lingxi (Obsidian community plugin ID `lingxi`), replacing the previous `termesh` listing. The old repository behind the `termesh` listing was deleted, which caused Obsidian's directory sync to delist the plugin; rather than fight to recover that listing, the plugin is re-launching under a new name and ID. Internal protocol, binary, and service identifiers remain `termy`/`termesh` for compatibility; only the plugin's public name, ID, and description changed.
- Updated the manifest and package description to describe the plugin's positioning: bridging Obsidian notes to AI agents with rich markdown and linked context, instead of a single flat prompt box.

## [1.4.6] - 2026-08-16

### Changed
- Download the fixed-version iroh native runtime from unpkg first, with jsDelivr and GitHub Releases as fallbacks, improving first-use reliability on networks where GitHub is slow or unavailable.
- Show native-runtime download, retry, verification, and completion progress in notices and on the connecting device card.

### Fixed
- Added bounded network timeouts and transport fallback so a stalled native-runtime download no longer leaves device pairing stuck indefinitely at zero percent.
- Verify downloaded runtime files against bundled SHA-256 hashes without making a separate checksum request.

## [1.4.5] - 2026-08-16

### Added
- Added two new ways to send a note to a connected terminal: right-click a note to send it and have the terminal's agent execute it, or use the new toolbar button in the note view. Both recursively collect every note the note links to (and their attachments), not just the note itself.
- Added a one-line remote install for the Ubuntu agent (`curl -fsSL .../install-linux.sh | bash`): it downloads and verifies the latest release binary, installs the systemd user service, and starts it, printing the connection code at the end without further manual steps.

### Changed
- Double-clicking `termy-agent.exe` on Windows now starts the agent directly (equivalent to `termy-agent.exe run`) and keeps the console window open, instead of closing immediately with a missing-subcommand error.

### Fixed
- Fixed Community Plugins and BRAT installations being unable to add remote devices. Termesh now automatically downloads and verifies the platform-native iroh runtime on first use, while complete platform packages remain available for offline installation.

## [1.4.4] - 2026-08-15

### Fixed
- Updated the manifest description to satisfy Obsidian community scanner requirements.
- Added a descriptive rationale to the `no-control-regex` directive in remote path safety validation so automated source checks pass.

## [1.4.3] - 2026-07-31

### Fixed
- Fixed GitHub Release creation for private repositories whose plan does not support build provenance attestations.

## [1.4.2] - 2026-07-31

### Added
- Added a responsive device home that lists the local device and paired remote devices, refreshes live connection state, and opens device-specific terminal tabs.
- Added device pairing, disconnect, and removal flows to the device home, plus a home button in every terminal.
- Added terminal titles that capture the device name and active note name when the terminal is opened.
- Added remote Relay login, device pairing and management, remote terminal sessions, and note-with-attachments transfer from the terminal view.
- Added local and remote terminal transports behind one four-channel terminal interface, with device polling and explicit offline-mode enforcement.
- Added self-service remote account registration and one-click pairing-code copy in the plugin settings.

### Changed
- Remote login sessions now survive Obsidian restarts until the Relay token expires, and remote-only device controls stay hidden in local mode.
- Successful remote transfers now report the received root note's absolute path and keep it available to copy from the terminal toolbar.

### Fixed
- Fixed Windows Agent status always reporting that the process was not running.
- Fixed macOS x64 Release builds installing the cross-compilation target into a different Rust toolchain than the pinned toolchain used by Cargo.

### Changed
- Renamed the plugin to Termesh with the community plugin ID `termesh` while retaining existing `termy` protocol and native-server compatibility identifiers.
- Moved all device management out of settings and into the device home. Settings now keeps connection and terminal configuration only.

## [1.4.1] - 2026-05-16

### Fixed
- Fixed Ctrl+C and Ctrl+V not firing on consecutive presses while Ctrl was still held in PowerShell and other shells using win32 input mode. The same shortcut-suppression rule that previously broke repeat Shift+Enter newlines now keeps the trailing keyup of the chord suppressed but lets a fresh Ctrl+C or Ctrl+V keydown trigger another copy or paste.
- Fixed Termy's right-click menu stealing Claude Code's "right-click to paste" gesture. Active Claude Code TUI sessions now suppress the Termy menu so Claude Code's own paste fires once instead of being doubled by an extra Termy paste; other shells keep the Termy context menu, and Shift+RightClick always opens the Termy menu as an escape hatch.

## [1.4.0] - 2026-05-16

### Added
- Mapped each Termy version to the minimum Obsidian version it supports so the in-app updater only offers builds that match your installation.

### Changed
- Raised the minimum Obsidian version to 1.8.7 and refreshed the plugin description to match what Termy actually does today.
- Tuned terminal appearance handling so font, theme, and renderer changes apply to every open terminal the moment you save settings, and custom background colors and images now show through reliably across the canvas, WebGL, and DOM renderers.
- Reworked home-directory resolution so paths like `~/Documents` expand correctly on every platform, including profiles where the usual environment variables are not set.

## [1.3.7] - 2026-05-16

### Added
- Added a terminal context-menu action for switching the default shell straight from an open terminal.

### Changed
- Refreshed the README version badges and the project positioning copy.

### Fixed
- Fixed the "open in file manager" action opening the parent folder after `cd <subdir>`, so cmd, PowerShell, Git Bash, and WSL terminals now open the actual current folder.
- Fixed always-on-top terminals: the pinned window now stays scoped to its own terminal, new terminals open with the normal layout, and the pinned session can be returned to the main window without restarting.
- Fixed missing lock indicators on always-on-top terminal tabs and in the terminal right-click menu.
- Fixed Claude Code terminal titles being lost after a session, and cleared stale Claude Code drag references between sessions.
- Fixed terminal context menus drifting off-screen near the edge of the pane.
- Fixed missing translations on terminal notices, and corrected the Windows shell label to `CMD`.
- Fixed preset workflow pins not staying put, and reduced reconnect churn while the plugin reinstalls in development vaults.

### Removed
- Removed the automatic plugin disable / re-enable used by the settings reload button and the development install watcher. Reloading Termy now goes through Obsidian's normal plugin settings, in line with Obsidian's developer policy.

## [1.3.6] - 2026-05-14

### Fixed
- Fixed newline insertion (Shift+Enter, Ctrl+Enter, Alt+Enter) not working in Codex CLI sessions running under WSL2. The modifier+Enter combinations now bypass win32-input-mode encoding and send a real newline through the bracketed paste path so TUI programs correctly interpret it as a multiline edit.
- Fixed inability to insert consecutive newlines by holding Shift and pressing Enter repeatedly. The win32 shortcut suppression flag is no longer set for newline operations, allowing key-repeat to work as expected.

## [1.3.5] - 2026-05-07

### Added
- Added developer scrollback reproduction scripts for comparing synchronized redraw behavior across terminals and validating Termy's compatibility layer.

### Changed
- Split generic AI TUI synchronized-output compatibility helpers out of the Claude Code support module so terminal protocol boundaries are clearer.

### Fixed
- Preserved terminal scrollback more reliably for AI TUIs that redraw on the normal buffer in xterm.js hosts, including synchronized-output redraw flows that previously purged history in Termy.

## [1.3.4] - 2026-04-27

### Added
- Added a local Obsidian review lint command so community-review checks can run before publishing.

### Changed
- Updated English UI copy and README disclosures to align with Obsidian community review requirements.
- Upgraded Node type definitions to Node 20 and adjusted byte handling for stricter Buffer typing.

### Fixed
- Prevented redundant agent context snapshot writes when the active Obsidian context has not changed.
- Hardened IDE bridge message decoding and binary checksum hashing to use explicit byte handling.

## [1.3.3] - 2026-04-26

### Added
- Added OpenCode as a built-in workflow launcher with a dedicated icon and context-aware integration settings.
- Added OpenCode context handoff through Termy's IDE bridge so OpenCode sessions launched from Termy can inherit the active Obsidian workspace context.
- Added development auto-reload support so `pnpm install:dev <vault-path>` can refresh the running Termy plugin after copying updated assets.

### Changed
- Changed Codex context awareness to use a Termy-managed vault-local Skill while the built-in launcher starts `codex` directly.
- Kept Claude Code and OpenCode on the IDE bridge path while documenting Codex as the Skill-based integration.
- Normalized built-in workflow definitions from current defaults so saved built-ins pick up refreshed launcher commands and icons.

### Removed
- Removed Codex MCP auto-registration, global CLI configuration mutation, and the old launch-prompt context handoff path.
- Removed the legacy context instructions file path in favor of the single live context snapshot consumed by the Codex Skill.

## [1.3.2] - 2026-04-26

### Added
- Added selectable installed terminal shell programs, such as `tmux`, in terminal settings while keeping custom shell paths supported.
- Added Claude Code-aware file and folder drops that insert working-directory-relative `@path` references with safe quoting, directory trailing slashes, and trailing spacing.
- Added support for literal `file://` links in terminal output, complementing OSC 8 hyperlinks from Claude Code and other CLIs.
- Added Telegram community links in settings, README files, and generated release notes.

### Changed
- Improved Claude Code TUI compatibility by advertising Termy as an xterm.js host and handling terminal capability, extended keyboard, and OSC 52 clipboard flows expected by Claude Code.
- Improved release-note generation so generated notes use the correct changelog header format and include refreshed support links.

### Fixed
- Fixed WebSocket reconnect recovery so each open terminal recreates and rebinds its PTY session after reconnect, restoring keyboard input instead of leaving the pane attached to a stale session.
- Fixed Claude Code file hyperlinks and literal file URI output so matching files open inside Obsidian when possible.
- Fixed Claude Code drag-and-drop paths from Obsidian URIs with encoded separators and ampersands, and prevented basename-only folder drops from losing full path context.
- Fixed Windows Codex prompt redraw corruption by preventing duplicate IME/input events in Windows input mode.
- Fixed shell selection detection in Obsidian's renderer process and filtered GUI terminal apps out of the shell launcher list.
- Fixed local development install copying so plugin installs are more reliable when refreshing generated assets and native binaries.

## [1.3.1] - 2026-04-23

This section covers the combined changes shipped in versions `1.3.0-1.3.1`.

### Added
- Added terminal keyboard handling for multi-line `Shift+Enter`, using text insertion by default and Windows `win32-input-mode` when requested by the shell.
- Added Windows `win32-input-mode` keyboard encoding for printable keys, modifiers, navigation keys, function keys, lock-key state, and key release events.
- Added command palette actions to send the current editor selection, note content, or file path into the active terminal.
- Added clickable file references in terminal output so agent responses can open matching files directly from Obsidian.
- Added Claude Code context awareness so sessions launched from Termy can read the active Obsidian file and selection.
- Added Codex CLI context integration with optional auto-registration for the bundled `termy-context` MCP server.
- Added a server settings control to switch native binary downloads between GitHub Release and the built-in Cloudflare R2 mirror, plus a manual binary download trigger for on-demand checks and recovery.

### Changed
- Improved Windows terminal keyboard routing so PowerShell and other ConPTY-aware shells can opt into Win32 key event input instead of relying only on xterm-style input sequences.
- Reworked preset scripts into preset workflows with configurable action lists, including terminal commands, Obsidian command search, and external link actions.
- Standardized internal source comments to English across the TypeScript, CSS, and Rust codebases for easier maintenance.
- Streamlined agent handoffs by routing send and paste flows through terminal-owned APIs and focusing the receiving terminal after handoff.
- Expanded preset workflow controls with per-action enable toggles, notes, and built-in Claude Code and Codex CLI integration settings.
- Bundled the changelog into the plugin build so release notes can open reliably across BRAT and packaged installs, and moved the changelog shortcut beside the Termy title in settings.
- Added a dedicated Cloudflare R2 upload script and release workflow step so published binary artifacts are mirrored outside GitHub Releases.

### Fixed
- Merged community fix from [#3](https://github.com/ZyphrZero/Termy/pull/3) to bump the esbuild target to ES2021, preserving xterm's `requestMode()` handling and preventing TUI sessions such as Claude Code from freezing on DECRQM output, and added a bundle smoke check to catch regressions before packaging.
- Fixed a Windows keyboard handling crash while reading modifier and lock-key state for `win32-input-mode` events.
- Improved terminal drag-and-drop handling so dropped text and file paths resolve more reliably for agent and workflow launches.
- Fixed nested vault folder drags that could collapse into basename-only text such as `15040` instead of inserting the full absolute path into the terminal.
- Fixed same-name folder drags on Windows so dropped directories no longer resolve to folder-note markdown files instead of the dropped directory path.
- Updated the TypeScript project configuration away from deprecated compiler options and expanded binary download diagnostics to make update failures easier to troubleshoot.

## [1.2.3] - 2026-02-26

### Added
- Added a localized drag hint key for terminal drag-to-paste interactions.
- Added a custom Termy SVG ribbon icon for opening the terminal view.

### Changed
- Updated terminal drag hint copy to a consistent message: "Drag to paste file path".
- Expanded drop payload parsing to support file entries, URI payloads, Obsidian links, and vault-relative paths.
- Updated command and ribbon labels from "Open terminal" to "Open Termy terminal".
- Improved drag hint overlay transitions for clearer visual feedback.

### Fixed
- Improved dropped file absolute path resolution on desktop via Electron `webUtils`.
- Refined drag enter/leave depth tracking to prevent stale overlay visibility during nested drag events.

## [1.2.2] - 2026-02-05

### Added
- Added emoji support for preset script icons, rendered consistently across the picker, list, and status bar menu.
- Added Japanese (`ja`), Korean (`ko`), and Russian (`ru`) translations.

### Changed
- Converted English UI strings to sentence case for settings, menus, and commands.
- Replaced `Obsidian Termy` with `Termy` in UI strings and theme preview text.
- Applied theme preview and terminal appearance via element CSS variables instead of injected style tags.
- Replaced native confirm with an Obsidian modal for preset script deletion.
- Localized debug settings labels and notices.
- Updated preset script icon placeholder text to mention emoji support.
- Updated locale detection to follow the Obsidian language with base-language fallback.

### Fixed
- Switched active view lookup to `getActiveViewOfType` to avoid `activeLeaf` deprecation.
- Marked background promises as handled/voided to satisfy lint rules.
- Removed redundant assertions in preset script actions and PTY shell events.
- Updated debug logging to `console.debug` to meet console restrictions.
- Added explicit error handling when opening external links and file paths from terminal output.

## [1.2.1] - 2026-02-05

### Fixed
- Tracked renderer type explicitly to avoid WebGL misreporting after bundling/minification.
- Added automatic fallback to Canvas on WebGL context loss with reliable state updates.
- Validated WebGL2 support to align with xterm WebGL addon requirements.

### Changed
- Replaced inline style writes with scoped style rules for terminal appearance and theme preview.
- Resolved plugin directory using `vault.configDir` instead of hard-coded `.obsidian`.
- Deferred UI setup to `workspace.onLayoutReady` for safer startup timing.
- Optimized preset script icon loading with explicit named imports to improve tree-shaking and runtime lookup.

### Removed
- Removed duplicated terminal stylesheet and generated `main.css`.
- Cleaned unused fields and imports in server/client modules and modals.

## [1.2.0] - 2025-02-05

### Added
- Added explicit PowerShell 7 (`pwsh`) shell option for Windows platform.
- Added a new `pwsh` option to the shell dropdown in terminal settings.
- Added automatic fallback from `pwsh` to PowerShell 5.x when PowerShell 7 is not installed.
- Added diagnostic logging for shell detection and selection.
- Added i18n translations for the PowerShell 7 option in English and Chinese.

### Changed
- Changed plugin ID from `obsidian-termy` to `termy` to comply with Obsidian community guidelines.
- Updated npm package name from `obsidian-termy` to `termy`.
- Updated installation path to `.obsidian/plugins/termy/` instead of `.obsidian/plugins/obsidian-termy/`.
- Renamed release package from `obsidian-termy.zip` to `termy.zip`.
- Reordered Windows shell detection to prioritize PowerShell 5.x for broader compatibility.

### Fixed
- Updated all internal references to use the new plugin ID.
- Updated environment variable from `TERM_PROGRAM=obsidian-termy` to `TERM_PROGRAM=termy`.
- Improved shell selection logic with clearer compatibility comments.

### Technical
- Updated `WindowsShellType` to include `pwsh`.
- Enhanced shell detection with fallback mechanisms.

### Migration Notes
If you're upgrading from version 1.1.1 or earlier:
1. The plugin will automatically reinstall with the new ID.
2. Your settings will be preserved.
3. The old plugin folder can be safely deleted: `.obsidian/plugins/obsidian-termy/`.

## [1.1.1] - 2025-02-05

### Added
- Added full-featured terminal emulation with xterm.js.
- Added cross-platform support (Windows, macOS, Linux).
- Added support for multiple shells (cmd, PowerShell, WSL, Git Bash, bash, zsh).
- Added split panes (horizontal/vertical).
- Added terminal search functionality (`Ctrl+F`).
- Added font customization.
- Added theme support (Obsidian theme or custom).
- Added background images with blur effects.
- Added internationalization support (English, Chinese).

### Technical
- Adopted a hybrid TypeScript + Rust architecture.
- Used WebSocket-based IPC between frontend and backend.
- Implemented a Rust PTY server using portable-pty.
- Added Canvas/WebGL rendering support.

### Known Issues
- First launch may take a few seconds to start the PTY server.
- On macOS, you may need to allow the binary in System Preferences > Security & Privacy.

---

[1.3.7]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.7
[1.3.6]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.6
[1.3.5]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.5
[1.3.4]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.4
[1.3.3]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.3
[1.3.2]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.2
[1.3.1]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.1
[1.3.0]: https://github.com/ZyphrZero/Termy/releases/tag/1.3.0
[1.2.3]: https://github.com/ZyphrZero/Termy/releases/tag/1.2.3
[1.2.2]: https://github.com/ZyphrZero/Termy/releases/tag/1.2.2
[1.2.1]: https://github.com/ZyphrZero/Termy/releases/tag/1.2.1
[1.2.0]: https://github.com/ZyphrZero/Termy/releases/tag/1.2.0
[1.1.1]: https://github.com/ZyphrZero/Termy/releases/tag/1.1.1
