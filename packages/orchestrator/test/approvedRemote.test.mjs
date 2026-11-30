import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { documentRemotePath, readRemoteApprovedDocuments } from '../src/approvedRemote.mjs';

test('reads approved files from the pinned session and rejects changed content', async () => {
  const root=mkdtempSync(join(tmpdir(),'lingxi-approved-test-'));
  const mock=join(root,'mock.mjs'); const source=join(root,'source.json');
  writeFileSync(source,JSON.stringify({'iteration/requirement.md':'需求原文','iteration/tests.md':'测试原文'}));
  writeFileSync(mock, "import {readFileSync,writeFileSync} from 'node:fs';const a=process.argv.slice(2);const v=k=>a[a.indexOf(k)+1];if(a[0]!=='download'||v('--session')!=='session-a'||v('--expected-device')!=='device-a'||v('--expected-workdir')!=='/bound'||v('--expected-shell')!=='/bin/sh')process.exit(2);const data=JSON.parse(readFileSync(" + JSON.stringify(source) + ",'utf8'))[v('--path')];if(!data)process.exit(1);writeFileSync(v('--local'),data);");
  const remote={lingxiCli:mock,session:'session-a',shellKind:'posix',binding:{deviceId:'device-a',workDir:'/bound',shell:'/bin/sh'}};
  const paths={requirement:'/bound/iteration/requirement.md',testCases:'iteration/tests.md'};
  const approved=await readRemoteApprovedDocuments(remote,paths);
  assert.equal(approved.requirementContent,'需求原文');
  assert.equal(approved.testCaseContent,'测试原文');
  await readRemoteApprovedDocuments(remote,paths,{requirement:approved.requirementHash,testCases:approved.testCasesHash});
  writeFileSync(source,JSON.stringify({'iteration/requirement.md':'篡改后','iteration/tests.md':'测试原文'}));
  await assert.rejects(readRemoteApprovedDocuments(remote,paths,{requirement:approved.requirementHash,testCases:approved.testCasesHash}),/APPROVED_DOCUMENT_HASH_MISMATCH:requirement/);
  await assert.rejects(readRemoteApprovedDocuments(remote,{...paths,testCases:'missing.md'}),/APPROVED_DOCUMENT_READ_FAILED:testCases/);
  assert.throws(()=>documentRemotePath(remote,'../outside.md'),/APPROVED_DOCUMENT_OUTSIDE_BINDING/);
  assert.throws(()=>documentRemotePath(remote,'/other/outside.md'),/APPROVED_DOCUMENT_OUTSIDE_BINDING/);
  const windows={shellKind:'cmd',binding:{workDir:'D:\\project\\root'}};
  assert.equal(documentRemotePath(windows,'D:\\project\\root\\迭代\\需求.md'),'迭代\\需求.md');
  assert.throws(()=>documentRemotePath(windows,'D:\\outside\\需求.md'),/APPROVED_DOCUMENT_OUTSIDE_BINDING/);
});
