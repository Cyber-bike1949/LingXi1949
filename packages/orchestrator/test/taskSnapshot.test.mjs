import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTaskSnapshot, buildTaskEventPages, snapshotCleanupCommand, snapshotDirectoryCommand, snapshotFinalizeCommand } from '../src/taskSnapshot.mjs';

test('projects task progress and test report links without copying raw agent output', () => {
  const store = {
    documentRefs: () => null,
    list: () => [{ id: 'RND-001', repository: 'owner/demo', state: 'RC_READY' }],
    events: () => [
      { type: 'TASK_NODE_DISPATCHED', data: { kind: 'develop' }, createdAt: '2026-01-01T00:00:00Z' },
      { type: 'TASK_NODE_FINISHED', data: { kind: 'develop', state: 'SUCCEEDED', level: 'INFO', component: 'scheduler' }, createdAt: '2026-01-01T00:01:00Z' },
      { type: 'AGENT_FINISHED', data: { role: 'tester', stdout: 'testResults: 7/7 passed\n**handoffReport**: [report](https://github.com/owner/demo/blob/abc/TEST-HANDOFF.md)\nPRIVATE_SECRET=do-not-copy' }, createdAt: '2026-01-01T00:02:00Z' },
    ],
    nodes: () => [{ kind: 'test', state: 'SUCCEEDED', updatedAt: 'now', data: { exitCode: 0, stdout: 'PRIVATE_SECRET=do-not-copy' } }],
    workflows: () => [{ sha: 'abc', name: 'Web Demo E2E', runId: '1', url: 'https://github.com/owner/demo/actions/runs/1', status: 'completed', conclusion: 'success', recordedAt: 'now' }],
    artifacts: () => [{ kind: 'rc-0.1.0-rc.1', location: '/private/path', sha: 'abc' }],
  };
  const snapshot = buildTaskSnapshot(store, 'owner/demo');
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.tasks[0].events[1].data.level, 'INFO');
  assert.equal(snapshot.tasks[0].events[1].data.component, 'scheduler');
  assert.equal(snapshot.tasks[0].currentNode, null);
  assert.equal(snapshot.tasks[0].testReport.url, 'https://github.com/owner/demo/blob/abc/TEST-HANDOFF.md');
  assert.match(snapshot.tasks[0].testReport.results, /7\/7 passed/);
  assert.equal(JSON.stringify(snapshot).includes('PRIVATE_SECRET'), false);
  assert.equal(JSON.stringify(snapshot).includes('/private/path'), false);
});

test('creates a safe remote snapshot directory through PowerShell', () => {
  const command = snapshotDirectoryCommand({ remotePath: '.lingxi-orchestrator\\tasks.json', shellKind: 'cmd' });
  assert.match(command, /powershell\.exe .*EncodedCommand/);
  assert.throws(() => snapshotDirectoryCommand({ remotePath: '..\\outside\\tasks.json', shellKind: 'cmd' }), /TASK_MIRROR_PATH_MUST_BE_RELATIVE/);
  const finalize = snapshotFinalizeCommand({ remotePath: '.lingxi-orchestrator\\tasks.json', remoteFinalPath: 'D:\\LingXi\\orchestrator\\tasks.json', shellKind: 'cmd' });
  const encoded = finalize.match(/EncodedCommand (.+)$/)?.[1];
  assert.ok(encoded);
  assert.match(Buffer.from(encoded, 'base64').toString('utf16le'), /Move-Item -LiteralPath/);
  assert.throws(() => snapshotFinalizeCommand({ remotePath: '.lingxi-orchestrator\\tasks.json', remoteFinalPath: 'relative\\tasks.json', shellKind: 'cmd' }), /TASK_MIRROR_FINAL_PATH_MUST_BE_ABSOLUTE/);
});

test('redacts common credential forms in projected event details before truncation', () => {
  const marker = 'SYNTHETIC_CREDENTIAL_48261';
  const store = {
    documentRefs: () => null,
    list: () => [{ id: 'RND-001', repository: 'owner/demo', title: 'diagnostic' }],
    events: () => [
      { id: 'evt-1', type: 'NODE_FAILED', createdAt: '2026-01-01T00:00:00Z', data: { reason: 'token=' + marker + ' timeout', source: 'Bearer ' + marker } },
      { id: 'evt-2', type: 'NODE_FAILED', createdAt: '2026-01-01T00:00:01Z', data: { reason: 'https://open.feishu.cn/open-apis/bot/v2/hook/' + marker } },
    ],
    nodes: () => [], workflows: () => [], artifacts: () => [],
  };
  const snapshot = buildTaskSnapshot(store, 'owner/demo');
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes(marker), false);
  assert.match(snapshot.tasks[0].events[0].data.reason, /redacted/);
  assert.match(snapshot.tasks[0].events[0].data.reason, /timeout/);
  assert.match(snapshot.tasks[0].events[1].data.reason, /redacted-webhook/);
});

