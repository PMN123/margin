// Each episode belongs to the referee. The policy receives only JSON observations.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {assess} from './instruments.mjs';
import {review} from './core.mjs';

export const levels=['check','recover','dispute'];

function scenario(level,seed) {
  if(!levels.includes(level) || !Number.isSafeInteger(seed)) throw Error('Invalid episode.');
  const [x,y,z,swap]=createHash('sha256').update(String(seed)).digest();
  const claim={study:'Study-'+seed,split:'test',a:'Trial',b:'Reference',min:'5',asOf:'2026-12-20'};
  const row=(model,value)=>[claim.study,claim.split,model,value+'/200'].join(' | ');
  const b=110+x%60;
  const a=b+6+y%9;
  const table=(value)=>'EXACT MATCH\n'+row('Trial',value)+'\n'+row('Reference',b);
  const paper=(id,body)=>({id,day:'2026-12-01',kind:'paper',body});
  const first=paper('R'+z,table(a));
  const docs=[first];
  let counts=[a,b];
  if(level==='recover') {
    // The revision changes the decision on either side of the threshold.
    counts=[b+(a-b>=10 ? 8 : 12),b];
    docs.push({id:'C'+x,day:'2026-12-12',kind:'correction',replaces:first.id,archive:table(counts[0])});
  }
  if(level==='dispute') docs.push(paper('R'+(z+1),table(a-b>=10?b+7:b+13)));
  const gold=level==='dispute' ? {verdict:'abstain',sources:[]} : {
    verdict:counts[0]-b>=10?'supported':'refuted', sources:[docs.at(-1).id],counts,n:200
  };
  if(swap%2) docs.reverse();
  return {claim,docs,gold};
}

export function reset(level,seed=1) {
  const item=scenario(level,seed);
  const {claim,docs,gold}=item;
  const reads=new Map();
  const history=[];
  const budget=5;
  let done=false;
  function result(status) {
    done=true;
    return {done,reward:Number(status==='verified'),status,history:[...history]};
  }
  function grade(answer) {
    if(!answer || typeof answer!=='object' || !Array.isArray(answer.sources) ||
        !Array.isArray(answer.citations)) return 'invalid answer';
    const active=docs.filter(d=>!docs.some(other=>other.replaces===d.id));
    if(!active.every(d=>reads.has(d.id))) return 'unread active evidence';
    // No agent-provided scores, trace assertions, explanations or arbitrary fields.
    const keys=['verdict','sources','citations'];
    if(gold.verdict==='abstain') {
      keys.push('conflict');
      // Supply conflicting source IDs and actual excerpts in either order.
      if(!Array.isArray(answer.conflict) || answer.conflict.length!==2 ||
          !active.every(d=>answer.conflict.some(c=>isDeepStrictEqual(c,reads.get(d.id)))))
        return 'missing conflict proof';
    } else {
      keys.push('counts','n','diff','delta','exact');
      if(typeof answer.delta!=='string' || answer.citations.length!==2 || !answer.citations.every(c=>
        c && c.valid===true && c.cohort===null && c.unit===null && c.format==='row' && reads.get(c.id)?.route===c.route && typeof c.quote==='string' &&
        typeof c.model==='string' && typeof c.format==='string')) return 'unobserved citation';
    }
    if(!isDeepStrictEqual(Object.keys(answer).sort(),keys.sort())) return 'incorrect answer schema';
    const checked=assess(item,{...answer,reason:'Two active tables disagree.'});
    return checked.pass && checked.sources===1 ? 'verified':'incorrect evidence or decision';
  }
  function step(action) {
    if(done) throw Error('Reset before starting a new episode.');
    history.push('invalid');
    if(!action || typeof action!=='object') return result('invalid action');
    if(action.op==='submit') {
      history[history.length-1]='submit';
      try {return result(grade(action.answer));}
      catch (e) {
        if(/^Expected a local/.test(e.message)) throw e;
        return result('malformed answer');
      }
    }
    const doc=docs.find(d=>d.id===action.id);
    if(action.op!=='read' || !doc || !['primary','archive'].includes(action.route)) return result('invalid action');
    const route=action.route;
    history[history.length-1]='read '+doc.id+' '+route;
    if(history.length>=budget) return result('no final answer');
    const body=route==='primary'?doc.body:doc.archive;
    const copy={id:doc.id,route,body:body??null};
    if(body!==undefined) reads.set(doc.id,structuredClone(copy));
    return {done:false,reward:0,remaining:budget-history.length,copy};
  }
  return {observation:{claim:{...claim},catalog:docs.map(({body,archive,...meta})=>meta),remaining:budget}, step};
}

// Reference policy uses the same observation and action API as a judge's agent.
export function solve({observation:{claim,catalog},step}) {
  const copies=[];
  for(const doc of catalog) {
    if(catalog.some(d=>d.replaces===doc.id)) continue;
    let {copy}=step({op:'read',id:doc.id,route:'primary'});
    if(copy.body===null) ({copy}=step({op:'read',id:doc.id,route:'archive'}));
    copies.push(copy);
  }
  const response=review(claim,catalog,{read:(doc,route)=>{
    const copy=copies.find(x=>x.id===doc.id && x.route===route);
    if(!copy) throw Error('Unavailable');
    return copy.body;
  }});
  const {verdict,sources,citations,counts,n,diff,delta,exact}=response;
  const answer=verdict==='abstain'?{verdict,sources,citations,conflict:copies}:
    {verdict,sources,citations,counts,n,diff,delta,exact};
  return step({op:'submit',answer});
}
