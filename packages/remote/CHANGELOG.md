# Remote Product Changelog

## [5.0.14] - 2026-12-14

- Run Codex and Claude in the user's native environment with per-launch LingXi MCP configuration, preserving their existing login state and conversation history without Bubblewrap.
- Create a Windows desktop shortcut and a Linux home-directory shortcut for the Agent.
- Use an absolute Windows PowerShell path for the Agent's default shell.

## [5.0.13] - 2026-12-10

- Check and install Bubblewrap while configuring strict AI on Linux, and verify that the user-namespace sandbox can actually start before completing setup.
- Skip system package installation for target-only setup and controllers that select `none`.

## [5.0.12] - 2026-12-10

- Remove automated orchestration interfaces and task-mirror integrations while preserving Remote Agent and MCP terminal/file operations.

## [5.0.11] - 2026-12-01

- Package Windows release archives with a relative tar output path, allowing the RC and formal Windows product builds to complete.

## [5.0.10] - 2026-11-20

- Show the controller Agent's connection code during first-run setup, with guidance that normal pairing still uses the target's code.

## [5.0.9] - 2026-11-19

- Include the selected device connection ticket in the AI binding marker so the plugin can browse the remote workspace without pairing the device again.

## [5.0.8] - 2026-11-19

- Emit a hidden terminal marker while a bound Codex or Claude session is active so Obsidian can show and transfer files to the selected remote working directory.
- Include the terminal binding protocol in published Remote and MCP packages.

## [5.0.7] - 2026-11-19

- Keep strict Codex sessions compatible with current Codex CLI versions by removing the unsupported `--no-daemon` argument.
- Make the real loopback PTY test use isolated temporary work directories so parallel Rust tests do not race for the controller's home directory.
- Update the installer, package metadata, and documentation to the 5.0.7 release line.
