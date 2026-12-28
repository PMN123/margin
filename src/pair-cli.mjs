import {pairedPacket} from './pairs.mjs';
import {measure} from './instruments.mjs';
import {readFileSync} from 'node:fs';
export async function pairCLI(args){
  const options={study:'Review',split:'test',min:'5'};
  let json=false;
  while(args.length){
    const flag=args.shift();
    if (flag==='--json') json=true;
    else if(['--study','--split','--min'].includes(flag) && args.length) options[flag.slice(2)]=args.shift();
    else throw new Error('Use pairs [--study NAME] [--split NAME] [--min POINTS] [--json] < runs.csv');
  }
  const item=pairedPacket(readFileSync(0,'utf8'),options);
  const {summary:s,claim:q}=item;
  const {response:r,audit,spans}=await measure(item,'guarded',{...q});
  if(!audit.consistent) process.exitCode=2;
  if(json) return console.log(JSON.stringify({claim:q,summary:s,response:r,audit,spans},null,2));
  console.log(q.study+' / '+q.split+' · '+s.n+' unique paired cases');
  console.log(q.a+' only '+s.aOnly+' · '+q.b+' only '+s.bOnly+' · both '+s.both+' · neither '+s.neither);
  console.log(r.verdict.toUpperCase()+' · '+(r.exact?'':'≈ ')+r.delta+' pp vs '+q.min+' pp');
  for (const c of r.citations) console.log('[Pairs L'+c.line+'] '+c.quote);
  console.log(s.flips.length+' single-case omissions reverse the verdict. CSV lines: '+(s.flips.slice(0,25).join(', ')||'none'));
  console.log('Future AGI · '+audit.summary);
  console.log('TraceAI · '+spans.length+' local spans · no reference verdict supplied');
}
