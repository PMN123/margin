// The predictions below come from the measured CLI run, not hand-entered scores.
const measured=['id,expected,Guarded,BM25',...benchmark.rows.filter(r=>r.suite==='development').map(
  r=>[r.id,r.gold.verdict,r.final,r.first].join(','))].join('\n');
$('pairsTab').onclick=()=>{
  for(const tab of ['benchTab','deskTab']) pressed(tab,false);
  $('bench').hidden=$('desk').hidden=true;
  $('pairs').hidden=false;
  pressed('pairsTab',true);
  window.scrollTo(0,0);
};
let localReceipt='';
function invalidate(){
  localReceipt='';
  $('findings').innerHTML='<p class="tag">Ready for review</p><h2>Check your edited runs</h2><p class="reason">The previous result has been cleared. Run the comparison again to see the new gap.</p>';
}
function checkPairs(){
  const options={study:$('study').value,split:$('split').value,min:$('lead').value,
    asOf:new Date().toISOString().slice(0,10)};
  let item, r;
  localReceipt='';
  try{
    item=pairedPacket($('csv').value,options);
    r=review(item.claim,item.docs);
    if (r.verdict==='abstain') throw new Error(r.reason);
  }catch(error){
    $('findings').innerHTML='<span class="tag">Input needs review</span><h2>Comparison withheld</h2><p class="reason">'+escapeHTML(error.message)+'</p>';
    return;
  }
  const {claim:q,summary:s,rows}=item;
  const example=$('csv').value.trim()===measured;
  const count=(n,text)=>'<div><b>'+n+'</b>'+text+'</div>';
  const headlineText=escapeHTML(headline(q));
  const lookup=new Set(s.flips);
  const affected=rows.filter(row=>lookup.has(row.line));
  const explained=affected.length
    ? 'Dropping any one of '+affected.length+' cases reverses the verdict. Check those labels before reporting.'
    : 'No single case can reverse this verdict when removed.';
  const sample=affected.slice(0,10).map(row=>'<p><code>L'+row.line+' · '+escapeHTML(row.key)+'</code> · '+
    escapeHTML(row.gold)+' expected, '+escapeHTML(row.left)+' vs '+escapeHTML(row.right)+'</p>').join('');
  const firstLines=r.citations.map(c=>'L'+c.line+'  '+c.quote).join('\n');
  $('findings').innerHTML='<div class="cardhead"><span class="tag">'+(example?'Measured example':'Local input')+' · '+s.n+' pairs</span>'+badge(r.verdict)+'</div>'+
    '<h2>'+headlineText+'</h2>'+
    '<div class="formula">100 × ('+s.counts.join(' − ')+') / '+s.n+(r.exact?' = ':' ≈ ')+r.delta+' pp</div>'+
    '<div class="matrix">'+count(s.aOnly,q.a+' alone correct')+count(s.bOnly,q.b+' alone correct')+
      count(s.both,'Both correct')+count(s.neither,'Neither correct')+'</div>'+
    '<p class="reason">'+explained+'</p>'+
    '<details class="record"><summary>Inspect evidence'+(affected.length?' and sensitive rows':'')+'</summary>'+
    '<pre>'+escapeHTML(firstLines)+'</pre>'+sample+(affected.length>10?'<p>First 10 shown. The receipt lists all affected lines.</p>':'')+'</details>'+
    '<div class="actions"><button id="saveReceipt" class="primary">Save local receipt ↓</button></div>';
  localReceipt=JSON.stringify({version:1,metric:'exact label accuracy',claim:q,verdict:r.verdict,summary:s,
    gapPoints:r.delta,exact:r.exact,aggregateTable:item.docs[0].body,citations:r.citations,
    methodology:'Remove each row individually. flips lists input lines that change the inclusive threshold verdict.',
    scope:'Raw labels and case IDs excluded. Retain original CSV for replay.'},null,2);
  $('saveReceipt').onclick=()=>{
    if(!localReceipt)return;
    const url=URL.createObjectURL(new Blob([localReceipt],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;link.download='margin-receipt.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
}
function populate(example){
  $('csv').value=example?measured:'';
  $('study').value=example?'Margin':'Review';
  $('split').value=example?'regression':'test';
  $('lead').value=example?'53':'5';
  if (example) checkPairs();
  else {invalidate();$('csv').focus();}
}
$('example').onclick=()=>populate(true);
$('clearRows').onclick=()=>populate(false);
$('analyze').onclick=checkPairs;
for(const id of ['csv','study','split','lead']) $(id).oninput=invalidate;
populate(true);
