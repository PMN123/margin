import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {catalogItems,suiteNames} from './suites.mjs';
import {diskReader} from './cases.mjs';
import {report} from './benchmark.mjs';

const json=value=>JSON.stringify(value,null,2)+'\n';

// Embed our own small renderer and shared decision logic for file://. The page
// contains normalized measured SDK spans and intentionally no network client.
function page(root,results){
  const read=file=>readFileSync(root+file,'utf8');
  const packets=catalogItems.map(({id,title,claim,docs,suite})=>({
    id,title,claim,suite,docs:docs.map(d=>d.disk?{...d,archive:diskReader(d,'archive')}:d)
  }));
  const benchmark={
    totals:results.totals,names:suiteNames,attacks:results.audit.mutations,
    before:JSON.parse(read('evidence/prior-replay.json')),
    examples:Object.fromEntries(results.rows.map(r=>[r.id,results.traces[r.id].guarded])),
    rows:results.rows.map(({id,title,suite,gold,baseline,guarded})=>({
      id,title,suite,gold,first:baseline.verdict,final:guarded.verdict,pass:guarded.scores.pass,
      baselinePass:baseline.scores.pass
    }))
  };
  const payload=JSON.stringify({packets,benchmark}).replaceAll('<','\\u003c');
  const kernel=['src/formats.mjs','src/core.mjs','src/pairs.mjs'].map(read).join('\n')
    .replace(/^export /gm,'').replace(/^import .*;$/gm,'');
  const ui=['ui/desk.js','ui/compose.js','ui/pairs.js'].map(read).join('\n');
  const script="'use strict';\nconst {packets,benchmark} = "+payload+";\n"+kernel+'\n'+ui;
  return read('ui/shell.html').replace('/*STYLE*/',()=>read('ui/desk.css')).replace('/*SCRIPT*/',()=>script);
}

export function outputs(root,results,withPage=true){
  const {traces,audit,rows,totals}=results;
  const runs=rows.filter(r=>r.suite==='development').map(
    r=>[r.id,r.gold.verdict,r.guarded.verdict,r.baseline.verdict].join(','));
  const files={
    'evidence/scores.json':json({totals,rows}),
    'evidence/traces.json':json(traces),
    'evidence/audit.json':json(audit),
    'evidence/REPORT.md':report(results),
    'evidence/runs.csv':['id,expected,Guarded,BM25',...runs].join('\n')+'\n'
  };
  if(withPage)files['Margin.html']=page(root,results);
  return files;
}

export function build(root,results,{verify=false,withPage=true}={}){
  const files=outputs(root,results,withPage);
  if(!verify)mkdirSync(root+'evidence',{recursive:true});
  for (const [file,data] of Object.entries(files)) {
    if (verify) {
      if(readFileSync(root+file,'utf8')!==data) throw new Error('Replay mismatch: '+file);
    } else writeFileSync(root+file,data);
  }
  return Object.keys(files);
}
