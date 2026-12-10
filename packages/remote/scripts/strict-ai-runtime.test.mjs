import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureBubblewrap } from './strict-ai-runtime.mjs';

const sandboxArgs = args => args[0] === '--die-with-parent' && args.includes('--unshare-user');

test('uses an existing bwrap and verifies the sandbox can start', () => {
  const commands = [];
  ensureBubblewrap({
    platform: 'linux',
    which: name => name === 'bwrap' ? '/usr/bin/bwrap' : undefined,
    execute: (command, args) => commands.push([command, args]),
  });
  assert.equal(commands.length, 1);
  assert.equal(commands[0][0], '/usr/bin/bwrap');
  assert.ok(sandboxArgs(commands[0][1]));
});

test('installs bwrap using apt and sudo, then verifies it', () => {
  const commands = [];
  let installed = false;
  const which = name => {
    if (name === 'bwrap') return installed ? '/usr/bin/bwrap' : undefined;
    if (name === 'apt-get' || name === 'sudo') return `/usr/bin/${name}`;
    return undefined;
  };
  ensureBubblewrap({
    platform: 'linux',
    uid: 1000,
    which,
    execute: (command, args) => {
      commands.push([command, args]);
      if (command === 'sudo' && args[0] === 'apt-get' && args.includes('install')) installed = true;
    },
  });
  assert.deepEqual(commands.slice(0, 3), [
    ['sudo', ['-v']],
    ['sudo', ['apt-get', 'update']],
    ['sudo', ['apt-get', 'install', '-y', 'bubblewrap']],
  ]);
  assert.equal(commands[3][0], '/usr/bin/bwrap');
});

test('installs bwrap as root without sudo', () => {
  const commands = [];
  let installed = false;
  ensureBubblewrap({
    platform: 'linux',
    uid: 0,
    which: name => name === 'bwrap' ? (installed ? '/usr/bin/bwrap' : undefined) : name === 'dnf' ? '/usr/bin/dnf' : undefined,
    execute: (command, args) => {
      commands.push([command, args]);
      if (command === 'dnf') installed = true;
    },
  });
  assert.deepEqual(commands[0], ['dnf', ['install', '-y', 'bubblewrap']]);
  assert.equal(commands[1][0], '/usr/bin/bwrap');
});

test('uses supported Linux package managers with their native install syntax', () => {
  for (const [manager, expected] of [
    ['apt-get', ['install', '-y', 'bubblewrap']],
    ['dnf', ['install', '-y', 'bubblewrap']],
    ['yum', ['install', '-y', 'bubblewrap']],
    ['zypper', ['--non-interactive', 'install', 'bubblewrap']],
    ['apk', ['add', 'bubblewrap']],
  ]) {
    const commands = [];
    let installed = false;
    ensureBubblewrap({
      platform: 'linux',
      uid: 0,
      which: name => name === 'bwrap' ? (installed ? '/usr/bin/bwrap' : undefined) : name === manager ? `/usr/bin/${manager}` : undefined,
      execute: (command, args) => {
        commands.push([command, args]);
        if (command === manager && args.includes('bubblewrap')) installed = true;
      },
    });
    assert.ok(commands.some(([command, args]) => command === manager && JSON.stringify(args) === JSON.stringify(expected)), `${manager} install arguments`);
    assert.equal(commands.at(-1)[0], '/usr/bin/bwrap');
  }
});

test('fails with actionable guidance when package manager or sudo is unavailable', () => {
  assert.throws(() => ensureBubblewrap({ platform: 'linux', which: () => undefined }), /package manager/);
  assert.throws(() => ensureBubblewrap({ platform: 'linux', uid: 1000, which: name => name === 'apt-get' ? '/usr/bin/apt-get' : undefined }), /sudo is unavailable/);
});

test('does not claim success if install fails or sandbox namespaces are unavailable', () => {
  assert.throws(() => ensureBubblewrap({
    platform: 'linux',
    uid: 0,
    which: name => name === 'apt-get' ? '/usr/bin/apt-get' : undefined,
    execute: command => { if (command === 'apt-get') throw new Error('package install failed'); },
  }), /package install failed/);
  assert.throws(() => ensureBubblewrap({
    platform: 'linux',
    which: name => name === 'bwrap' ? '/usr/bin/bwrap' : undefined,
    execute: () => { throw new Error('user namespace disabled'); },
  }), /user-namespace sandbox cannot start/);
});

test('refuses unsupported platforms', () => {
  assert.throws(() => ensureBubblewrap({ platform: 'win32' }), /requires Linux/);
});
