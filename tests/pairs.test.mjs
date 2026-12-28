import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {pairedPacket} from '../src/pairs.mjs';
import {review} from '../src/core.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const csv=readFileSync(root+'evidence/runs.csv','utf8');
const sample='id,expected,A,B\none,x,x,y\ntwo,x,y,x';
test('measured example refutes the rounded-up claim, every omission matches brute force',()=>{
  const {claim,docs,summary}=pairedPacket(csv);
  const r=review(claim,docs);
  assert.equal(r.delta,'52.941176470588');
  assert.equal(r.verdict,'refuted');
  const lines=csv.trim().split('\n');
  const affected=[];
  for(let line=1;line<lines.length;line++){
    const sub=pairedPacket(lines.filter((_,i)=>i!==line).join('\n'));
    if(review(sub.claim,sub.docs).verdict!==r.verdict) affected.push(line+1);
  }
  assert.deepEqual(summary.flips,affected);
  assert.equal(affected.length,16);
});
test('quotes, embedded comma, TSV, BOM, CRLF, spaces and exact case',()=>{
  const x=pairedPacket('\ufeffid,expected,A,B\r\nx,"red,green","red,green",blue\r\ny,"a""b","A""b","a""b"\r\n');
  assert.equal(x.summary.aOnly,1);
  assert.equal(x.summary.bOnly,1);
  assert.equal(x.rows[1].gold,'a"b');
  assert.deepEqual(pairedPacket(sample.replaceAll(',','\t')).summary,pairedPacket(sample).summary);
});
test('malformed inputs fail closed',()=>{
  for(const text of [sample+'\n one ,a,b,c',sample+'\nthree,x,,x',sample+'\nthree,"unclosed,y,n',
    sample.replace('expected','target'),sample.replace('A,B','A,A'),sample.replace('A,B','<script>,B'),
    sample+'\nthree,more,than,four,fields',sample+'\n\n',sample.split('\n').slice(0,2).join('\n')]){
    assert.throws(()=>pairedPacket(text));
  }
});
test('real pairs CLI on novel input, isolated from cached scores',()=>{
  const proc=spawnSync(process.execPath,['--import','./tests/no-network.mjs','margin.mjs','pairs','--json','--min','0'],{
    cwd:root, env:{PATH:process.env.PATH,HOME:root+'.local'},encoding:'utf8',input:sample,timeout:12000});
  assert.equal(proc.status,0,proc.stderr);
  const result=JSON.parse(proc.stdout);
  assert.equal(result.response.verdict,'supported');
  assert.equal(result.summary.n,2);
  assert.deepEqual(result.summary.flips,[2]);
  assert.ok(result.spans.length>1);
});
