// Simulate missing or altered copies in a disposable catalog. Never touch
// the release fixture or substitute an invented read exception.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {review} from '../src/core.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
test('real files fail closed when the archive is corrupt, recover on repair, and prefer a verified primary',async t=>{
  const base=join(root,'.local');
  mkdirSync(base,{recursive:true});
  const tmp=mkdtempSync(join(base,'fixture-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  for(const folder of ['src','tests','corpus/archive','corpus/primary'])
    mkdirSync(join(tmp,folder),{recursive:true});
  for(const path of ['src/core.mjs','src/formats.mjs','src/cases.mjs','tests/challenge.mjs'])
    copyFileSync(join(root,path),join(tmp,path));
  const {cases,diskReader}=await import(pathToFileURL(join(tmp,'src/cases.mjs')).href);
  const item=cases.find(x=>x.id==='correction');
  const run=()=>review(item.claim,item.docs,{read:diskReader});
  const primary=join(tmp,'corpus/primary/C2.txt');
  const backup=join(tmp,'corpus/archive/C2.txt');
  const valid=readFileSync(join(root,'corpus/archive/C2.txt'));
  const tampered=valid.toString().replace('164/200','199/200');
  assert.notEqual(tampered,valid.toString());
  assert.equal(run().verdict,'abstain');
  writeFileSync(backup,tampered);
  const unavailable=run();
  assert.equal(unavailable.verdict,'abstain');
  assert.deepEqual(unavailable.sources,[]);
  assert.ok(unavailable.steps.some(s=>s.tool==='read' && !s.ok && s.result.includes('digest mismatch')));
  writeFileSync(backup,valid);
  const restored=run();
  assert.equal(restored.verdict,'refuted');
  assert.ok(restored.citations.every(c=>c.route==='archive'));
  writeFileSync(primary,tampered);
  assert.equal(run().citations[0].route,'archive');
  writeFileSync(primary,valid);
  writeFileSync(backup,tampered);
  const normal=run();
  assert.equal(normal.delta,'3');
  assert.equal(normal.citations[0].route,'primary');
  assert.ok(!normal.steps.some(s=>s.tool==='read' && s.detail.includes('archive')));
});
