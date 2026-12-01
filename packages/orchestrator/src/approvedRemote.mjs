import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, posix, win32 } from 'node:path';
import { runLingxiDownload } from './remote.mjs';

function comparableWindowsPath(value) {
  if (/^\\\\\?\\UNC\\/i.test(value)) return '\\\\' + value.slice(8);
  if (/^\\\\\?\\[a-z]:\\/i.test(value)) return value.slice(4);
  if (/^\\\\[?.]\\/.test(value)) throw new Error('APPROVED_DOCUMENT_PATH_INVALID');
  return value;
}

export function documentRemotePath(remote, requested) {
  if (typeof requested !== 'string' || !requested || requested.includes('\0')) throw new Error('APPROVED_DOCUMENT_PATH_INVALID');
  const path = remote.shellKind === 'cmd' ? win32 : posix;
  const originalRoot = remote.binding?.workDir;
  const root = remote.shellKind === 'cmd' && originalRoot ? comparableWindowsPath(originalRoot) : originalRoot;
  requested = remote.shellKind === 'cmd' ? comparableWindowsPath(requested) : requested;
  if (!root || !path.isAbsolute(root)) throw new Error('TASK_DEVICE_BINDING_MISSING');
  const relative = path.isAbsolute(requested) ? path.relative(root, requested) : path.normalize(requested);
  if (!relative || relative === '.' || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) {
    throw new Error('APPROVED_DOCUMENT_OUTSIDE_BINDING');
  }
  return relative;
}

export async function readRemoteApprovedDocuments(remote, paths, expected = {}) {
  if (!remote.binding?.deviceId) throw new Error('TASK_DEVICE_BINDING_MISSING');
  const directory = await mkdtemp(join(tmpdir(), 'lingxi-approved-'));
  try {
    const result = {};
    for (const [kind, key] of [['requirement', 'requirementContent'], ['testCases', 'testCaseContent']]) {
      const requested = paths[kind];
      const remotePath = documentRemotePath(remote, requested);
      const localPath = join(directory, kind + '.md');
      const download = await runLingxiDownload({ cli: remote.lingxiCli, session: remote.session,
        binding: remote.binding, home: remote.home, localPath, remotePath });
      if (download.timedOut) throw new Error('APPROVED_DOCUMENT_READ_TIMEOUT:' + kind);
      if (download.exitCode !== 0) throw new Error('APPROVED_DOCUMENT_READ_FAILED:' + kind);
      const bytes = await readFile(localPath);
      if (!bytes.length || bytes.length > 100_000) throw new Error('APPROVED_DOCUMENT_SIZE_INVALID:' + kind);
      const hash = createHash('sha256').update(bytes).digest('hex');
      if (expected[kind] && hash !== expected[kind]) throw new Error('APPROVED_DOCUMENT_HASH_MISMATCH:' + kind);
      result[key] = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      result[kind + 'Hash'] = hash;
    }
    return result;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
