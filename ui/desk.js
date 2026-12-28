const $ = id => document.getElementById(id);
const escapeHTML = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const label = {supported:'Supported',refuted:'Refuted',abstain:'Abstained'};
function badge(v){ return '<span class="badge '+v+'">'+label[v]+'</span>'; }
function pressed(id,on){ $(id).setAttribute('aria-pressed',String(on)); }
function showDesk(yes){
  $('pairs').hidden=true; pressed('pairsTab',false);
  $('desk').hidden=!yes;
  $('bench').hidden=yes;
  pressed('deskTab',yes);
  pressed('benchTab',!yes);
  window.scrollTo(0,0);
}
$('deskTab').onclick=()=>showDesk(true);
$('benchTab').onclick=()=>showDesk(false);
let selected, claim, result, docId, page, frozen, userPacket=null, tracing=false;
const quick = [['correction','Correction'],['x-prose','Narrative'],['x-grid','Grid'],['conflict','Conflict'],['join','Two sources'],['h-last-hit','Rounding']];
$('packet').innerHTML=Object.entries(benchmark.names).map(([key,name])=>
  '<optgroup label="'+escapeHTML(name)+'">'+packets.filter(p=>p.suite===key).map(p=>
  '<option value="'+p.id+'">'+escapeHTML(p.title)+'</option>').join('')+'</optgroup>').join('');
