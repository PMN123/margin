import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {diskReader} from './cases.mjs';

function inspect(batch) {
  const proc=spawnSync('python3',['-B',fileURLToPath(new URL('../tests/oracle.py',import.meta.url))],{
    input:JSON.stringify(batch),encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024
  });
  if (proc.status!==0) throw new Error(proc.error?.message || proc.stderr || 'Python oracle unavailable.');
  return JSON.parse(proc.stdout);
}
const mutations={
  quote:c=>c.response.citations[0].quote+='!',
  page:c=>c.response.citations[0].page++,
  line:c=>c.response.citations[0].line++,
  endLine:c=>c.response.citations[0].endLine++,
  column:c=>c.response.citations[0].column++,
  format:c=>c.response.citations[0].format='other',
  unit:c=>c.response.citations[0].unit='unrelated',
  cohort:c=>c.response.citations[0].cohort='wrong',
  study:c=>c.claim.study+='-alt',
  split:c=>c.claim.split+='-alt',
  model:c=>c.response.citations[0].model+='-other',
  count:c=>c.response.counts[0]++,
  sample:c=>c.response.n++,
  difference:c=>c.response.diff++,
  source:c=>c.response.citations[0].id='missing-copy',
  future:c=>c.claim.asOf='1900-01-01',
  delta:c=>c.response.delta=String(Number(c.response.delta)+0.001),
  route:c=>c.response.citations[0].route='unknown',
  duplicate:c=>c.response.citations.push(c.response.citations[0]),
  exact:c=>c.response.exact=!c.response.exact
};

export function crossCheck(items,rows) {
  const oracle={},rechecks=[];
  for(const mode of ['baseline','primary','guarded']) {
    const packets=items.map(({id,docs,claim,gold},i)=>{
      const {scores,spanCount,...response}=rows[i][mode];
      return {id,claim,gold,response,docs:docs.map(d=>d.disk?{...d,archive:diskReader(d,'archive')}:d)};
    });
    const result=inspect(packets);
    const disagreement=rows.filter(r=>r[mode].scores.pass===Object.hasOwn(result.failures,r.id));
    if(disagreement.length) throw new Error('Scorer disagreement, '+mode+' · '+disagreement.map(r=>r.id).join(', '));
    oracle[mode]=result;
    if(mode==='guarded') rechecks.push(...packets.filter(p=>
      p.response.verdict!=='abstain' && !Object.hasOwn(result.failures,p.id)));
  }
  const altered=[];
  for (const p of rechecks){
    for(const [name,edit] of Object.entries(mutations)){
      const x=structuredClone(p);
      x.id+='_'+name;
      edit(x);
      altered.push(x);
    }
  }
  const result=inspect(altered);
  const survived=altered.filter(p=>!Object.hasOwn(result.failures,p.id)).map(p=>p.id);
  if(survived.length || !altered.length) throw new Error('Mutation check failed '+survived.join(', '));
  return {oracle,mutations:{kinds:Object.keys(mutations),answers:rechecks.length,attempted:altered.length,
    rejected:result.count-result.passed, survived}};
}
