import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, win32 } from 'node:path';
import { powershellCommand, powershellLiteral } from './shell.mjs';
import { decodeLingxiResult, runLingxiCommand, runLingxiUpload } from './remote.mjs';
import { documentRemotePath } from './approvedRemote.mjs';
import { runtimeConfig } from './project.mjs';

// Scrub common credential forms before any user-provided text enters the device mirror.
function redactSnapshot(value) {
  if (typeof value === 'string') return value
    .replace(/https:\/\/(?:open\.)?(?:feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\/[^\s"']+/gi, '[redacted-webhook]')
    .replace(/\bBearer\s+[^\s,;]+/gi, '[redacted]')
    .replace(/\b(token|secret|password|webhook|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]');
  if (Array.isArray(value)) return value.map(redactSnapshot);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactSnapshot(item)]));
  return value;
}

const safeNodeData = new Set(['deliverySha', 'sha', 'clean', 'exitCode', 'target', 'version', 'passed', 'timedOut', 'missing', 'failed', 'pending', 'selected']);

function projectTask(store, task, eventLimit = 100) {
  const events = store.events(task.id);
  const refs = store.documentRefs(task.id);
  const fullTask = refs ? store.get(task.id) : null;
  const remote = refs ? runtimeConfig(store.taskProject(task.id)).remotes.development : null;
  if (refs && refs.deviceId !== remote.binding?.deviceId) throw new Error('APPROVED_DOCUMENT_DEVICE_MISMATCH');
  const pathApi = remote?.shellKind === 'cmd' ? win32 : posix;
  const absoluteDocumentPath = path => pathApi.join(remote.binding.workDir, documentRemotePath(remote, path));
  const approved = events.find(event => event.type === 'TASK_CREATED')?.data;
  const testOutput = [...events].reverse().find(event => event.type === 'AGENT_FINISHED' && event.data?.role === 'tester')?.data?.stdout ?? '';
  const reportUrl = testOutput.match(/handoffReport[^\n]*(https:\/\/github\.com\/[^\s)\]]+)/i)?.[1] ?? null;
  const released = [...events].reverse().find(event => event.type === 'STATE_CHANGED' && event.data?.state === 'RELEASED')?.data ?? null;
  const testResults = testOutput.match(/testResults[^\n]*/i)?.[0]?.replace(/^[-*\s]+/, '') ?? null;
  const nodes = store.nodes(task.id).map(node => ({
    kind: node.kind,
    state: node.state,
    updatedAt: node.updatedAt,
    data: Object.fromEntries(Object.entries(node.data ?? {}).filter(([key]) => safeNodeData.has(key)).map(([key, value]) => [key, key === 'selected' && Array.isArray(value)
      ? value.map(run => ({ name: run.name, status: run.status, conclusion: run.conclusion, url: run.url, databaseId: run.databaseId }))
      : value])),
  }));
  let currentNode = null;
  const nodeStartedAt = new Map();
  const eventDurations = new Map();
  for (const event of events) {
    if (event.type === 'TASK_NODE_DISPATCHED') {
      currentNode = event.data?.kind ?? null;
      if (currentNode) nodeStartedAt.set(currentNode, Date.parse(event.createdAt));
    }
    if (event.type === 'TASK_NODE_FINISHED' && currentNode === event.data?.kind) {
      const startedAt = nodeStartedAt.get(currentNode);
      const finishedAt = Date.parse(event.createdAt);
      if (Number.isFinite(startedAt) && Number.isFinite(finishedAt) && finishedAt >= startedAt) eventDurations.set(event.id, finishedAt - startedAt);
      nodeStartedAt.delete(currentNode);
      currentNode = null;
    }
  }
  return {
    ...task,
    currentNode,
    documents: refs ? { deviceId: refs.deviceId, requirementPath: refs.paths.requirement, testCasesPath: refs.paths.testCases,
      requirementHash: fullTask.requirementHash, testCasesHash: fullTask.testCaseHash, approvedAt: approved?.approvedAt ?? null,
      requirementTransferPath: absoluteDocumentPath(refs.paths.requirement), testCasesTransferPath: absoluteDocumentPath(refs.paths.testCases) } : null,
    nodes,
    workflows: store.workflows(task.id).map(({ sha, name, runId, url, status, conclusion, recordedAt }) => ({ sha, name, runId, url, status, conclusion, recordedAt })),
    artifacts: store.artifacts(task.id).map(({ kind, sha }) => ({ kind, sha })),
    testReport: { url: reportUrl, results: testResults },
    release: released ? { tag: released.tag ?? null, url: released.releaseUrl ?? null, sha: released.sha ?? null } : null,
    eventCount: events.length,
    eventsTruncated: events.length > eventLimit,
    events: events.slice(-eventLimit).map(event => {
      const data = Object.fromEntries(Object.entries(event.data ?? {}).filter(([key]) => ['level', 'component', 'kind', 'state', 'reason', 'role', 'source', 'sha', 'workflow', 'version', 'tag', 'releaseUrl', 'exitCode', 'errorCode', 'traceId', 'executionId'].includes(key)));
      if (typeof data.reason === 'string') data.reason = redactSnapshot(data.reason).slice(0, 200);
      const durationMs = eventDurations.get(event.id);
      if (durationMs !== undefined) data.durationMs = durationMs;
      return { id: event.id, type: event.type, createdAt: event.createdAt, data };
    }),
  };
}

