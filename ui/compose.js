// Custom text lives only in this tab. Neither gold labels nor benchmark
// traces are ever attached to a locally edited case.
const samples={
  'Rows':'Mica | test | Orchid | 91/100\nMica | test | Elm | 85/100',
  'Narrative':'Orchid matched 91 of the 100 Mica test items. Elm matched 85 of the same 100.',
  'Grid':'Mica | test | Elm | Orchid\nExact matches | 100 items | 85 | 91',
  'Ordered pair':'On the same 100 Mica test items, Orchid and Elm produced 91 and 85 exact matches, respectively.',
  'Model rows':'Mica test, frozen set of 100 items\nModel | Exact matches\nOrchid | 91\nElm | 85'
};
function loadTemplate(name){
  const demo=!!name;
  $('studyName').value=demo?'Mica':'';
  $('splitName').value=demo?'test':'';
  $('methodA').value=demo?'Orchid':'';
  $('methodB').value=demo?'Elm':'';
  $('floor').value='5';
  $('sourceText').value=samples[name] || '';
  $('cutoff').value='2026-12-27';
  $('issued').value='2026-12-02';
  $('withCorrection').checked=false;
  $('revision').hidden=true;
  $('replacement').value=demo?'Mica | test | Orchid | 88/100\nMica | test | Elm | 85/100':'';
  $('revised').value='2026-12-18';
  $('archiveOnly').checked=false;
  $('editorError').textContent='';
}
for(const name of Object.keys(samples)){
  const example=document.createElement('button');
  example.textContent=name;
  example.onclick=()=>loadTemplate(name);
  $('templates').append(example);
}
function openEditor(){
  // Restore the last applied packet. Closing an edit keeps the applied inputs.
  if(userPacket) {
    const q=selected===userPacket?claim:userPacket.claim;
    const [paper,update]=userPacket.docs;
    const excerpt=d=>(d.body ?? d.archive).replaceAll('\f','\n---\n');
    $('studyName').value=q.study;
    $('splitName').value=q.split;
    $('methodA').value=q.a;
    $('methodB').value=q.b;
    $('floor').value=q.min;
    $('cutoff').value=q.asOf;
    $('issued').value=paper.day;
    $('sourceText').value=excerpt(paper);
    $('withCorrection').checked=!!update;
    $('revision').hidden=!update;
    $('replacement').value=update?excerpt(update):'';
    $('revised').value=update?.day ?? paper.day;
    $('archiveOnly').checked=!!update?.archive;
  }
  $('editorError').textContent='';
  $('editorTitle').textContent=userPacket?'Edit your claim':'Check a new claim';
  $('editor').showModal();$('editor').scrollTop=0;
}
$('compose').onclick=openEditor;
$('editPacket').onclick=openEditor;
$('closeEditor').onclick=()=>$('editor').close();
$('withCorrection').onchange=()=>{$('revision').hidden=!$('withCorrection').checked;};
$('clearPacket').onclick=()=>{
  loadTemplate(null);
  if(userPacket){
    if(selected.id===userPacket.id) selectCase('correction');
    $('packet').querySelector('option[value=local-input]')?.remove();
    userPacket=null;
    $('editorTitle').textContent='Check a new claim';
  }
  $('compose').textContent='+ New review';
  $('studyName').focus();
};
function inputPages(id) {
  const body=$(id).value.replace(/(?:^|\n)---[ \t]*(?:\n|$)/g,'\f');
  if(!body.trim()) throw new Error('Add the complete excerpt or choose an example.');
  if(body.split('\n').length>250 || body.split('\f').length>20)
    throw new Error('Use a shorter excerpt of up to 250 lines and 20 pages.');
  return body;
}
$('runReview').onclick=()=>{
  try{
    const claim={
      study:$('studyName').value.trim(),split:$('splitName').value.trim(),
      a:$('methodA').value.trim(),b:$('methodB').value.trim(),
      min:$('floor').value,asOf:$('cutoff').value
    };
    checkClaim(claim);
    const day=$('issued').value;
    if(!dayOK(day))throw new Error('Enter a valid publication date.');
    const docs=[{id:'Paper',kind:'paper',day,body:inputPages('sourceText')}];
    if($('withCorrection').checked){
      const revision=$('revised').value;
      if(!dayOK(revision) || revision<day) throw new Error('The correction must be dated on or after the paper.');
      const value=inputPages('replacement');
      const contents=$('archiveOnly').checked?{body:null,archive:value}:{body:value};
      docs.push({id:'Update',kind:'correction',replaces:'Paper',day:revision,...contents});
    }
    const archiveWasOff=selected===userPacket && !$('archive').checked && selected.docs.some(d=>d.archive);
    userPacket={id:'local-input',title:'Your local review',claim,docs};
    if(!$('packet').querySelector('option[value=local-input]')) $('packet').prepend(new Option(userPacket.title,userPacket.id));
    $('editor').close();
    selectCase(userPacket.id);
    if(archiveWasOff && docs.some(d=>d.archive)){ $('archive').checked=false;rerun(); }
  }catch(error){ $('editorError').textContent=error.message; }
};
function saveFile(data,name) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1200);
}
$('savePacket').onclick=()=>{
  const docs=selected.docs.map(({disk,archive,...doc})=>$('archive').checked && archive?{...doc,archive}:doc);
  const {verdict,reason,sources,citations,counts,n,diff,delta,exact}=result;
  saveFile({claim,docs,decision:{verdict,reason,sources,citations,counts,n,diff,delta,exact}},'margin-review.json');
};
loadTemplate('Narrative');
