import {test} from 'node:test';
import assert from 'node:assert/strict';
import {review} from '../src/core.mjs';
import {assess} from '../src/instruments.mjs';
import {pairedPacket} from '../src/pairs.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const claim={study:'Light',split:'eval',a:'Lynx',b:'Swift',min:'7',asOf:'2026-12-27'};
const header='Light | eval | Lynx | Swift';
const table=header+'\nExact matches | 100 clips | 90 | 80';
const tall='Light eval, frozen set of 100 clips\nModel | Exact matches\nSwift | 80\nLynx | 90';
const order='On the same 100 Light eval clips, Swift and Lynx produced 80 and 90 exact matches, respectively.';
const narrative='Lynx matched 90 of the 100 Light eval clips. Swift matched 80 of the same 100.';
const gold={verdict:'supported',sources:['T'],counts:[90,80],n:100};
const doc=body=>({id:'T',kind:'paper',day:'2026-12-15',body});
const run=body=>review(claim,[doc(body)]);
test('reject contradictory metrics and annotated or piped afterthoughts',()=>{
  for (const text of [
    table+'\nPartial matches | 100 clips | 2 | 3\nExact matches | 100 clips | 71 | 80',
    tall+'\nLynx | 71*', tall+'\nControl | 22\nLynx | 71*',
    narrative+'\nLynx matched 71 of 100 Light eval clips. | revised',
    order+'\nRevision | Swift now has 96 matches.', order+'\n'+table.replace('90','91')
  ])assert.equal(run(text).verdict,'abstain',text);
});
test('explicit ordering and tall tables verify model association, range, denominator and scope',()=>{
  for (const text of [order,tall,tall.replace('Swift | 80','|:---|---:|\n| Swift | 80 |')]){
    const r=run(text);
    assert.deepEqual(r.counts,[90,80]);
    assert.ok(assess({claim,docs:[doc(text)],gold},r).pass);
    assert.equal(r.citations[0].model,'Swift');
    const fake=structuredClone(r);
    fake.citations[0].column=2;
    assert.equal(assess({claim,docs:[doc(text)],gold},fake).pass,false);
  }
  for(const text of [order.replace(', respectively',''),order.replace('80','80%'),order.replace('Swift','Lynx'),
      order.replace('Light','Night'),order.replace('produced','approximately produced'),tall.replace('80','180'),
      tall.replace('eval','dev'),tall.replace('Swift','Lynx'),tall.replace('\nSwift','\fSwift'),tall+'\nMoth | 54',
      tall.replace('Exact matches','Relative gain'),tall.replace('80','80.1')])
    assert.equal(run(text).verdict,'abstain',text);
});
test('future ID reuse is ignored consistently by the agent and each scorer',()=>{
  const docs=[{...doc('Future'),day:'2026-12-28'},doc(tall)];
  const response=review(claim,docs);
  const item={claim,gold,docs,id:'cutoff'};
  assert.ok(assess(item,response).pass);
  const proc=spawnSync('python3',['-B',fileURLToPath(new URL('./oracle.py',import.meta.url))],
    {input:JSON.stringify([{...item,response}]),encoding:'utf8',timeout:5000});
  assert.equal(proc.status,0,proc.stderr);
  assert.equal(JSON.parse(proc.stdout).passed,1);
});
test('quoted label spaces are data while padded IDs cannot disguise duplicates',()=>{
  const csv='id,expected,Candidate,Control\n1,"x","x ",y\n2,z,q,z';
  const p=pairedPacket(csv,{min:'0'});
  assert.deepEqual(p.summary.counts,[0,1]);
  assert.equal(review(p.claim,p.docs).verdict,'refuted');
  assert.throws(()=>pairedPacket(csv+'\n" 1 ",a,b,c'));
  assert.throws(()=>pairedPacket(csv+'\n3,"  ",a,c'));
});
test('metric rows cannot mask a conflicting grid or an annotated target',()=>{
  for(const text of [
    table+'\nErrors | 100 | 10 | 20\nExact matches | 100 clips | 20 | 80',
    table+'\nLight | eval | Lynx* | 25/100',
    table+'\nLight | eval | Swift (recheck) | 99/100'
  ]) assert.equal(run(text).verdict,'abstain',text);
  assert.equal(run(table+'\nLight | eval | Lynx-2 | 25/100').verdict,'supported');
});
