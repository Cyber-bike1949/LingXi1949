import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readlink, symlink, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createAgentShortcut } from './agent-shortcut.mjs';

test('Linux installs a home-directory symlink and updates it across versions', { skip: process.platform !== 'linux' }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'lingxi-agent-shortcut-'));
  try {
    const home = join(root, 'home');
    const base = join(root, 'install');
    const oldAgent = join(base, '5.0.12', 'bin', 'lingxi1949');
    const newAgent = join(base, '5.0.14', 'bin', 'lingxi1949');
    await mkdir(dirname(oldAgent), { recursive: true });
    await mkdir(dirname(newAgent), { recursive: true });
    await mkdir(home);
    await writeFile(oldAgent, 'old');
    await writeFile(newAgent, 'new');

    const first = createAgentShortcut({ agentPath: oldAgent, installRoot: dirname(dirname(oldAgent)), home, platform: 'linux' });
    assert.equal(first.created, true);
    assert.equal(await readlink(join(home, 'lingxi1949')), resolve(oldAgent));

    const updated = createAgentShortcut({ agentPath: newAgent, installRoot: dirname(dirname(newAgent)), home, platform: 'linux' });
    assert.equal(updated.created, true);
    assert.equal(await readlink(join(home, 'lingxi1949')), resolve(newAgent));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Linux does not overwrite an existing home-directory file or unrelated symlink', { skip: process.platform !== 'linux' }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'lingxi-agent-shortcut-'));
  try {
    const home = join(root, 'home');
    const installRoot = join(root, 'install', '5.0.14');
    const agent = join(installRoot, 'bin', 'lingxi1949');
    const shortcut = join(home, 'lingxi1949');
    const unrelated = join(root, 'unrelated');
    await mkdir(dirname(agent), { recursive: true });
    await mkdir(home);
    await writeFile(agent, 'agent');
    await writeFile(unrelated, 'keep');
    await symlink(unrelated, shortcut);

    const result = createAgentShortcut({ agentPath: agent, installRoot, home, platform: 'linux' });
    assert.equal(result.created, false);
    assert.match(result.reason, /未覆盖/);
    assert.equal(await readlink(shortcut), unrelated);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Windows creates a Desktop shortcut targeting the Agent executable', () => {
  let invocation;
  const agentPath = String.raw`C:\Users\O'Brien\LingXiRemote\5.0.13\bin\lingxi1949.exe`;
  const installRoot = String.raw`C:\Users\O'Brien\LingXiRemote\5.0.13`;
  const result = createAgentShortcut({
    agentPath,
    installRoot,
    platform: 'win32',
    runPowerShell: (...args) => { invocation = args; },
  });

  assert.equal(result.path, 'Desktop\\LingXi1949 Agent.lnk');
  assert.equal(invocation[0], 'powershell.exe');
  const script = Buffer.from(invocation[1][3], 'base64').toString('utf16le');
  assert.match(script, /GetFolderPath\('Desktop'\)/);
  assert.match(script, /LingXi1949 Agent\.lnk/);
  assert.match(script, /C:\\Users\\O''Brien\\LingXiRemote\\5\.0\.13\\bin\\lingxi1949\.exe/);
  assert.match(script, /C:\\Users\\O''Brien\\LingXiRemote\\5\.0\.13/);
});