test('projects approved remote document references without document bodies', () => {
  const store = {
    list: () => [{ id:'DOC', repository:'owner/demo', state:'IMPLEMENTING' }],
    get: () => ({ requirementHash:'a'.repeat(64), testCaseHash:'b'.repeat(64) }),
    taskProject: () => ({ runtime: {
      remote: { lingxiCli:'cli',session:'session',worktreeRoot:'D:\\work',shellKind:'cmd',binding:{deviceId:'device-a',workDir:'D:\\vault',shell:'cmd.exe'} },
      agent: { executable:'dummy',args:[],target:'remote' }, workflows:{required:[],rc:{workflow:'rc.yml',required:[]}}
    } }),
    documentRefs: () => ({ deviceId:'device-a', paths:{ requirement:'D:\\vault\\需求.md', testCases:'D:\\vault\\用例.md' } }),
    events: () => [{type:'TASK_CREATED',data:{approvedAt:'2026-11-30T00:00:00Z'},createdAt:'2026-11-30T00:00:00Z'}],
    nodes: () => [], workflows: () => [], artifacts: () => [],
  };
  const docs=buildTaskSnapshot(store,'owner/demo').tasks[0].documents;
  assert.equal(docs.deviceId,'device-a');
  assert.equal(docs.requirementPath,'D:\\vault\\需求.md');
  assert.equal(docs.requirementTransferPath,'D:\\vault\\需求.md');
  assert.equal(docs.requirementHash,'a'.repeat(64));
  assert.equal(docs.testCasesHash,'b'.repeat(64));
  assert.equal(docs.approvedAt,'2026-11-30T00:00:00Z');
  assert.equal(Object.hasOwn(docs,'content'),false);
});

test('exports complete bounded event pages with the mirror privacy projection', () => {
  const task = { id: 'HISTORY', repository: 'owner/demo' };
  const events = Array.from({ length: 237 }, (_, index) => ({
    id: 'event-' + index, type: 'DIAGNOSTIC', createdAt: new Date(index * 1000).toISOString(),
    data: { kind: 'test', level: 'INFO', component: 'runner', reason: 'token=SYNTHETIC_HISTORY_SECRET', stdout: 'PRIVATE_HISTORY_OUTPUT' },
  }));
  const store = {
    get: () => task, documentRefs: () => null, events: () => events,
    nodes: () => [], workflows: () => [], artifacts: () => [],
  };
  const pages = buildTaskEventPages(store, task.id);
  assert.deepEqual(pages.map(page => JSON.parse(page.content).events.length), [100, 100, 37]);
  const exported = pages.flatMap(page => JSON.parse(page.content).events);
  assert.deepEqual(exported.map(event => event.id), events.map(event => event.id));
  assert.equal(new Set(exported.map(event => event.id)).size, 237);
  assert.equal(exported[0].data.component, 'runner');
  assert.equal(JSON.stringify(pages).includes('SYNTHETIC_HISTORY_SECRET'), false);
  assert.equal(JSON.stringify(pages).includes('PRIVATE_HISTORY_OUTPUT'), false);
  for (const page of pages) {
    const parsed = JSON.parse(page.content);
    assert.equal(parsed.taskId, task.id);
    assert.equal(page.firstEventId, parsed.events[0].id);
    assert.equal(page.lastEventId, parsed.events.at(-1).id);
    assert.ok(Buffer.byteLength(page.content) <= 512 * 1024);
  }
  const empty = buildTaskEventPages({ ...store, events: () => [] }, task.id);
  assert.deepEqual(empty, []);
});

test('cleans only expired unreferenced pages for currently published task owners', () => {
  const root = mkdtempSync(join(tmpdir(), 'lingxi-history-cleanup-'));
  try {
    const directory = join(root, 'events'); mkdirSync(directory);
    const name = (owner, index) => owner.repeat(64) + '-' + index + '-' + 'c'.repeat(64) + '.json';
    const keep = join(directory, name('a', 0));
    const old = join(directory, name('a', 1));
    const recent = join(directory, name('a', 2));
    const other = join(directory, name('b', 0));
    const unrelated = join(directory, 'user-notes.json');
    for (const file of [keep, old, recent, other, unrelated]) writeFileSync(file, '{}');
    const expired = new Date(Date.now() - 3 * 86400000);
    for (const file of [keep, old, other, unrelated]) utimesSync(file, expired, expired);
    const command = snapshotCleanupCommand({ remoteFinalPath: join(root, 'tasks.json'), retainedPaths: [keep], shellKind: process.platform === 'win32' ? 'cmd' : 'posix' });
    if (process.platform === 'win32') execFileSync('powershell.exe', ['-NoProfile', '-EncodedCommand', command.match(/EncodedCommand (.+)$/)[1]]);
    else execFileSync('/bin/sh', ['-c', command]);
    assert.equal(existsSync(old), false);
    for (const file of [keep, recent, other, unrelated]) assert.equal(existsSync(file), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
