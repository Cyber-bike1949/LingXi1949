import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchBoundAi, resolveAiCommand } from './ai-launcher.mjs';

async function temporaryHome() {
  const home = await mkdtemp(join(tmpdir(), 'lingxi-ai-launcher-test-'));
  return { home, cleanup: () => rm(home, { recursive: true, force: true }) };
}

test('Codex uses the configured CLI with per-launch LingXi MCP and preserves arguments', async () => {
  const { home, cleanup } = await temporaryHome();
  try {
    await writeFile(join(home, 'setup-result.json'), JSON.stringify({ tools: { codex: { executable: '/opt/codex', args: ['/opt/codex.js'], serverName: 'lingxi-session' } } }));
    const calls = [];
    await launchBoundAi({
      kind: 'codex', home, session: 'session-id', cli: '/app/cli.mjs', cliArgs: ['resume', 'thread-id'],
      runCommand: async (command, args) => calls.push({ command, args }),
    });
    assert.deepEqual(resolveAiCommand({ kind: 'codex', home }), { command: '/opt/codex', prefix: ['/opt/codex.js'], serverName: 'lingxi-session' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command, '/opt/codex');
    assert.deepEqual(calls[0].args.slice(-2), ['resume', 'thread-id']);
    const config = calls[0].args.filter(value => value.startsWith('mcp_servers.'));
    assert.equal(config.length, 2);
    assert.equal(config[0], `mcp_servers.lingxi-session.command=${JSON.stringify(process.execPath)}`);
    assert.match(config[1], /"session-id"/);
  } finally { await cleanup(); }
});

test('Claude gets a temporary MCP config while retaining its normal home', async () => {
  const { home, cleanup } = await temporaryHome();
  let configPath;
  try {
    await writeFile(join(home, 'setup-result.json'), JSON.stringify({ tools: { claude: { executable: 'claude', args: [] } } }));
    await launchBoundAi({
      kind: 'claude', home, session: 'session-id', cli: '/app/cli.mjs', cliArgs: ['--resume', 'thread-id'],
      runCommand: async (command, args) => {
        assert.equal(command, 'claude');
        configPath = args[args.indexOf('--mcp-config') + 1];
        assert.deepEqual(args.slice(-2), ['--resume', 'thread-id']);
        const config = JSON.parse(await readFile(configPath, 'utf8'));
        const [name, server] = Object.entries(config.mcpServers)[0];
        assert.equal(name, 'lingxi-session-');
        assert.deepEqual(server.args.slice(-2), ['--session', 'session-id']);
      },
    });
    await assert.rejects(access(configPath));
  } finally { await cleanup(); }
});
