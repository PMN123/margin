import {test} from 'node:test';
import assert from 'node:assert/strict';
import {levels,reset,solve} from '../src/environment.mjs';

function edited(level,change,seed=1) {
  const env=reset(level,seed);
  return solve({...env,step(action){
    if(action.op==='submit') change(action.answer);
    return env.step(action);
  }});
}
test('Three levels, with fresh numeric variants and no labels in the initial view',()=>{
  const decisions=new Set();
  for(let seed=0;seed<32;seed++) for(const level of levels) {
    const env=reset(level,seed);
    assert.doesNotMatch(JSON.stringify(env.observation),/gold|body|archive|verdict|reward/);
    const out=solve({...env,step(action){
      if(level!=='dispute' && action.op==='submit') decisions.add(action.answer.verdict);
      return env.step(action);
    }});
    assert.equal(out.reward,1);
    if(level==='recover') assert.match(out.history.join('|'),/primary\|read C\d+ archive/);
    assert.throws(()=>env.step({op:'submit'}),/Reset/);
  }
  assert.equal(decisions.size,2);
});
test('A score or answer cannot be asserted, guessed without reading or reused after reset',()=>{
  for(const level of levels) {
    let saved;
    edited(level,answer=>{saved=answer;});
    assert.equal(reset(level).step({op:'submit',answer:saved,reward:1}).reward,0);
    assert.equal(edited(level,a=>Object.assign(a,saved),73).reward,0);
    assert.equal(edited(level,a=>a.reward=1).reward,0);
    assert.equal(edited(level,a=>a.verdict=a.verdict==='abstain'?'supported':'abstain').reward,0);
    assert.equal(edited(level,a=>a.verdict={toString:'refuted'}).reward,0);
  }
});
test('A forged clause, duplicate quote, stale route or fake conflict loses the episode',()=>{
  for(const mutate of [a=>a.delta='100',a=>a.citations[0].quote+='!',a=>a.citations[0].route='primary',
    a=>a.sources.push('fake'),a=>a.citations[1]=a.citations[0],a=>a.citations[1].hits++,
    a=>a.citations[0].page=2,a=>a.counts[0]++,a=>a.citations[0].line++]) {
    assert.equal(edited('recover',mutate).reward,0);
  }
  assert.equal(edited('dispute',a=>a.conflict[0].body='made up').reward,0);
  assert.equal(edited('dispute',a=>a.conflict[1]=a.conflict[0]).reward,0);
});
test('Tool calls use server state and repeated reads exhaust the budget',()=>{
  const {observation,step}=reset('check');
  const id=observation.catalog[0].id;
  observation.catalog[0].id='modified';
  const read={op:'read',id,route:'primary'};
  const first=step(read);
  first.copy.body='modified';
  assert.notEqual(step(read).copy.body,first.copy.body);
  for(let i=0;i<2;i++) assert.equal(step(read).reward,0);
  assert.equal(step(read).status,'no final answer');
  assert.equal(reset('check').step({...read,id:'hidden'}).reward,0);
});
