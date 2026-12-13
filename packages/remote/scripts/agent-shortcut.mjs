import { execFileSync } from 'node:child_process';
import { lstatSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

function powershellLiteral(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

function createWindowsShortcut(agentPath, installRoot, runPowerShell) {
  const script = [
    "$desktop = [Environment]::GetFolderPath('Desktop')",
    "if ([string]::IsNullOrWhiteSpace($desktop)) { throw 'Desktop folder is unavailable' }",
    "$shortcutPath = Join-Path $desktop 'LingXi1949 Agent.lnk'",
    "$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcutPath)",
    `$shortcut.TargetPath = ${powershellLiteral(agentPath)}`,
    `$shortcut.WorkingDirectory = ${powershellLiteral(installRoot)}`,
    "$shortcut.Description = 'Start LingXi1949 Agent'",
    '$shortcut.Save()',
  ].join('\n');
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  runPowerShell('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { stdio: 'ignore' });
  return { created: true, path: 'Desktop\\LingXi1949 Agent.lnk' };
}

function createLinuxShortcut(agentPath, installRoot, home) {
  const shortcutPath = join(home, 'lingxi1949');
  const resolvedAgentPath = resolve(agentPath);
  let stat;
  try {
    stat = lstatSync(shortcutPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (stat) {
    if (!stat.isSymbolicLink()) {
      return { created: false, path: shortcutPath, reason: '已有同名文件，未覆盖' };
    }

    const oldTarget = readlinkSync(shortcutPath);
    const managedRoot = `${resolve(dirname(installRoot))}${sep}`;
    const oldResolvedTarget = resolve(dirname(shortcutPath), oldTarget);
    const oldRelativeToManagedRoot = relative(managedRoot, oldResolvedTarget);
    const isManagedAgentLink = isAbsolute(oldResolvedTarget)
      && !oldRelativeToManagedRoot.startsWith(`..${sep}`)
      && oldRelativeToManagedRoot !== '..'
      && basename(oldResolvedTarget) === 'lingxi1949'
      && basename(dirname(oldResolvedTarget)) === 'bin';

    if (oldResolvedTarget === resolvedAgentPath) {
      return { created: false, path: shortcutPath, reason: '已存在' };
    }
    if (!isManagedAgentLink) {
      return { created: false, path: shortcutPath, reason: '已有非 LingXi 符号链接，未覆盖' };
    }
    unlinkSync(shortcutPath);
  }

  symlinkSync(resolvedAgentPath, shortcutPath);
  return { created: true, path: shortcutPath };
}

export function createAgentShortcut({
  agentPath,
  installRoot,
  platform = process.platform,
  home = homedir(),
  runPowerShell = execFileSync,
}) {
  if (platform === 'win32') return createWindowsShortcut(agentPath, installRoot, runPowerShell);
  if (platform === 'linux') return createLinuxShortcut(agentPath, installRoot, home);
  return null;
}
