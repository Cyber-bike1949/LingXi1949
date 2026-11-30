import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { OrchestratorStore } from '../src/store.mjs';

const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));

test('task keeps its project binding while new tasks use the changed default', () => {
  const root = mkdtempSync(join(tmpdir(), 'lingxi-binding-test-'));
  const home = join(root, 'home'); const projectPath = join(root, 'project.json');
  const remote = join(root, 'remote.mjs'); const log = join(root, 'sessions.log');
  writeFileSync(remote, "import {appendFileSync} from 'node:fs';const a=process.argv.slice(2);appendFileSync(" + JSON.stringify(log) + ",a[a.indexOf('--session')+1]+'\\n');console.log(JSON.stringify({status:'SUCCESS',exitCode:0,stdout:'ok',stderr:''}));");
  const project = {repository:'owner/test',developmentBranchPattern:'feat/{taskId}',commands:['test'],runtime:{
    remote:{lingxiCli:remote,session:'DEVICE_A',worktreeRoot:'/work',shellKind:'posix'},
    agent:{executable:'dummy',args:[],target:'remote'},workflows:{required:[],rc:{workflow:'rc.yml',required:[]}}
  }};
  const req=join(root,'req.md'), cases=join(root,'cases.md');
  writeFileSync(req,'approved requirement'); writeFileSync(cases,'approved tests');
  const invoke = (...args) => spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});
  const ok = (...args) => { const result=invoke(...args); assert.equal(result.status,0,result.stderr); };
  const create = id => ok('task-create','--home',home,'--project',projectPath,'--id',id,'--title','test','--repository','owner/test','--branch','feat/'+id,'--base-sha','a'.repeat(40),'--approved-by','test','--requirement-file',req,'--test-case-file',cases);
  writeFileSync(projectPath,JSON.stringify(project));
  create('TASK-A');
  ok('task-run-next','--home',home,'--id','TASK-A','--project',projectPath);
  project.runtime.remote.session='DEVICE_B';
  writeFileSync(projectPath,JSON.stringify(project));
  ok('task-run-next','--home',home,'--id','TASK-A','--project',projectPath);
  create('TASK-B');
  ok('task-run-next','--home',home,'--id','TASK-B','--project',projectPath);
  assert.deepEqual(readFileSync(log,'utf8').trim().split(/\r?\n/),['DEVICE_A','DEVICE_A','DEVICE_B']);
  const denied=invoke('task-remote-exec','--home',home,'--id','TASK-A','--lingxi-cli',remote,'--session','DEVICE_B','--remote-command','echo test');
  assert.notEqual(denied.status,0);
  assert.match(denied.stderr,/TASK_REMOTE_BINDING_MISMATCH/);
  assert.deepEqual(readFileSync(log,'utf8').trim().split(/\r?\n/),['DEVICE_A','DEVICE_A','DEVICE_B']);
  const deniedAgent=invoke('task-agent-run','--home',home,'--id','TASK-B','--executable','other');
  assert.notEqual(deniedAgent.status,0);
  assert.match(deniedAgent.stderr,/TASK_AGENT_OVERRIDE_NOT_ALLOWED/);
  ok('task-agent-run','--home',home,'--id','TASK-B','--role','developer');
  assert.deepEqual(readFileSync(log,'utf8').trim().split(/\r?\n/),['DEVICE_A','DEVICE_A','DEVICE_B','DEVICE_B']);
  project.runtime.agent = { executable:'codex', args:['exec','-'], target:'local',
    mcp:{name:'lingxi',command:process.execPath,serverArgs:[remote,'serve','--session','DEVICE_A']} };
  writeFileSync(projectPath,JSON.stringify(project));
  const wrongMcp=invoke('task-create','--home',home,'--project',projectPath,'--id','TASK-C','--title','test','--repository','owner/test','--branch','feat/TASK-C','--base-sha','a'.repeat(40),'--approved-by','test','--requirement-file',req,'--test-case-file',cases);
  assert.notEqual(wrongMcp.status,0);
  assert.match(wrongMcp.stderr,/TASK_MCP_BINDING_MISMATCH/);
  assert.deepEqual(readFileSync(log,'utf8').trim().split(/\r?\n/),['DEVICE_A','DEVICE_A','DEVICE_B','DEVICE_B']);
});

test('legacy task without a project snapshot fails closed', () => {
  const store = new OrchestratorStore(':memory:');
  store.createTask({id:'OLD',title:'old',repository:'owner/test',branch:'feat/old',baseSha:'a'.repeat(40),requirementHash:createHash('sha256').update('x').digest('hex'),testCaseHash:createHash('sha256').update('y').digest('hex'),requirementContent:'x',testCaseContent:'y'});
  assert.throws(() => store.taskProject('OLD'), /TASK_PROJECT_SNAPSHOT_MISSING/);
});