export function buildTaskSnapshot(store, repository) {
  const tasks = store.list().filter(task => task.repository === repository).slice(0, 30).map(task => projectTask(store, task));
  return redactSnapshot({ schemaVersion: 1, source: 'lingxi-orchestrator', repository, updatedAt: new Date().toISOString(), tasks });
}

export function buildTaskEventPages(store, taskId) {
  const task = store.get(taskId);
  const projected = redactSnapshot(projectTask(store, task, Number.MAX_SAFE_INTEGER));
  const pages = [];
  for (let offset = 0; offset < projected.events.length; offset += 100) {
    const events = projected.events.slice(offset, offset + 100);
    const page = { schemaVersion: 1, source: 'lingxi-orchestrator-events', taskId, events };
    const content = JSON.stringify(page) + '\n';
    if (Buffer.byteLength(content, 'utf8') > 512 * 1024) throw new Error('TASK_EVENT_PAGE_SIZE_LIMIT');
    pages.push({ index: pages.length, firstEventId: events[0].id, lastEventId: events.at(-1).id, content });
  }
  return pages;
}

export function snapshotDirectoryCommand({ remotePath, shellKind = 'posix' }) {
  const pathApi = shellKind === 'cmd' ? win32 : posix;
  if (!remotePath || pathApi.isAbsolute(remotePath) || pathApi.normalize(remotePath).split(/[\\/]/).includes('..')) throw new Error('TASK_MIRROR_PATH_MUST_BE_RELATIVE');
  const directory = pathApi.dirname(remotePath);
  if (!directory || directory === '.') throw new Error('TASK_MIRROR_DIRECTORY_REQUIRED');
  if (shellKind === 'cmd') {
    const script = `$ErrorActionPreference = 'Stop'; $root = (Get-Location).Path; $target = Join-Path $root ${powershellLiteral(directory)}; New-Item -ItemType Directory -Force -Path $target | Out-Null`;
    return powershellCommand(script);
  }
  const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
  return `mkdir -p ${quote(directory)}`;
}

