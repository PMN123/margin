import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import {headline} from './src/core.mjs';
import {catalogItems as cases} from './src/suites.mjs';

// Local-only by design. Load SDK modules after setting the telemetry switch.
process.env.AGENT_LEARNING_TELEMETRY = 'off';
const root = fileURLToPath(new URL('.', import.meta.url));
const [command='demo', ...args] = process.argv.slice(2);
const help = 'node margin.mjs demo [case-id] [--min 5] [--as-of YYYY-MM-DD] [--json]\n' +
  'node margin.mjs pairs [--min 5] < runs.csv\nnode margin.mjs check [--json] < packet.json\nnode margin.mjs audit [--json] < margin-review.json\nnode margin.mjs list | bench [--save] | build | verify';
async function main() {
  if (command==='pairs') return (await import('./src/pair-cli.mjs')).pairCLI(args);
  if (command==='list') return console.log(cases.map(c=>c.id.padEnd(18)+c.title).join('\n'));
  if (command==='--help') return console.log(help);
  if (['demo','check','audit'].includes(command)) {
    const custom=command!=='demo';
    const {measure} = await import('./src/instruments.mjs');
    const id = custom || args[0]?.startsWith('--') ? 'correction' : args.shift() || 'correction';
    const item = custom ? {id:'stdin',...input()} : cases.find(c=>c.id===id);
    if (!item) throw new Error('Unknown case. Run node margin.mjs list.');
    let claim = custom ? {...item.claim} : item.claim;
    let json = false;
    while (args.length) {
      const flag = args.shift();
      if (flag==='--json') json=true;
      else if (command==='audit') throw new Error(help);
      else if (flag==='--min') claim={...claim,min:args.shift()};
      else if (flag==='--as-of') claim={...claim,asOf:args.shift()};
      else throw new Error(help);
    }
    const output = await measure(item,'guarded',claim);
    const r=output.response;
    if (command==='audit') {
      if (!item.decision) throw new Error('Expected a saved review with a decision.');
      const {verdict,reason,sources,citations,counts,n,diff,delta,exact}=r;
      const replay=JSON.parse(JSON.stringify({verdict,reason,sources,citations,counts,n,diff,delta,exact}));
      output.matchesSavedDecision=isDeepStrictEqual(replay,item.decision);
      if (!output.matchesSavedDecision) process.exitCode=2;
    }
    if (output.audit && !output.audit.consistent) process.exitCode=2;
    if (json) return console.log(JSON.stringify({claim,...output},null,2));
    console.log('\nMARGIN   /   '+(custom?'Local input':'Synthetic review')+'   /   '+claim.asOf+'\n'+headline(claim)+'\n');
    for (const s of r.steps) console.log((s.ok?'  ':'! ')+s.tool.padEnd(10)+s.detail+'  →  '+s.result);
    console.log('\n'+r.verdict.toUpperCase()+'   '+r.reason);
    if (r.delta) console.log('100 × ('+r.counts.join(' − ')+') / '+r.n+(r.exact?' = ':' ≈ ')+r.delta+' pp');
    const shown=new Set();
    for (const c of r.citations) {
      const ref=c.id+' p.'+c.page+' L'+c.line+(c.endLine===c.line?'':'–'+c.endLine);
      if(!shown.has(ref)) console.log('['+ref+'] '+c.quote);
      shown.add(ref);
    }
    console.log('\nTraceAI · '+output.spans.length+' local spans'+
      (output.scores?'   /   Future AGI verdict + evidence · '+(output.scores.pass?'PASS':'MISS'):'   /   No reference verdict'));
    if(output.audit) console.log((output.audit.quotes.length?'Future AGI · ':'')+output.audit.summary);
    if(command==='audit') console.log('Saved decision · '+(output.matchesSavedDecision?'MATCH':'MISMATCH · inspect the evidence before reuse'));
    return;
  }
  if (['bench','build','verify'].includes(command)) {
    if (args.length && !(command==='bench' && args.length===1 && args[0]==='--save')) throw new Error(help);
    const {benchmark,report}=await import('./src/benchmark.mjs');
    const result=await benchmark();
    const summary=report(result);
    console.log(summary.split('## Case ledger')[0]);
    if (args.includes('--save') || command!=='bench') {
      const {build}=await import('./src/build.mjs');
      const files=build(root,result,{verify:command==='verify',withPage:command!=='bench'});
      console.log((command==='verify'?'Reproduced ':'Wrote ')+files.join(', '));
    }
    return;
  }
  throw new Error(help);
}
function input() {
  const data=readFileSync(0,'utf8');
  if (data.length>500000) throw new Error('Input exceeds 500k characters.');
  const {claim,docs,decision}=JSON.parse(data);
  if (!Array.isArray(docs) || docs.some(d=>!d || typeof d!=='object' || 'disk' in d)) throw new Error('Expected inline documents without disk references.');
  return {claim, docs, decision};
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
