import { spawnSync } from 'node:child_process';
import { execFileSync } from 'node:child_process';

const packageManagers = ['apt-get', 'dnf', 'yum', 'zypper', 'apk'];

function findExecutable(name) {
  const result = spawnSync('sh', ['-lc', `command -v ${name}`], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

function run(command, args, options = {}) {
  return execFileSync(command, args, { stdio: 'inherit', timeout: 600_000, ...options });
}

export function ensureBubblewrap({
  platform = process.platform,
  uid = typeof process.getuid === 'function' ? process.getuid() : undefined,
  which = findExecutable,
  execute = run,
} = {}) {
  if (platform !== 'linux') throw new Error('STRICT_AI_RUNTIME_UNAVAILABLE: strict AI currently requires Linux with bubblewrap');

  let bwrap = which('bwrap');
  if (!bwrap) {
    const manager = packageManagers.find(which);
    if (!manager) {
      throw new Error('STRICT_AI_RUNTIME_UNAVAILABLE: install bubblewrap with your Linux distribution package manager before configuring AI.');
    }

    const useSudo = uid !== 0;
    if (useSudo && !which('sudo')) {
      throw new Error('STRICT_AI_RUNTIME_UNAVAILABLE: bubblewrap is missing and sudo is unavailable. Install bubblewrap as root, then rerun setup.');
    }
    if (useSudo) {
      try { execute('sudo', ['-v']); }
      catch (error) {
        throw new Error(`STRICT_AI_RUNTIME_UNAVAILABLE: could not obtain sudo authorization to install bubblewrap. Install it manually as root, then rerun setup. ${error.message}`);
      }
    }

    const invoke = (args) => execute(useSudo ? 'sudo' : manager, useSudo ? [manager, ...args] : args);
    const managerName = manager.split('/').at(-1);
    try {
      if (managerName === 'apt-get') invoke(['update']);
      if (managerName === 'zypper') invoke(['--non-interactive', 'install', 'bubblewrap']);
      else if (managerName === 'apk') invoke(['add', 'bubblewrap']);
      else invoke(['install', '-y', 'bubblewrap']);
    } catch (error) {
      throw new Error(`STRICT_AI_RUNTIME_UNAVAILABLE: could not install bubblewrap with ${managerName}. Install it manually, then rerun setup. ${error.message}`);
    }

    bwrap = which('bwrap');
    if (!bwrap) throw new Error('STRICT_AI_RUNTIME_UNAVAILABLE: package installation completed but bwrap is still not on PATH.');
  }

  try {
    execute(bwrap, [
      '--die-with-parent', '--new-session', '--unshare-user', '--uid', '0', '--gid', '0',
      '--unshare-pid', '--unshare-ipc', '--unshare-uts',
      '--ro-bind', '/usr', '/usr', '--ro-bind-try', '/lib', '/lib', '--ro-bind-try', '/lib64', '/lib64',
      '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--', '/usr/bin/true',
    ], { stdio: 'ignore', timeout: 15_000 });
  } catch (error) {
    throw new Error(`STRICT_AI_RUNTIME_UNAVAILABLE: bubblewrap is installed but its user-namespace sandbox cannot start. Check that unprivileged user namespaces are enabled. ${error.message}`);
  }

  return true;
}