$('shortcuts').innerHTML=quick.map(([id,title])=>'<button data-pick="'+id+'">'+title+'</button>').join('');
$('packet').onchange=()=>selectCase($('packet').value);
$('reset').onclick=()=>selectCase(selected.id);
function selectCase(id){
  selected=id==='local-input'?userPacket:packets.find(p=>p.id===id);
  $('editPacket').hidden=selected!==userPacket;
  $('compose').textContent=userPacket?'Your review':'+ New review';
  $('packet').value=id;
  $('counter').textContent=selected===userPacket?'CUSTOM':String(packets.indexOf(selected)+1).padStart(2,'0')+' / '+packets.length;
  $('threshold').value=selected.claim.min;
  $('date').value=selected.claim.asOf;
  $('archive').checked=true;
  $('backup').hidden=!selected.docs.some(d=>d.archive);
  document.querySelectorAll('[data-pick]').forEach(el=>el.setAttribute('aria-pressed',String(id===el.dataset.pick)));
  tracing=false;
  rerun();
  showDesk(true);
}
function copyText(d) {return d.body ?? ($('archive').checked ? d.archive : null);}
function valueOf(r) { return r?.delta == null?'—':(r.exact?'':'≈ ')+r.delta+' pp'; }
function rerun(){
  claim={...selected.claim,min:$('threshold').value,asOf:$('date').value};
  const requestOK=$('threshold').validity.valid && $('date').validity.valid;
  try { checkClaim(claim); if(!requestOK) throw new Error(); }
  catch {
    $('claim').textContent='Check the threshold and date.';
    $('outcome').innerHTML='<p class="reason">Use a lead from 0 to 100 points with up to three decimals, and a valid date.</p>';
    $('note').disabled=true;
    $('sources').innerHTML=$('trace').innerHTML='';
    $('tools').textContent=$('tip').textContent='';
    return;
  }
  $('note').disabled=false;
  const archive=$('archive').checked;
  frozen=selected!==userPacket && claim.min===selected.claim.min && claim.asOf===selected.claim.asOf && archive;
  result=review(claim,selected.docs,{read:(d,route)=>{
    if(route==='archive' && !archive) throw new Error('Archive disabled.');
    return textReader(d,route);
  }});
  $('claim').innerHTML=escapeHTML(claim.a)+' scores at least <em>'+claim.min+' percentage points</em> above '+
    escapeHTML(claim.b)+' on '+escapeHTML(claim.study)+' ('+escapeHTML(claim.split)+').';
  if(+claim.min===0 || +claim.min===1) $('claim').textContent=headline(claim);
  const hasAnswer=result.verdict!=='abstain';
  const title=hasAnswer?'Gap of '+valueOf(result):'Needs review';
  let reason=result.reason;
  const first=result.proposal;
  if (first?.delta && hasAnswer && result.delta!==first.delta)
    reason='The first pass found '+valueOf(first)+' in '+first.sources.join(' and ')+'. '+result.reason;
  const formula=hasAnswer?'<div class="formula">100 × ('+result.counts.join(' − ')+') / '+result.n+
      (result.exact?' = ':' ≈ ')+result.delta+' pp</div>':
    '<div class="empty">No claim cleared. '+(first?.delta?'Discarded the first estimate of '+valueOf(first)+'.':'No verified comparison is available.')+'</div>';
  $('outcome').innerHTML='<div class="verdict">'+badge(result.verdict)+'<h2>'+title+'</h2></div>'+
    '<p class="reason">'+escapeHTML(reason)+'</p>'+(hasAnswer?graph(first,result):'')+formula;
  $('tools').textContent=result.steps.length+' steps';
  $('tip').innerHTML=selected.id==='correction'?
    '<b>Try it</b> &nbsp; Set the date to December 17, 2026 to see the original result. Reset, then uncheck “Use archive” to test a failed recovery.':
    '<b>Review tip</b> &nbsp; Change the minimum lead to test a different claim. The benchmark keeps its original inputs.';
  if (selected===userPacket) $('tip').textContent='Your review is local. Edit the sources or open Review note to save a replayable JSON file.';
  chooseSource(result.citations[0]?.id || result.active[0] || selected.docs[0].id);
  renderTrace();
  toggleTrace(tracing);
}
function graph(first,final){
  const a=Number(first?.delta ?? 0), b=Number(final.delta), t=Number(claim.min);
  const low=Math.min(0,a,b), high=Math.max(0,a,b,t);
  const width=(high-low)||1;
  const pos=x=>100*(x-low)/width;
  function line(title,r){
    const x=Number(r?.delta ?? 0);
    const fill=r?.delta!=null?'<b style="left:'+pos(Math.min(x,0))+'%;width:'+Math.abs(x)*100/width+'%"></b>':'';
    return '<div class="row"><span>'+title+'</span><div class="bar">'+fill+'<i style="left:'+pos(t)+'%"></i></div><strong>'+valueOf(r)+'</strong></div>';
  }
  const digits = Math.max(valueOf(first).length,valueOf(final).length,6);
  return '<div class="graph" style="--values:'+digits+'ch">'+line('First pass',first)+line('Guarded',final)+'<small>Threshold of '+claim.min+' percentage points</small></div>';
}
function address(c){
  const position=c.format==='grid'?' · col '+c.column:
    c.format==='narrative'?' · sentence '+c.column:
    c.format==='tall'?' · row '+c.column:c.format==='parallel'?' · pair '+c.column:'';
  return c.id+' p.'+c.page+' L'+c.line+(c.endLine>c.line?'–'+c.endLine:'')+position;
}
function emphasize(line,number,ref){
  if (!ref || number<ref.line || number>ref.endLine) return escapeHTML(line);
  const highlight=word=>'<mark>'+escapeHTML(word)+'</mark>';
  if (ref.format==='grid' || ref.format==='row' || ref.format==='tall') {
    const cells=line.split('|'), skip=cells[0].trim()===''?1:0;
    if(ref.format==='tall') return number===ref.endLine-2+ref.column?highlight(line):escapeHTML(line);
    if(number!==ref.line && number!==ref.endLine) return escapeHTML(line);
    return cells.map((v,j)=>j===skip+ref.column-1?highlight(v):escapeHTML(v)).join('|');
  }
  if (ref.format==='narrative') {
    if (ref.endLine>ref.line) return number===ref.line+ref.column-1?highlight(line):escapeHTML(line);
    return line.split(/(?<=\.)[ \t]+/).map((s,i)=>ref.column===i+1?highlight(s):escapeHTML(s)).join(' ');
  }
  return highlight(line);
}
function chooseSource(id,target,ref){
  docId=id;
  const doc=selected.docs.find(d=>d.id===id);
  page=target || result.citations.find(c=>c.id===id)?.page || result.observations.find(c=>c.id===id)?.page || 1;
  const future=doc.day>claim.asOf;
  const source=copyText(doc);
  const pages=source?.split('\f');
  const status=future?'After cutoff':doc.kind==='brief'?'Brief excluded':result.active.includes(id)?'Active source':
    selected.docs.some(d=>d.replaces===id && d.day<=claim.asOf)?'Superseded':'Unresolved';
  const nav=selected.docs.map(d=>'<button data-doc="'+d.id+'" aria-pressed="'+(id===d.id)+'">'+d.id+' · '+
    (d.kind==='correction'?'Correction':d.kind==='paper'?'Paper':'Brief')+'</button>').join('');
  const details=[];
  if(doc.replaces) details.push('Replaces '+doc.replaces);
  if(doc.cohort) details.push('Cohort '+doc.cohort);
  if(!future && !doc.body) details.push(source?'Recovered from archive':'No readable copy');
  if(result.sources.includes(id)) details.push('Cited below');
  if(!details.length) details.push(future?'Excluded from this review':selected===userPacket?'Local input':'Synthetic research collection');
  let sheet='<div class="empty">No source text available.</div>';
  if (pages) {
    const markup=pages[page-1].split(/\r?\n/).map((line,i)=>{
      const here=c=>c.id===id && c.page===page && c.line<=i+1 && c.endLine>=i+1;
      const state=result.citations.some(here)?'marked':result.observations.some(here)?'warning':'';
      return '<li class="'+state+'"><span>'+(i+1)+'</span><span class="excerpt">'+emphasize(line,i+1,ref)+'</span></li>';
    }).join('');
    sheet='<div class="sheet"><ol>'+markup+'</ol><div class="pagenav">'+
      '<button aria-label="Previous page" data-page="'+(page-1)+'" '+(page===1?'disabled':'')+'>←</button>'+
      '<span>Page '+page+' / '+pages.length+'</span><button aria-label="Next page" data-page="'+(page+1)+'" '+
      (page===pages.length?'disabled':'')+'>→</button></div></div>';
  }
  const links=result.citations.map((c,i)=>'<button class="cite" aria-pressed="'+(ref===c)+'" data-ref="'+i+'">'+c.model+' · '+address(c)+'</button>').join('');
  $('sources').innerHTML='<div class="docnav">'+nav+'</div><div class="sourceMeta"><div class="doclabel">'+
    (status==='Active source'?'<span class="dot"></span>':'')+status+'</div>'+doc.day+'</div>'+
    '<p class="description">'+escapeHTML(details.join('  ·  '))+'</p>'+sheet+
    '<div class="refs">'+(links || '<p class="description">No citations issued for an unresolved claim.</p>')+'</div>';
  const targetLine=$('sources').querySelector('mark') || $('sources').querySelector('.marked,.warning');
  if (targetLine) {
    const scroll=$('sources').querySelector('ol');
    scroll.scrollTop=targetLine.getBoundingClientRect().top-scroll.getBoundingClientRect().top-scroll.clientHeight/3;
  }
}
function renderTrace(prior=false){
  const before=frozen && benchmark.before[selected.id];
  const spans=frozen && (before && prior?before.spans:benchmark.examples[selected.id]);
  const compare=before?'<div class="shortcuts trace-compare">'+
    '<button data-version="before" aria-pressed="'+prior+'">Before fix</button>'+
    '<button data-version="after" aria-pressed="'+!prior+'">After fix</button></div>'+
    '<p class="trace-summary">'+(prior?
      '<b>Original reader · '+label[before.observed]+'</b> &nbsp; Expected '+label[before.expected]+'. '+escapeHTML(before.reason):
      '<b>Current reader · '+label[result.verdict]+'</b> &nbsp; Expected '+label[before.expected]+'. Compare this run with the frozen reader.')+'</p>':'';
  const traceHeader=spans?'Captured TraceAI run · Node · '+spans.length+' spans':'Live local review · browser steps';
  const intro=before?'Future AGI replay on the same input. The decision panel always shows the current reader.':spans?'Local Future AGI SDK run on the original case. IDs follow execution order. Times are omitted for reproducible comparison.':
    'The browser reruns the same decision logic on embedded copies. SDK scores belong to the frozen Node run.';
  const steps=spans?spans.slice(0,-1).map(s=>({tool:s.name,ok:s.status.code!==2,
      detail:s.attributes.detail,result:s.attributes.result||s.status.message})):result.steps;
  const items=steps.map(s=>'<li class="'+(s.ok?'':'failed')+'"><code>'+escapeHTML(s.tool)+'</code><div>'+
    escapeHTML(s.detail)+'<span>'+escapeHTML(s.result)+'</span></div></li>').join('');
  const score=spans && spans.find(s=>s.name==='evaluate');
  const proof=score?'<div class="scoreline"><span class="badge '+(score.attributes['eval.pass']?'pass':'miss')+'">Local eval</span>'+escapeHTML(score.attributes.result)+'</div>':'';
  $('trace').innerHTML=compare+'<div class="tag">'+traceHeader+'</div><p class="description">'+intro+'</p>'+proof+'<ol class="trace-list">'+items+'</ol>'+
    (spans?'<details class="record"><summary>Inspect captured spans</summary><pre>'+escapeHTML(JSON.stringify(spans,null,2))+'</pre></details>':'');
}
function toggleTrace(on){
  tracing=on; $('sources').hidden=on; $('trace').hidden=!on;
  pressed('sourceTab',!on);pressed('traceTab',on);$('trace').scrollTop=0;
}
$('sourceTab').onclick=()=>toggleTrace(false);
$('traceTab').onclick=()=>toggleTrace(true);
$('threshold').oninput=rerun;
$('date').onchange=rerun;
$('archive').onchange=rerun;
$('note').onclick=()=>{
  const direction=result.diff===0?'Both methods tied.':result.diff>0?claim.a+' had the higher rate.':claim.b+' had the higher rate.';
  const text=result.verdict==='abstain'?'Hold the claim. '+result.reason:
    (result.verdict==='supported'?'The counts support this claim.':'Revise the headline.')+
    ' On '+claim.study+' ('+claim.split+'), '+claim.a+' recorded '+result.counts[0]+' matches and '+claim.b+
    ' recorded '+result.counts[1]+' across '+result.n+' observations each. The signed gap is '+valueOf(result)+'. '+direction;
  const seen=new Set();
  const blocks=result.citations.map(c=>{
    const key=c.id+'/'+c.page+'/'+c.line;
    if(seen.has(key))return '';
    seen.add(key);
    return '<div class="tag">'+c.id+' p.'+c.page+' L'+c.line+(c.endLine>c.line?'–'+c.endLine:'')+' · '+c.route+'</div><pre>'+escapeHTML(c.quote)+'</pre>';
  }).join('');
  $('prose').innerHTML='<h2 id="noteTitle">'+label[result.verdict]+' · '+claim.asOf+'</h2><p>“'+escapeHTML(headline(claim))+'”</p><p>'+escapeHTML(text)+'</p>'+
    blocks+'<p class="subtle">'+(selected===userPacket?'Local input. ':'Synthetic example. ')+
    'Check the source and cohort before reuse. The saved file includes full excerpts. Replay it locally with <code>node margin.mjs audit &lt; margin-review.json</code>.</p>';
  $('memo').showModal();
};
$('close').onclick=$('done').onclick=()=>$('memo').close();
let activeSuite='formats';
const explainSuite={
  development:'The original reader missed a narrative pair and a transposed grid. The new readers locate both exact passages. The first pass now uses the same readers as the guarded agent.',
  replay:'These cases were held out for the first version. They are now regression tests. A genuine quote can still come from the wrong version of a paper.',
  formats:'A separate Codex agent wrote these cases from the format contract without seeing the code. The reader was frozen before the first run. The test includes misleading prose, reordered columns and conflicting updates.',
  extension:'The initial reader abstained on both examples. Ordered pairs and two-column tables were added after inspecting the misses. These are regression results, separate from the new format audit.'
};
function ratio(x,y){return y?x+' / '+y:'—';}
function scorecard(){
  const {baseline:a,primary:p,guarded:b}=benchmark.totals[activeSuite];
  $('slices').innerHTML=Object.entries(benchmark.names).map(([key,title])=>
    '<button id="suite-'+key+'" data-suite="'+key+'" aria-pressed="'+(activeSuite===key)+'">'+
    escapeHTML(title)+' · '+benchmark.totals[key].guarded.cases+'</button>').join('');
  function stat(title,value,detail){return '<div class="stat"><div class="eyebrow">'+title+'</div><div class="big">'+value+'</div><small>'+detail+'</small></div>';}
  $('scores').innerHTML='<div class="summary">'+
    stat('Verdict + evidence',ratio(b.passed,b.cases),'First pass '+ratio(a.passed,a.cases))+
    stat('Wrong approvals',ratio(b.falseApprovals,b.approvals),'First pass '+ratio(a.falseApprovals,a.approvals))+
    stat('Valid sources',ratio(b.supportedBySources,b.answered),'First pass '+ratio(a.supportedBySources,a.answered))+
    stat('Required abstentions',ratio(b.properAbstentions,b.mustAbstain),'First pass '+ratio(a.properAbstentions,a.mustAbstain))+'</div>'+
    '<p class="explain">'+explainSuite[activeSuite]+'</p>'+
    '<div class="ledger-intro"><span class="badge supported">Without recovery '+ratio(p.passed,p.cases)+'</span>'+
    '<span class="badge">Python audit · '+benchmark.attacks.rejected+' of '+benchmark.attacks.attempted+' altered answers rejected across all suites</span></div>'+
    '<details class="record"><summary>How the scores were measured</summary>'+
    '<p>Each synthetic case ran three times in Node, once per method. The same date filter, parsers and arithmetic are used in all three. The first pass ranks sources with BM25. The second checks source versions and agreement. The final version also recovers missing current copies from the archive.</p>'+
    '<p>Future AGI Agent Learning Kit checks the verdict and source IDs with equals and quoted text with contains. Additional logic and an independent Python scorer validate the source positions, counts and exact arithmetic. A pass requires the right decision and evidence, or the right abstention with no invented evidence.</p>'+
    '<p>Wrong approvals are counted over approvals, source validity over answers, and required abstentions over unresolved cases. The mutation checks test the grader. They are separate from the case totals. No real-world reliability rate was measured.</p></details>';
  if(activeSuite==='formats' || activeSuite==='extension') {
    $('scores').insertAdjacentHTML('beforeend',
      '<div class="fix-row"><div><b>Two formats were missing</b><span>Beyond the original contract · 0 / 2 before · 2 / 2 after</span></div>'+
      '<button class="plain" id="openFix">Compare SDK traces ↗</button></div>');
    $('openFix').onclick=()=>{
      selectCase('format-trails');
      renderTrace(true);
      toggleTrace(true);
    };
  }
  ledger('all');
}
function ledger(filter){
  const filters=[['all','All cases'],['changed','Changed verdict'],['wrong','First-pass misses'],['miss','Guarded misses']];
  $('filters').innerHTML=filters.map(([key,title])=>'<button data-filter="'+key+'" aria-pressed="'+(key===filter)+'">'+title+'</button>').join('');
  const rows=benchmark.rows.filter(r=>r.suite===activeSuite).filter(r=>filter==='all' || (filter==='miss'?!r.pass:filter==='wrong'?!r.baselinePass:r.first!==r.final));
  if(!rows.length){$('ledger').innerHTML='<p class="empty">No cases in this filter.</p>';return;}
  $('ledger').innerHTML='<div class="entry tag"><span>Case</span><span>Expected</span><span>First pass</span><span>Guarded</span><span></span></div>'+
    rows.map(r=>'<button class="entry" data-pick="'+r.id+'"><span>'+escapeHTML(r.title)+'<small>'+r.id+
      (r.first===r.gold.verdict && !r.baselinePass?' · first-pass source miss':'')+
      (!r.pass?' · MISS (expected '+r.gold.verdict+')':'')+'</small></span><span>'+label[r.gold.verdict]+'</span><span>'+label[r.first]+'</span>'+
      badge(r.final)+'<span>↗</span></button>').join('');
}
document.addEventListener('click',e=>{
  const el=e.target.closest('button');
  if(!el) return;
  const d=el.dataset;
  if(d.pick) selectCase(d.pick);
  if(d.version){
    renderTrace(d.version==='before');
    $('trace').scrollTop=0;
    $('trace').querySelector('[data-version="'+d.version+'"]').focus({preventScroll:true});
  }
  if(d.doc) chooseSource(d.doc);
  if(d.page) chooseSource(docId,+d.page);
  if(d.ref){const c=result.citations[+d.ref];chooseSource(c.id,c.page,c);}
  if(d.suite){activeSuite=d.suite;scorecard();}
  if(d.filter) ledger(d.filter);
});
scorecard();
selectCase('correction');
