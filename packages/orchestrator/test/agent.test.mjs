import test from 'node:test';
import assert from 'node:assert/strict';
import { agentConfigArgs, assertTaskMcpBinding, extractNativeSessionId, remoteAgentCommand, resumeAgentArgs } from '../src/agent.mjs';

test('adds a task-scoped LingXi MCP override without changing Codex user configuration', () => {
  const args = agentConfigArgs({ args: ['exec', '--ignore-user-config', '--sandbox', 'read-only', '--ephemeral', '-'], mcp: { name: 'lingxi-demo', command: '/usr/bin/node', serverArgs: ['/lingxi/cli.mjs', 'serve', '--session', 'session-1'], defaultToolsApprovalMode: 'approve' } });
  assert.deepEqual(args.slice(0, 6), ['exec', '--ignore-user-config', '--sandbox', 'read-only', '--ephemeral', '-c']);
  assert.ok(args.includes('mcp_servers.lingxi-demo.command="/usr/bin/node"'));
  assert.ok(args.includes('mcp_servers.lingxi-demo.args=["/lingxi/cli.mjs","serve","--session","session-1"]'));
  assert.ok(args.includes('mcp_servers.lingxi-demo.required=true'));
  assert.ok(args.includes('mcp_servers.lingxi-demo.startup_timeout_sec=30'));
  assert.ok(args.includes('mcp_servers.lingxi-demo.default_tools_approval_mode="approve"'));
  assert.equal(args.at(-1), '-');
});

test('creates a quoted remote AI command with the immutable prompt on stdin', () => {
  const command = remoteAgentCommand({ executable: 'codex', args: ['exec', '-'], prompt: { taskId: 'RND-1' }, worktree: '/worktrees/RND-1' });
  assert.match(command, /^set -e; cd '\/worktrees\/RND-1';/);
  assert.match(command, /base64 -d \| 'codex' 'exec' '-'/);
  const encoded = command.match(/printf %s '([^']+)'/)?.[1];
  assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), '{\n  "taskId": "RND-1"\n}\n');
});

test('encodes Windows remote agent prompts without shell interpolation', () => {
  const command = remoteAgentCommand({ executable: 'codex', args: ['exec', '-'], prompt: { taskId: '安全-1' }, worktree: 'D:\\work trees\\安全-1', shellKind: 'cmd' });
  const script = Buffer.from(command.split(' ').at(-1), 'base64').toString('utf16le');
  assert.match(script, /Set-Location -LiteralPath 'D:\\work trees\\安全-1'/);
  assert.match(script, /安全-1/);
  assert.match(script, /& 'codex' @agentArgs/);
});

test('captures Codex native session IDs from JSONL events and resumes with explicit arguments', () => { assert.equal(extractNativeSessionId('{\"type\":\"thread.started\",\"thread_id\":\"thread-42\"}'), 'thread-42'); assert.equal(extractNativeSessionId('{\"type\":\"item.completed\"}'), null); assert.deepEqual(resumeAgentArgs({ args: ['exec', '--json', '-'], resumeNativeSession: true, resumeArgs: ['exec', 'resume', '{sessionId}', '--json', '-'] }, 'thread-42'), ['exec', 'resume', 'thread-42', '--json', '-']); assert.deepEqual(resumeAgentArgs({ args: ['exec', '-'] }, 'thread-42'), ['exec', '-']); assert.throws(() => resumeAgentArgs({ resumeNativeSession: true, resumeArgs: ['exec', 'resume'] }, 'thread-42'), /AGENT_RESUME_ARGS_MUST_CONTAIN_SESSION_ID/); });

test('persistent MCP must use the task executor and exactly its assigned session', () => {
  const remote = { lingxiCli: '/lingxi/cli.mjs', session: 'device-a' };
  const make = serverArgs => ({ mcp: { name: 'lingxi', command: '/usr/bin/node', serverArgs } });
  assert.doesNotThrow(() => assertTaskMcpBinding(make(['/lingxi/cli.mjs','serve','--home','/private','--session','device-a']), remote));
  assert.throws(() => assertTaskMcpBinding({}, remote), /TASK_MCP_BINDING_REQUIRED/);
  assert.throws(() => assertTaskMcpBinding(make(['/lingxi/cli.mjs','serve','--session','device-b']), remote), /TASK_MCP_BINDING_MISMATCH/);
  assert.throws(() => assertTaskMcpBinding(make(['/other/cli.mjs','serve','--session','device-a']), remote), /TASK_MCP_BINDING_MISMATCH/);
  assert.throws(() => assertTaskMcpBinding(make(['/lingxi/cli.mjs','serve','--session','device-a','--session','device-b']), remote), /TASK_MCP_BINDING_MISMATCH/);
});
