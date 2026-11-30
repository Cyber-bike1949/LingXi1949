import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProcess } from '../src/process.mjs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';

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
if(args[0]==='binding'){const session=args[args.indexOf('--session')+1];console.log(JSON.stringify({session,deviceId:'test-device',workDir:'/work',shell:'/bin/sh'}));process.exit(0);}
if(args[args.indexOf('--expected-device')+1]!=='test-device'||args[args.indexOf('--expected-workdir')+1]!=='/work'||args[args.indexOf('--expected-shell')+1]!=='/bin/sh'){console.error('BINDING_NOT_PINNED');process.exit(1);}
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

test('authenticated CLI server creates tasks using a captured device binding', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lingxi-web-binding-')); const home = join(root, 'home');
  const remote = join(root, 'remote.mjs'); const gh = join(root, process.platform === 'win32' ? 'gh.exe' : 'gh'); const project = join(root, 'project.json');
  executable(remote, `
import {writeFileSync} from 'node:fs';
const args=process.argv.slice(2); const session=args[args.indexOf('--session')+1];
if(args[0]==='binding'){console.log(JSON.stringify({session,deviceId:'device-a',workDir:'/work',shell:'/bin/sh'}));process.exit(0);}
if(args[0]==='config'){console.log('{}');process.exit(0);}
if(args[args.indexOf('--expected-device')+1]!=='device-a'){process.exit(1);}
if(args[0]==='download'){const path=args[args.indexOf('--path')+1];const data=path==='requirement.md'?'requirement':path==='tests.md'?'cases':'';if(!data)process.exit(1);writeFileSync(args[args.indexOf('--local')+1],data);process.exit(0);}
console.log(JSON.stringify({status:'SUCCESS',exitCode:0,stdout:'ok',stderr:''}));`);
  copyFileSync(process.execPath, gh); chmodSync(gh, 0o700);
  const preload=join(root,'gh-preload.cjs');
  writeFileSync(preload, `if (process.execPath === ${JSON.stringify(gh)}) { console.log('${sha}'); process.exit(0); }`);
  writeFileSync(project, JSON.stringify({repository:'owner/example',developmentBranchPattern:'feat/{taskId}',commands:['true'],runtime:{
    remote:{lingxiCli:remote,session:'session-a',worktreeRoot:'/work'}, agent:{executable:'dummy',args:[],target:'remote'}, gh,
    workflows:{required:['CI'],rc:{workflow:'rc.yml',required:['RC']}}
  }}));
  const token = 'test-token-'.repeat(4);
  const child = spawn(process.execPath,[cli,'serve','--home',home,'--project',project,'--port','0'],{
    env:{...process.env,LINGXI_ORCHESTRATOR_TOKEN:token,NODE_OPTIONS: '--require="'+preload.replaceAll('\\','/')+'"'},stdio:['ignore','pipe','pipe']
  });
  let stdout=''; let stderr='';
  child.stdout.on('data', chunk => { stdout += chunk; }); child.stderr.on('data', chunk => { stderr += chunk; });
  try {
    const deadline=Date.now()+15000; let address;
    while (!address && Date.now()<deadline) {
      if (child.exitCode !== null) throw new Error('server exited: '+stderr);
      address=stdout.match(/"listening":\s*"([^"]+)"/)?.[1];
      if (!address) await new Promise(resolve=>setTimeout(resolve,25));
    }
    assert.ok(address,stdout+'\n'+stderr);
    const response=await fetch(address+'/tasks',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({title:'test',approvedBy:'tester',requirement:'requirement',testCases:'cases',confirmed:true})});
    const result=await response.json();
    assert.equal(response.status,201,JSON.stringify(result));
    const show=await runProcess(process.execPath,[cli,'task-show','--home',home,'--id',result.id]);
    assert.equal(show.exitCode,0,show.stderr);
    assert.equal(JSON.parse(show.stdout).task.repository,'owner/example');
    const hash=value=>createHash('sha256').update(value).digest('hex');
    const remoteRequest={title:'remote',approvedBy:'tester',deviceId:'device-a',requirementPath:'/work/requirement.md',testCasesPath:'/work/tests.md',requirementHash:hash('requirement'),testCasesHash:hash('cases'),confirmed:true};
    const post=body=>fetch(address+'/tasks',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
    const wrong=await post({...remoteRequest,deviceId:'device-b'});
    assert.equal(wrong.status,400);
    assert.equal((await wrong.json()).error,'APPROVED_DOCUMENT_DEVICE_MISMATCH');
    const remoteResponse=await post(remoteRequest);
    const remoteResult=await remoteResponse.json();
    assert.equal(remoteResponse.status,201,JSON.stringify(remoteResult));
    const remoteShow=await runProcess(process.execPath,[cli,'task-show','--home',home,'--id',remoteResult.id]);
    const remoteTask=JSON.parse(remoteShow.stdout);
    assert.ok(remoteTask.events.some(event=>event.type==='TASK_CREATED'&&event.data.documentRefs.deviceId==='device-a'));

  } finally {
    if (child.exitCode === null) { const exited=once(child,'exit'); child.kill('SIGTERM'); await exited; }
  }
});
