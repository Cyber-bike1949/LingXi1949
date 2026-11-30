import { runtimeConfig } from './project.mjs';
import { runProcess } from './process.mjs';
import { bindingArgs } from './remote.mjs';

function mcpHome(agent) {
  if (agent.target === 'remote' || !agent.mcp) return undefined;
  const args = agent.mcp.serverArgs;
  const indices = args.flatMap((arg, index) => arg === '--home' ? [index] : []);
  if (indices.length > 1 || (indices.length && !args[indices[0] + 1])) throw new Error('TASK_MCP_HOME_INVALID');
  return indices.length ? args[indices[0] + 1] : undefined;
}

export async function captureTaskProject(project) {
  const runtime = runtimeConfig(project);
  const remotes = {};
  for (const [role, agent] of [['development', runtime.agent], ['test', runtime.tester]]) {
    const remote = runtime.remotes[role];
    const fromMcp = mcpHome(agent);
    if (remote.home && fromMcp && remote.home !== fromMcp) throw new Error('TASK_MCP_HOME_MISMATCH');
    const home = remote.home ?? fromMcp;
    const args = [remote.lingxiCli, 'binding', '--session', remote.session];
    if (home) args.push('--home', home);
    const result = await runProcess(process.execPath, args);
    if (result.exitCode !== 0) throw new Error('TASK_DEVICE_BINDING_UNAVAILABLE');
    let binding;
    try { binding = JSON.parse(result.stdout); } catch { throw new Error('TASK_DEVICE_BINDING_INVALID'); }
    if (binding.session !== remote.session) throw new Error('TASK_DEVICE_BINDING_INVALID');
    bindingArgs(binding);
    remotes[role] = { ...remote, ...(home ? { home } : {}), binding };
  }
  const snapshot = structuredClone(project);
  snapshot.runtime.remotes = remotes;
  return snapshot;
}

export function assertTaskBindings(project) {
  const runtime = runtimeConfig(project);
  for (const remote of Object.values(runtime.remotes)) {
    bindingArgs(remote.binding);
    if (remote.binding.session !== remote.session) throw new Error('TASK_DEVICE_BINDING_MISMATCH');
  }
  return runtime;
}