export function snapshotFinalizeCommand({ remotePath, remoteFinalPath, shellKind = 'posix' }) {
  const pathApi = shellKind === 'cmd' ? win32 : posix;
  if (!remotePath || pathApi.isAbsolute(remotePath) || pathApi.normalize(remotePath).split(/[\\/]/).includes('..')) throw new Error('TASK_MIRROR_PATH_MUST_BE_RELATIVE');
  if (!remoteFinalPath || !pathApi.isAbsolute(remoteFinalPath)) throw new Error('TASK_MIRROR_FINAL_PATH_MUST_BE_ABSOLUTE');
  if (shellKind === 'cmd') {
    const script = `$ErrorActionPreference = 'Stop'; $root = (Get-Location).Path; $source = Join-Path $root ${powershellLiteral(remotePath)}; $target = ${powershellLiteral(remoteFinalPath)}; $parent = Split-Path -Parent $target; New-Item -ItemType Directory -Force -Path $parent | Out-Null; $temp = "$target.tmp"; Copy-Item -LiteralPath $source -Destination $temp -Force; Move-Item -LiteralPath $temp -Destination $target -Force; Remove-Item -LiteralPath $source -Force; $stage = Split-Path -Parent $source; if ((Get-ChildItem -LiteralPath $stage -Force | Measure-Object).Count -eq 0) { Remove-Item -LiteralPath $stage -Force }`;
    return powershellCommand(script);
  }
  const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
  const source = pathApi.resolve(remotePath);
  const target = pathApi.resolve(remoteFinalPath);
  return `mkdir -p ${quote(pathApi.dirname(target))} && cp ${quote(source)} ${quote(`${target}.tmp`)} && mv -f ${quote(`${target}.tmp`)} ${quote(target)} && rm ${quote(source)} && (rmdir ${quote(pathApi.dirname(source))} 2>/dev/null || true)`;
}

export function snapshotCleanupCommand({ remoteFinalPath, retainedPaths, shellKind = 'posix' }) {
  const pathApi = shellKind === 'cmd' ? win32 : posix;
  if (!pathApi.isAbsolute(remoteFinalPath)) throw new Error('TASK_MIRROR_FINAL_PATH_MUST_BE_ABSOLUTE');
  const directory = pathApi.join(pathApi.dirname(remoteFinalPath), 'events');
  const keep = retainedPaths.map(path => {
    if (pathApi.dirname(path) !== directory) throw new Error('TASK_EVENT_PAGE_DIRECTORY_MISMATCH');
    return pathApi.basename(path);
  });
  const script = "const fs=require('node:fs'),p=require('node:path');const dir=" + JSON.stringify(directory) +
    ";const keep=new Set(" + JSON.stringify(keep) + ");const owners=new Set([...keep].map(name=>name.slice(0,64)));if(fs.existsSync(dir)&&!fs.lstatSync(dir).isSymbolicLink())for(const name of fs.readdirSync(dir)){" +
    "if(!/^[a-f0-9]{64}-[0-9]+-[a-f0-9]{64}\\.json$/.test(name)||keep.has(name)||!owners.has(name.slice(0,64)))continue;" +
    "const file=p.join(dir,name),stat=fs.lstatSync(file);if(stat.isFile()&&Date.now()-stat.mtimeMs>86400000)fs.unlinkSync(file);}";
  const encoded = Buffer.from(script).toString('base64');
  const code = "eval(Buffer.from('" + encoded + "','base64').toString())";
  if (shellKind === 'cmd') return powershellCommand("& node -e " + powershellLiteral(code) + "; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }");
  return "node -e '" + code.replaceAll("'", "'\\''") + "'";
}

