# LingXi1949 Architecture

## Repository topology

This monorepo contains three product boundaries:

- `packages/obsidian-plugin`: the Obsidian plugin, its TypeScript UI/services, and the native PTY backend.
- `packages/remote`: the LingXi Agent, controller CLI, MCP server, installers, and remote release package.
- `packages/core`: shared protocol, identity, pairing, and filesystem operations. It must remain independent of the products that consume it.

## Execution boundaries

```text
Obsidian plugin
        ↓ existing authenticated Iroh remote terminal/session channels
LingXi Remote controller
        ↓
LingXi Agent on the controlled device
```

Remote sessions bind a device, work directory, and shell. Parallel development therefore uses distinct Git worktrees. The same canonical worktree must never be modified by multiple task sessions.

## Build and test boundaries

- Plugin: `pnpm build:plugin`, `pnpm lint:plugin`, `pnpm test:plugin`.
- Remote: `pnpm build:remote`, `pnpm test:remote`, `pnpm test:e2e:remote` plus Rust checks in its own package instructions.
- Core changes require validation through both plugin and Remote consumers.

The existing GitHub workflows provide Monorepo CI, real Obsidian UI validation, and separate plugin/Remote release lines. Real UI testing is dispatch-driven and must be correlated with the precise delivery SHA.

## Release boundary

RC artifacts and formal releases are different security domains. Formal plugin tags must be stable `x.y.z`; formal Remote tags must be stable `remote-x.y.z`. Formal release credentials belong only in protected GitHub Environments. No automation may create a formal release without a recorded user approval.
