import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url));

test('session binding can be inspected and mismatches fail before connection', () => {
  const home = mkdtempSync(join(tmpdir(), 'lingxi-session-pin-'));
  const session = { id:'test-session', deviceId:'device-a', workDir:'/work/a', shell:'/bin/sh' };
  writeFileSync(join(home,'profile.json'), JSON.stringify({ devices:[] }));
  writeFileSync(join(home,'session-test-session.json'), JSON.stringify(session));
  const run = (...args) => spawnSync(process.execPath,[cli,...args,'--home',home],{encoding:'utf8'});
  const binding = run('binding','--session','test-session');
  assert.equal(binding.status,0,binding.stderr);
  assert.deepEqual(JSON.parse(binding.stdout),{session:'test-session',deviceId:'device-a',workDir:'/work/a',shell:'/bin/sh'});
  for (const [flag,value] of [['--expected-device','device-b'],['--expected-workdir','/work/b'],['--expected-shell','/bin/bash']]) {
    const result = run('exec','--session','test-session','--command','echo test',flag,value);
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/SESSION_BINDING_MISMATCH/);
  }
});
