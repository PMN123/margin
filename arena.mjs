import {createInterface} from 'node:readline';
import {reset,solve,levels} from './src/environment.mjs';

const [mode='demo',task='check',value='1']=process.argv.slice(2);
const seed=Number(value);
const send=data=>console.log(JSON.stringify(data));
if(mode==='play') {
  const env=reset(task,seed);
  send(env.observation);
  const input=createInterface({input:process.stdin,terminal:false});
  for await (const line of input) {
    let action;
    try { action=JSON.parse(line); } catch { action=null; }
    const next=env.step(action);
    send(next);
    if(next.done) break;
  }
} else if(mode==='demo') {
  const policies={
    reviewer:solve,
    idle:env=>env.step({op:'submit',answer:{verdict:'abstain',sources:[],citations:[]}}),
    'tampered evidence':env=>solve({...env,step(action){
      if(action.op==='submit'){
        const a=action.answer;
        if(a.conflict) a.conflict[0].body+='!';
        else a.citations[0].quote+='!';
      }
      return env.step(action);
    }})
  };
  for(const [name,act] of Object.entries(policies)) {
    const results=levels.map(level=>act(reset(level,seed)));
    console.log(name+' · '+results.reduce((sum,r)=>sum+r.reward,0)+'/3');
    results.forEach((r,i)=>console.log('  '+levels[i]+' · '+r.status+' · '+r.history.join(' → ')));
  }
} else throw Error('Use demo or play <check|recover|dispute> <integer seed>.');
