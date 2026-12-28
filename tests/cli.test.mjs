import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('..',import.meta.url));
const invoke=(args,input)=>spawnSync(process.execPath,['--import','./tests/no-network.mjs','margin.mjs',...args],{
  cwd,timeout:90000,encoding:'utf8',env:{HOME:cwd+'.local',PATH:process.env.PATH},input
});
test('real CLI accepts synthetic input and does not invent a gold score',()=>{
  const x=invoke(['check','--json'],readFileSync(cwd+'corpus/example.json'));
  assert.equal(x.status,0,x.stderr);
  const r=JSON.parse(x.stdout);
  assert.equal(r.scores,null);
  assert.equal(r.response.delta,'2.5');
  assert.deepEqual(r.response.sources,['N8']);
});
test('real offline CLI runs the complete benchmark without an outbound connection',()=>{
  const x=invoke(['bench']);
  assert.equal(x.status,0,x.stderr);
  assert.match(x.stdout,/Development \| guarded \| 34\/34/);
});
test('demo, override, invalid claims and untrusted disk pointers',()=>{
  const x=invoke(['demo','correction','--as-of','2026-12-17','--json']);
  assert.equal(x.status,0,x.stderr);
  assert.equal(JSON.parse(x.stdout).response.delta,'8');
  assert.equal(invoke(['demo','--min','-1']).status,1);
  assert.equal(invoke(['check'],'{"docs":[{"disk":true}]}').status,1);
});
test('saved local reviews replay without gold, reject a changed quote and detect a revised source',()=>{
  const item=JSON.parse(readFileSync(cwd+'corpus/example.json'));
  const measured=JSON.parse(invoke(['check','--json'],JSON.stringify(item)).stdout);
  assert.equal(measured.scores,null);
  assert.equal(measured.audit.consistent,true);
  assert.equal(measured.audit.arithmetic,true);
  assert.deepEqual(measured.audit.quotes,[true,true]);
  assert.equal(measured.spans.at(-2).name,'audit');
  assert.equal(measured.spans.at(-2).attributes['eval.local'],true);
  const {mode,steps,observations,active,proposal,...decision}=measured.response;
  const audit=packet=>invoke(['audit','--json'],JSON.stringify(packet));
  const review={...item,decision};
  const same=audit(review);
  assert.equal(same.status,0,same.stderr);
  assert.equal(JSON.parse(same.stdout).matchesSavedDecision,true);
  const forged=structuredClone(review);
  forged.decision.citations[0].quote+=' (changed)';
  const altered=audit(forged);
  assert.equal(altered.status,2,altered.stderr);
  assert.equal(JSON.parse(altered.stdout).matchesSavedDecision,false);
  review.docs[1].body=review.docs[1].body.replace('34/40','39/40');
  assert.equal(audit(review).status,2);
  assert.equal(audit(item).status,1);
});
test('no-reference abstention checks its shape without claiming a scored verdict',()=>{
  const r=invoke(['demo','conflict','--min','6','--json']);
  assert.equal(r.status,0,r.stderr);
  const {scores,spans,audit}=JSON.parse(r.stdout);
  assert.equal(scores,null);
  assert.equal(audit.kind,'abstention-shape');
  assert.equal(audit.grounded,null);
  assert.equal(audit.arithmetic,null);
  assert.equal(spans.at(-2).attributes['eval.local'],false);
});
