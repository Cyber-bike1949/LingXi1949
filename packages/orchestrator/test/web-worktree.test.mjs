import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { taskPrompt } from '../src/project.mjs';
import { parseTestVerification } from '../src/git.mjs';
import { createHash } from 'node:crypto';

const childEnv = { ...process.env }; delete childEnv.NODE_TEST_CONTEXT;
const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
const git = (cwd, ...args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const write = (path, value) => writeFileSync(path, value, 'utf8');

test('tester prompt prohibits code changes, commits and pushes', () => {
  const docs = { requirementContent: 'Add a health endpoint', testCaseContent: 'GET /health returns 200' };
  const hash = x => createHash('sha256').update(x).digest('hex');
  const task = { id: 'TEST', requirementHash: hash(docs.requirementContent), testCaseHash: hash(docs.testCaseContent) };
  const prompt = taskPrompt(task, 'tester', { commands: ['node --test'] }, docs);
  assert.ok(prompt.prohibited.includes('commit'));
  assert.ok(prompt.prohibited.includes('push'));
  assert.ok(prompt.gitInstructions.some(x => x.includes('without changing tracked files')));
  const sha = 'a'.repeat(40);
  assert.equal(parseTestVerification('HEAD:' + sha, sha).passed, true);
  assert.equal(parseTestVerification('HEAD:' + sha + '\nDIRTY: M app.mjs', sha).reason, 'TEST_WORKTREE_DIRTY');
  assert.equal(parseTestVerification('HEAD:' + 'b'.repeat(40), sha).reason, 'TEST_DELIVERY_SHA_CHANGED');
});

// Real Git worktrees and Node HTTP tests; AI and GitHub are deterministic test doubles.
for (const mode of ['retry', 'dirty-tester', 'changed-head', 'dirty-quality', 'manual-tester']) {
  test('real Web worktree regression: ' + mode, { timeout: 60000 }, () => {
    const root = mkdtempSync(join(tmpdir(), 'lingxi-web-regression-'));
    const repo = join(root, 'repo'); const origin = join(root, 'origin.git');
    const home = join(root, 'state'); const settings = join(root, 'settings.json');
    mkdirSync(repo); git(root, 'init', '--bare', origin); git(repo, 'init');
    git(repo, 'config', 'user.email', 'test@example.invalid'); git(repo, 'config', 'user.name', 'Regression Test');
    write(join(repo, 'server.mjs'), "import { createServer } from 'node:http';\nexport const server = createServer((req, res) => { res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify({status:'broken'})); });\n");
    write(join(repo, 'web.test.mjs'), "import test from 'node:test'; import assert from 'node:assert/strict'; import {server} from './server.mjs';\ntest('health endpoint', async () => { await new Promise(r=>server.listen(0,'127.0.0.1',r)); try { const r=await fetch('http://127.0.0.1:'+server.address().port+'/health'); assert.equal(r.status,200); assert.equal((await r.json()).status,'ok'); } finally { await new Promise(r=>server.close(r)); } });\n");
    write(join(repo, 'dirty.mjs'), "import {appendFileSync} from 'node:fs'; appendFileSync('server.mjs','\\n// changed by quality command\\n');\n");
    git(repo, 'add', '.'); git(repo, 'commit', '-m', 'baseline'); git(repo, 'remote', 'add', 'origin', origin);
    const base = git(repo, 'rev-parse', 'HEAD');
    const remote = join(root, 'remote.mjs'); const agent = join(root, 'agent.mjs'); const gh = join(root, 'github.mjs');
    const count = join(root, 'attempts'); const project = join(root, 'project.json');
    write(settings, JSON.stringify({repo, origin, mode, count, root}));
    write(remote, `import {spawnSync} from 'node:child_process';
const a=process.argv.slice(2), get=k=>a[a.indexOf(k)+1];
if(a[0]==='binding') {console.log(JSON.stringify({session:get('--session'),deviceId:'fixture',workDir:${JSON.stringify(repo)},shell:${JSON.stringify(process.platform === 'win32' ? 'cmd.exe' : '/bin/sh')}}));}
else if(a[0]==='config') console.log('{}');
else { const r=spawnSync(get('--command'),{shell:true,cwd:${JSON.stringify(repo)},encoding:'utf8'}); console.log(JSON.stringify({status:r.status===0?'SUCCESS':'FAILED',exitCode:r.status??1,stdout:r.stdout??'',stderr:r.stderr??''})); process.exitCode=r.status??1; }`);
    write(agent, `import {readFileSync,writeFileSync,existsSync} from 'node:fs'; import {spawnSync} from 'node:child_process'; import {join} from 'node:path';
const cfg=JSON.parse(readFileSync(${JSON.stringify(settings)},'utf8'));
let input=''; for await (const chunk of process.stdin) input+=chunk; const p=JSON.parse(input.trim());
const git=(...a)=>{const r=spawnSync('git',a,{cwd:p.worktree,encoding:'utf8'});if(r.status!==0)throw Error(r.stderr);return r.stdout.trim();};
if(p.role==='developer') {
  const n=existsSync(cfg.count)?Number(readFileSync(cfg.count,'utf8'))+1:1;writeFileSync(cfg.count,String(n));
  const source=join(p.worktree,'server.mjs');
  if(cfg.mode!=='retry'||n>1) {writeFileSync(source,readFileSync(source,'utf8').replace("status:'broken'","status:'ok'"));}
  git('add','.');git('commit','--allow-empty','-m','development-'+n);git('push','origin','HEAD:'+p.branch);
} else if((cfg.mode==='dirty-tester'||cfg.mode==='manual-tester')) {writeFileSync(join(p.worktree,'server.mjs'),readFileSync(join(p.worktree,'server.mjs'),'utf8')+'\\n// unauthorized modification\\n');}
else if(cfg.mode==='changed-head') {git('commit','--allow-empty','-m','unauthorized-tester-commit');}
console.log('fixture agent completed');`);
    write(gh, `#!/usr/bin/env node
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';import {spawnSync} from 'node:child_process';import {join} from 'node:path';
const cfg=JSON.parse(readFileSync(${JSON.stringify(settings)},'utf8')),a=process.argv.slice(2);
const sha=spawnSync('git',['--git-dir',cfg.origin,'rev-parse','refs/heads/feat/WEB-1'],{encoding:'utf8'}).stdout.trim();
if(a[0]==='api')console.log(sha);
else if(a[0]==='run'&&a[1]==='list')console.log(JSON.stringify(['CI','RC'].map((name,i)=>({databaseId:i+1,url:'https://example.invalid/run/'+i,name,status:'completed',conclusion:'success',headSha:sha}))));
else if(a[0]==='run'&&a[1]==='download'){const d=a[a.indexOf('--dir')+1];mkdirSync(d,{recursive:true});writeFileSync(join(d,'web.txt'),'fixture artifact');}
else console.log('{}');`);
    chmodSync(gh, 0o700);
    const remoteConfig = suffix => ({lingxiCli:remote, session:'fixture', worktreeRoot:join(root,suffix), repositoryRoot:repo, shellKind:process.platform==='win32'?'cmd':'posix'});
    const role = {executable:process.execPath,args:[agent],target:'remote'};
    write(project, JSON.stringify({repository:'fixture/web',developmentBranchPattern:'feat/{taskId}',commands:mode==='dirty-quality'?['node dirty.mjs']:['node --test web.test.mjs'],runtime:{remotes:{development:remoteConfig('dev'),test:remoteConfig('test')},agent:role,tester:role,gh,workflows:{required:['CI'],e2eRequired:[],rc:{workflow:'rc.yml',required:['RC']}},release:{autoAfterGate:false}}}));
    const requirement=join(root,'requirement.md'),cases=join(root,'cases.md');write(requirement,'Fix the health endpoint');write(cases,'GET /health returns status ok');
    const run=(...args)=>{const r=spawnSync(process.execPath,[cli,...args,'--home',home],{encoding:'utf8',timeout:50000,env:childEnv});assert.equal(r.status,0,(r.stderr??'')+'\n'+(r.stdout??''));return JSON.parse(r.stdout);};
    try {
      run('task-create','--project',project,'--id','WEB-1','--title','Web smoke','--repository','fixture/web','--branch','feat/WEB-1','--base-sha',base,'--approved-by','regression-test','--requirement-file',requirement,'--test-case-file',cases);
      run('rc-request','--id','WEB-1','--version','0.1.0-rc.1');
      const execution = run('task-run-all','--id','WEB-1','--project',project,'--max-steps',mode==='manual-tester'?'4':'20',...(mode==='retry'?['--auto-retry','true']:[]));
      if(mode==='manual-tester') run('task-agent-run','--id','WEB-1','--role','tester');
      const result=run('task-show','--id','WEB-1');
      for (const step of execution.steps) if (step.exitCode !== undefined) assert.equal(step.exitCode,0,step.stderr);
      if(mode==='retry') {
        assert.equal(result.task.state,'RC_READY',JSON.stringify({task:result.task,nodes:result.nodes,failures:result.events.filter(e=>e.type==='AGENT_FINISHED'||e.type==='QUALITY_COMMANDS_FINISHED')}));
        assert.equal(readFileSync(count,'utf8'),'2');
        assert.ok(existsSync(join(root,'test','WEB-1')));
        assert.ok(existsSync(join(root,'test','WEB-1-attempt-1')));
        assert.ok(result.events.some(e=>e.type==='TEST_WORKTREE_VERIFIED'&&e.data.passed));
      } else {
        assert.equal(result.task.state,'FIXING',JSON.stringify(result));
        assert.equal(result.nodes.find(n=>n.kind===(mode==='dirty-quality'?'local-verify':'test')).state,'FAILED');
        assert.equal(result.nodes.find(n=>n.kind==='ci').state,'PENDING');
        assert.ok(result.events.some(e=>e.type==='TEST_WORKTREE_VERIFIED'&&e.data.reason===(mode==='changed-head'?'TEST_DELIVERY_SHA_CHANGED':'TEST_WORKTREE_DIRTY')));
      }
    } finally { rmSync(root,{recursive:true,force:true}); }
  });
}
