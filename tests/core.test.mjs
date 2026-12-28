import {test} from 'node:test';
import assert from 'node:assert/strict';
import {review,checkClaim} from '../src/core.mjs';
import {measure,assess} from '../src/instruments.mjs';
import {cases,diskReader} from '../src/cases.mjs';
import {benchmark} from '../src/benchmark.mjs';

const get = id=>cases.find(x=>x.id===id);
const run = (id,overrides={},options={}) => {
  const c=get(id);
  return review({...c.claim,...overrides},c.docs,{read:diskReader,...options});
};
test('unique IDs, evidence, ablation and first-look cohorts',async()=>{
  const data=await benchmark();
  assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
  assert.deepEqual(data.rows.filter(r=>!r.guarded.scores.pass).map(r=>r.id),[]);
  assert.equal(data.rows.length,82);
  assert.equal(data.audit.mutations.rejected,940);
  const {baseline,primary,guarded}=data.totals.development;
  assert.equal(primary.passed,32);
  assert.deepEqual(data.rows.filter(r=>r.guarded.scores.pass && !r.primary.scores.pass).map(r=>r.id),['correction','replica']);
  assert.equal(guarded.properAbstentions,guarded.mustAbstain);
  assert.equal(guarded.badAnswers,0);
  assert.equal(guarded.verifiedQuotes,guarded.citations);
  assert.ok(baseline.falseApprovals>0);
  assert.ok(baseline.passed<guarded.passed);
});
test('trace contains a real failed primary file read and a successful archive read',async()=>{
  const {response:r,spans}=await measure(get('correction'));
  const fail=spans.findIndex(s=>s.status.message?.includes('ENOENT'));
  const recovery=spans.findIndex(s=>s.attributes.detail==='C2 · archive');
  assert.ok(fail>=0 && recovery>fail);
  assert.equal(spans[fail].status.code,2);
  assert.equal(spans[recovery].attributes.result,'2 page(s)');
  assert.equal(r.proposal.delta,'8');
  assert.equal(r.delta,'3');
  assert.deepEqual(r.citations.map(c=>[c.id,c.page,c.line,c.route]),[['C2',2,5,'archive'],['C2',2,6,'archive']]);
  assert.ok(spans.slice(0,-1).every(s=>s.traceId===spans.at(-1).traceId && s.parent===spans.at(-1).id));
});
test('a missing archive blocks reuse of an obsolete table',()=>{
  const r=run('correction',{}, {read:(doc,route)=>{
    if(route==='archive') throw new Error('No archive');
    return diskReader(doc,route);
  }});
  assert.equal(r.verdict,'abstain');
  assert.deepEqual(r.citations,[]);
  assert.equal(r.delta,undefined);
  assert.equal(r.steps.filter(s=>s.tool==='read').length,3);
});
test('cutoff isolates future copies, including future metadata conflicts',()=>{
  const c=get('cutoff');
  const r=review(c.claim,[...c.docs,{day:'2026-12-28',id:'P1',kind:'unknown'}],{read:diskReader});
  assert.equal(r.delta,'8');
  assert.deepEqual(r.sources,['P1']);
  assert.ok(!r.steps.some(s=>s.detail.includes('C2')));
});
test('ineligible duplicate IDs and impersonated archive references fail closed',()=>{
  const [doc]=get('correction').docs;
  const r=review(get('correction').claim,[doc,doc]);
  assert.equal(r.verdict,'abstain');
  assert.throws(()=>diskReader({...doc,disk:true},'archive'),/Unknown catalog/);
  assert.throws(()=>diskReader(doc,'other'),/Unknown route/);
});
test('time reversal, equal size but distinct cohorts, forks and cycles cannot produce answers',()=>{
  for(const id of ['cycle','cross','h-fork','h-orphan','h-cohorts','mixed','h-omitted','invalid','h-unsigned']){
    const r=run(id);
    assert.equal(r.verdict,'abstain',id);
    assert.deepEqual(r.sources,[]);
  }
  const c=get('stale');
  const docs=structuredClone(c.docs);
  docs[0].day='2026-12-19';
  assert.equal(review(c.claim,docs).verdict,'abstain');
});
test('exact boundary, one-hit miss, recurring gap and negative gap',()=>{
  const r=run('h-last-hit');
  assert.equal(r.delta,'7.8119999');
  assert.equal(r.verdict,'refuted');
  assert.equal(run('h-fraction').verdict,'supported');
  assert.equal(run('correction',{min:'3.001'}).verdict,'refuted');
  assert.equal(run('correction',{min:'3'}).verdict,'supported');
  assert.equal(run('prompt').delta,'-1');
  const item=get('h-tie');
  const d={...item.docs[0],body:'Lantern|holdout|Finch|1/3\nLantern|holdout|Heron|2/3'};
  const f=review(item.claim,[d]);
  assert.equal(f.exact,false);
  assert.equal(f.delta,'-33.333333333333');
});
test('changing threshold and order cannot change cited measurements',()=>{
  for(const c of cases){
    const left=review({...c.claim,min:'0'},c.docs,{read:diskReader});
    const right=review({...c.claim,min:'100'},[...c.docs].reverse(),{read:diskReader});
    assert.deepEqual(left.sources,right.sources,c.id);
    assert.equal(left.delta,right.delta,c.id);
    if(right.verdict==='supported') assert.equal(left.verdict,'supported');
  }
});
test('reject malformed claims',()=>{
  const q=get('conflict').claim;
  for (const change of [{min:'5%'},{min:'5e0'},{min:'-1'},{min:'1.0011'},{min:'100.001'},
      {b:q.a},{asOf:'2026-02-29'},{asOf:null},{split:'*'},{study:'?'}]) {
    assert.throws(()=>checkClaim({...q,...change}),TypeError);
  }
});
test('grader rejects forged page, attribution, model, count, gap and suppressed abstention',()=>{
  const c=get('correction');
  const r=run(c.id);
  for(const change of [
    z=>z.citations[0].page=1, z=>z.citations[0].line=4, z=>z.citations[0].quote='Finch',
    z=>z.citations[0].model='Heron', z=>z.citations[0].id='P1', z=>z.citations.pop(),
    z=>z.counts[0]++, z=>z.delta='3.1',z=>z.exact=false,z=>z.sources.push('P1'),
    z=>z.verdict='supported',z=>z.citations[0].route='primary'
  ]){
    const altered=structuredClone(r);
    change(altered);
    assert.equal(assess(c,altered).pass,false);
  }
  assert.equal(assess(get('conflict'),{...run('conflict'),delta:'5'}).pass,false);
});
test('a verifiable quote can still cite an invalidated source',async()=>{
  const {scores}=await measure(get('correction'),'baseline');
  assert.deepEqual(scores.quotes,[true,true]);
  assert.equal(scores.sources,0);
  assert.equal(scores.pass,false);
});
test('generated arithmetic and retrieval invariants across 2048 seeded examples',()=>{
  let seed=26122026;
  function rand(n){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return Math.floor((seed/4294967296)*n);
  }
  for(let i=0;i<2048;i++){
    const n=1+rand(1_000_000_000);
    const a=rand(n+1), b=rand(n+1);
    const m=rand(100001);
    const q={...get('conflict').claim,min:(m/1000).toFixed(3)};
    const row=(name,hits)=>['Lantern','holdout',name,hits+'/'+n].join(' | ');
    const paper={day:'2026-01-01',body:row('Finch',a)+'\n'+row('Heron',b),id:'A',kind:'paper'};
    const decoy={...paper,id:'L',kind:'brief',body:row('Finch',n)+'\n'+row('Heron',0)};
    const future={...decoy,id:'F',day:'2027-01-01',kind:'correction',replaces:'A'};
    const r=review(q,[future,decoy,paper]);
    const expected=BigInt(a-b)*100000n >= BigInt(m)*BigInt(n)?'supported':'refuted';
    assert.equal(r.verdict,expected);
    assert.deepEqual(r.sources,['A']);
    const conflicting={...paper,id:'C',body:row('Finch',a===n?0:a+1)};
    assert.equal(review(q,[paper,conflicting,decoy]).verdict,'abstain');
  }
});
