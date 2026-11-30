import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProcess } from '../src/process.mjs';

const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
const sha = 'a'.repeat(40);

function executable(path, body) {
  writeFileSync(path, `#!${process.execPath}\n${body}`, { mode: 0o700 });
  chmodSync(path, 0o700);
}

test('runs an approved task through RC gates, automatic formal release, and artifact evidence', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lingxi-cli-e2e-')); const home = join(root, 'home');
  const remote = join(root, 'fake-lingxi.mjs'); const gh = join(root, 'fake-gh.mjs'); const project = join(root, 'project.json');
  executable(remote, `
const args=process.argv.slice(2); const command=args[args.indexOf('--command')+1] ?? '';
if(args[0]==='config'){ console.log(JSON.stringify({ok:true})); process.exit(0); }
const sha='${sha}'; const stdout=command.includes('rev-parse HEAD') ? 'HEAD:'+sha+'\\nREMOTE:'+sha+'\\n' : 'ok\\n';
console.log(JSON.stringify({status:'SUCCESS',exitCode:0,stdout,stderr:''}));`);
  executable(gh, `
import {mkdirSync,writeFileSync} from 'node:fs';
const a=process.argv.slice(2); if(a[0]==='run'&&a[1]==='list'){console.log(JSON.stringify([
 {databaseId:1,name:'CI',status:'completed',conclusion:'success',url:'https://example/ci',headSha:'${sha}'},
 {databaseId:2,name:'E2E',status:'completed',conclusion:'success',url:'https://example/e2e',headSha:'${sha}'},
 {databaseId:3,name:'LingXi RC Build',status:'completed',conclusion:'success',url:'https://example/rc',headSha:'${sha}'},\n {databaseId:4,name:'Obsidian Plugin Release',status:'completed',conclusion:'success',url:'https://example/release',headSha:'${sha}'}]));}
else if(a[0]==='api'){console.log('${sha}');}\nelse if(a[0]==='release'&&a[1]==='view'){console.log(JSON.stringify({tagName:a[2],url:'https://github.com/owner/example/releases/tag/'+a[2],isDraft:false}));}
else if(a[0]==='run'&&a[1]==='download'){const d=a[a.indexOf('--dir')+1];mkdirSync(d,{recursive:true});writeFileSync(d+'/artifact.txt','rc artifact\\n');}
process.exit(0);`);
  writeFileSync(project, JSON.stringify({ repository: 'owner/example', developmentBranchPattern: 'feat/ai-{taskId}', commands: ['true'], runtime: {
    remotes: { development: { lingxiCli: remote, session: 'dev', worktreeRoot: '/work/dev' }, test: { lingxiCli: remote, session: 'test', worktreeRoot: '/work/test' } },
    taskMirror: { remotePath: '.lingxi-orchestrator/tasks.json', remoteFinalPath: '/mirror/tasks.json' },
    agent: { executable: 'claude', args: ['-p'], target: 'remote' }, tester: { executable: 'claude', args: ['-p'], target: 'remote' }, gh,
    workflows: { required: ['CI'], e2eRequired: ['E2E'], e2eDispatch: { workflow: 'e2e.yml' }, rc: { workflow: 'lingxi-rc.yml', required: ['LingXi RC Build'] } }, release: { autoAfterGate: true, approvedBy: 'approved-baseline:v6.0', unit: 'obsidian-plugin', required: ['Obsidian Plugin Release'] }
  } }));
  const requirement = join(root, 'requirement.md'); const cases = join(root, 'cases.md'); writeFileSync(requirement, '# Requirement\n'); writeFileSync(cases, '# Cases\n');
  const create = await runProcess(process.execPath, [cli, 'task-create', '--home', home, '--project', project, '--id', 'RND-E2E', '--title', 'E2E', '--repository', 'owner/example', '--branch', 'feat/ai-RND-E2E', '--base-sha', sha, '--approved-by', 'tester', '--requirement-file', requirement, '--test-case-file', cases]);
  assert.equal(create.exitCode, 0, create.stderr);
  const request = await runProcess(process.execPath, [cli, 'rc-request', '--home', home, '--id', 'RND-E2E', '--version', '1.0.0-rc.1']);
  assert.equal(request.exitCode, 0, request.stderr);
  const run = await runProcess(process.execPath, [cli, 'task-run-all', '--home', home, '--id', 'RND-E2E', '--project', project, '--max-steps', '12']);
  assert.equal(run.exitCode, 0, `${run.stderr}\n${run.stdout}`);
  const show = await runProcess(process.execPath, [cli, 'task-show', '--home', home, '--id', 'RND-E2E']);
  const result = JSON.parse(show.stdout);
  assert.equal(result.task.state, 'RELEASED', `${show.stdout}\nRUN:${run.stdout}`);
  assert.ok(result.nodes.every(node => node.state === 'SUCCEEDED'));
  assert.ok(result.events.some(event => event.type === 'TASK_MIRROR_UPDATED'), 'configured task mirror must be published during task execution');
  assert.equal(result.events.some(event => event.type === 'TASK_MIRROR_FAILED'), false);
  assert.equal(result.artifacts.length, 1);
  assert.match(result.artifacts[0].sha, /^[0-9a-f]{64}$/);
});
