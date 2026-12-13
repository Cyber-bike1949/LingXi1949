import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const run = (command, args) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { stdio: 'inherit' });
  child.once('error', reject);
  child.once('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`${command} exited ${code ?? signal ?? 'unknown'}`)));
});

export function resolveAiCommand({ kind, home }) {
  try {
    const result = JSON.parse(readFileSync(join(home, 'setup-result.json'), 'utf8'));
    const configured = result.tools?.[kind];
    if (typeof configured?.executable === 'string') {
      return {
        command: configured.executable,
        prefix: Array.isArray(configured.args) ? configured.args : [],
        serverName: configured.serverName,
      };
    }
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  return { command: kind, prefix: [], serverName: undefined };
}

export async function launchBoundAi({ kind, home, session, cli, cliArgs = [], runCommand = run }) {
  if (!['codex', 'claude'].includes(kind)) throw new Error(`Unsupported AI CLI: ${kind}`);
  const { command, prefix, serverName: configuredServerName } = resolveAiCommand({ kind, home });
  const serverName = configuredServerName ?? `lingxi-${session.slice(0, 8)}`;
  const serverArgs = [cli, 'serve', '--home', home, '--session', session];
  let temporaryConfig;

  try {
    if (kind === 'codex') {
      await runCommand(command, [
        ...prefix,
        '--config', `mcp_servers.${serverName}.command=${JSON.stringify(process.execPath)}`,
        '--config', `mcp_servers.${serverName}.args=${JSON.stringify(serverArgs)}`,
        ...cliArgs,
      ]);
    } else {
      temporaryConfig = await mkdtemp(join(tmpdir(), 'lingxi-mcp-config-'));
      const configPath = join(temporaryConfig, 'mcp.json');
      await writeFile(configPath, JSON.stringify({
        mcpServers: {
          [serverName]: { type: 'stdio', command: process.execPath, args: serverArgs },
        },
      }), { mode: 0o600 });
      await runCommand(command, [...prefix, '--mcp-config', configPath, ...cliArgs]);
    }
  } finally {
    if (temporaryConfig) await rm(temporaryConfig, { recursive: true, force: true });
  }
}