export async function publishTaskSnapshot({ store, repository, remote, remotePath, remoteFinalPath }) {
  if (!remotePath) return { skipped: true, reason: 'TASK_MIRROR_PATH_NOT_CONFIGURED' };
  const snapshot = buildTaskSnapshot(store, repository);
  const pathApi = remote.shellKind === 'cmd' ? win32 : posix;
  for (const task of snapshot.tasks) {
    task.eventPages = [];
    for (const page of buildTaskEventPages(store, task.id)) {
      const hash = createHash('sha256').update(page.content).digest('hex');
      const taskKey = createHash('sha256').update(task.id).digest('hex');
      const filename = taskKey + '-' + page.index + '-' + hash + '.json';
      const stagePath = pathApi.join(pathApi.dirname(remotePath), 'events', filename);
      const finalPath = pathApi.join(pathApi.dirname(remoteFinalPath), 'events', filename);
      await publishMirrorFile({ snapshot: JSON.parse(page.content), remote, remotePath: stagePath, remoteFinalPath: finalPath });
      task.eventPages.push({ path: finalPath, hash, firstEventId: page.firstEventId, lastEventId: page.lastEventId });
    }
  }
  const published = await publishMirrorFile({ snapshot, remote, remotePath, remoteFinalPath });
  const retainedPaths = snapshot.tasks.flatMap(task => task.eventPages.map(page => page.path));
  const cleanup = await runLingxiCommand({ cli: remote.lingxiCli, session: remote.session, binding: remote.binding, home: remote.home,
    command: snapshotCleanupCommand({ remoteFinalPath, retainedPaths, shellKind: remote.shellKind }), timeoutMs: 30000 });
  const envelope = decodeLingxiResult(cleanup.stdout);
  if (cleanup.exitCode !== 0 || envelope.status !== 'SUCCESS' || envelope.exitCode !== 0) {
    for (const task of snapshot.tasks) store.event(task.id, 'TASK_EVENT_CLEANUP_FAILED', { reason: 'History page retention cleanup failed' });
  }
  return published;
}

async function publishMirrorFile({ snapshot, remote, remotePath, remoteFinalPath }) {
  if (!remotePath) return { skipped: true, reason: 'TASK_MIRROR_PATH_NOT_CONFIGURED' };
  const content = `${JSON.stringify(snapshot)}\n`;
  if (Buffer.byteLength(content, 'utf8') > 512 * 1024) throw new Error('TASK_MIRROR_SIZE_LIMIT');
  const pathApi = remote.shellKind === 'cmd' ? win32 : posix;
  const normalizedPath = pathApi.normalize(remotePath);
  const directoryResult = await runLingxiCommand({ cli: remote.lingxiCli, session: remote.session, binding: remote.binding, home: remote.home, command: snapshotDirectoryCommand({ remotePath: normalizedPath, shellKind: remote.shellKind }), timeoutMs: 30000 });
  const directoryEnvelope = decodeLingxiResult(directoryResult.stdout);
  if (directoryResult.exitCode !== 0 || directoryEnvelope.status !== 'SUCCESS' || directoryEnvelope.exitCode !== 0) throw new Error(`TASK_MIRROR_DIRECTORY_FAILED: ${directoryResult.stderr.slice(-1000)}`);
  const tempDirectory = mkdtempSync(join(tmpdir(), 'lingxi-task-mirror-'));
  const localPath = join(tempDirectory, 'tasks.json');
  try {
    writeFileSync(localPath, content, { encoding: 'utf8', mode: 0o600 });
    const upload = await runLingxiUpload({ cli: remote.lingxiCli, session: remote.session, binding: remote.binding, home: remote.home, localPath, remotePath: normalizedPath });
    if (upload.exitCode !== 0) throw new Error(`TASK_MIRROR_WRITE_FAILED: ${upload.stderr.slice(-1000)}`);
    const finalized = await runLingxiCommand({ cli: remote.lingxiCli, session: remote.session, binding: remote.binding, home: remote.home, command: snapshotFinalizeCommand({ remotePath: normalizedPath, remoteFinalPath, shellKind: remote.shellKind }), timeoutMs: 30000 });
    const finalizeEnvelope = decodeLingxiResult(finalized.stdout);
    if (finalized.exitCode !== 0 || finalizeEnvelope.status !== 'SUCCESS' || finalizeEnvelope.exitCode !== 0) throw new Error(`TASK_MIRROR_FINALIZE_FAILED: ${finalized.stderr.slice(-1000)}`);
  } finally {
    rmSync(tempDirectory, { recursive: true, force: true });
  }
  return { remotePath: remoteFinalPath, taskCount: snapshot.tasks?.length ?? 0, updatedAt: snapshot.updatedAt };
}
