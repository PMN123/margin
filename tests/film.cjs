// Record real, offline browser interactions. Overlays contain directions,
// focus outlines and the verbatim output of the two CLI invocations.
const {chromium}=require('playwright');
const {join}=require('node:path');
const {mkdirSync,writeFileSync,readFileSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const root=join(__dirname,'..'),temp=join(root,'.local','film'),out=join(root,'demo');
mkdirSync(temp,{recursive:true});mkdirSync(out,{recursive:true});
process.env.TMPDIR=temp;
const dry=process.argv.includes('--dry');
const stamp=ms=>new Date(Math.max(0,Math.round(ms))).toISOString().slice(11,23);
async function main(){
  const browser=await chromium.launch({headless:true});
  const stop=async()=>{await browser.close();process.exit(130);};
  process.on('SIGINT',stop);process.on('SIGTERM',stop);
  try {
    const size={width:1440,height:1056};
    const context=await browser.newContext({viewport:size,offline:true,...(dry?{}:{recordVideo:{dir:temp,size}})});
    const page=await context.newPage();
    const start=Date.now(),cues=[],errors=[];
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('unexpected request');});
    await page.goto(pathToFileURL(join(root,'Margin.html')).href);
    await page.evaluate(()=>{
      const el=document.createElement('div');el.id='film';
      el.innerHTML='<div id="film-label"></div><div id="film-text"></div>';
      document.body.appendChild(el);
      const css=document.createElement('style');
      css.textContent=`
        #film{position:fixed;bottom:0;left:0;width:100vw;z-index:9999;pointer-events:none;background:#142a30;color:white;
          height:130px;display:flex;align-items:center;gap:28px;padding:0 68px;font:25px/1.32 Arial,sans-serif;border-top:4px solid #227f6e}
        #film-label{font:600 16px/1.6 monospace;letter-spacing:1px;min-width:215px;color:#9fe0c8;text-transform:uppercase}
        .film-focus{outline:3px solid #d85a2d!important;outline-offset:4px!important;border-radius:5px}
        #terminal{position:fixed;z-index:50;top:110px;left:5%;right:5%;margin:0;padding:30px 38px;color:#dbf7ec;background:#142a30;
          border-radius:15px;font:17px/1.55 monospace;white-space:pre-wrap;box-shadow:0 0 0 1200px #0a1b2088}
        #editor[open],#memo[open]{margin:auto auto 205px;max-height:860px}
        footer{visibility:hidden}
      `;
      document.head.appendChild(css);
    });
    const click=s=>page.click(s);
    const pick=id=>click('#shortcuts [data-pick="'+id+'"]');
    const state=async verdict=>assert.equal((await page.locator('#outcome .badge').innerText()).toLowerCase(),verdict);
    async function hold(label,text,selector,ms=6700){
      const i=cues.length+1;
      const layout=await page.evaluate(({label,text,selector,i})=>{
        const cap=document.querySelector('#film');
        (document.querySelector('dialog[open]')||document.body).appendChild(cap);
        document.querySelectorAll('.film-focus').forEach(x=>x.classList.remove('film-focus'));
        const focus=selector && document.querySelector(selector);
        if(selector && !focus) throw Error('Missing '+selector);
        if(focus)focus.classList.add('film-focus');
        document.querySelector('#film-label').textContent=String(i).padStart(2,'0')+' / '+label;
        document.querySelector('#film-text').textContent=text;
        const r=cap.getBoundingClientRect(), f=focus?.getBoundingClientRect();
        return {top:r.top,lines:document.querySelector('#film-text').offsetHeight,focus:f?.bottom||0};
      },{label,text,selector,i});
      assert.equal(layout.top,926);
      assert.ok(layout.lines<=110 && layout.focus<=925,'layout '+label+JSON.stringify(layout));
      cues.push({label,text,at:Date.now()-start});
      console.log(i,label);
      if(dry && [4,10,12,13,18].includes(i)) await page.screenshot({path:join(temp,i+'.png')});
      await page.waitForTimeout(dry?15:ms);
    }
    async function terminal(command,input){
      const stdout=execFileSync(process.execPath,['--import','./tests/no-network.mjs','margin.mjs',command],
        {cwd:root,env:{PATH:process.env.PATH,HOME:temp},encoding:'utf8',input});
      if(command==='demo'){assert.match(stdout,/ENOENT/);assert.match(stdout,/REFUTED/);}
      else {assert.match(stdout,/Saved decision · MATCH/);assert.match(stdout,/Citations 2\/2/);}
      await page.evaluate(({stdout,command})=>{
        const pre=document.createElement('pre');pre.id='terminal';
        pre.textContent='$ node --import ./tests/no-network.mjs margin.mjs '+command+(command==='audit'?' < margin-review.json':'')+'\n'+stdout;
        document.body.appendChild(pre);
      },{stdout,command});
    }
    const dismiss=()=>page.evaluate(()=>document.querySelector('#terminal').remove());
    await state('refuted');
    await hold('The headline','A research editor sees a five-point claim. Can Finch still clear that lead once the latest correction is included?','#claim');
    await click('[data-doc="P1"]');await click('[aria-label="Next page"]');
    await hold('First estimate','The first paper reports 174 versus 158 matches on 200 clips. That eight-point lead appears to support the claim.','.sheet');
    await click('#traceTab');
    await hold('Failed read','The correction replaces that table. Its primary file is missing. This captured Future AGI TraceAI span records the failed read.','.trace-list li.failed',7400);
    await terminal('demo');
    await hold('Live CLI','This run just read the archive and checked its digest. The local Future AGI evaluator verifies the decision, sources and quotations.','#terminal',8900);
    await dismiss();await click('#sourceTab');await click('[data-ref="0"]');
    await hold('Correction','Page two of C2 removes ten duplicate matches. Now 164 versus 158 gives three points. Revise the headline.','.sheet');
    await page.uncheck('#archive');await state('abstained');
    await hold('No backup','Disable archive recovery. The agent abstains because the old table is superseded. It never falls back to the higher score.','#outcome');
    await pick('conflict');await state('abstained');
    await hold('Disagreement','Two current sources disagree. Margin requests a correction and issues no citation for the disputed claim.','#outcome',6100);
    await pick('x-prose');await click('[data-ref="1"]');
    await hold('Narrative','An earlier reader missed this wording. Click Heron to locate the sentence. “The same 200” inherits its scope from the first sentence.','.sheet',7500);
    await pick('x-grid');await click('[data-ref="0"]');
    await hold('Grid','A second fix binds each count to the column heading. Select Finch to see the method and its 174 matches together.','.sheet');
    await click('#compose');await page.locator('#templates button').filter({hasText:/^Grid$/}).click();
    await page.fill('#floor','10');await page.fill('#sourceText','Mica | test | Elm | Orchid\nExact matches | 100 items | 86 | 97');
    await hold('New review','Try a new excerpt. Elm appears first, but the question asks whether Orchid beats Elm by at least ten points.','#sourceText',7200);
    await click('#runReview');await state('supported');
    await hold('New answer','Orchid has 97 matches and Elm has 86. The eleven-point lead passes. This local input has no reference verdict.','#outcome',6500);
    await click('#note');
    const pending=page.waitForEvent('download');await click('#savePacket');const packet=await pending;
    const data=readFileSync(await packet.path());
    assert.equal(JSON.parse(data).decision.delta,'11');
    if(!dry)writeFileSync(join(root,'evidence','margin-review.json'),data);
    await hold('Review note','Save the review JSON. The file includes the source text, exact positions, decision and counts for a second reader to check.','#savePacket',6500);
    await click('#done');await terminal('audit',data);await packet.delete();
    await hold('Replay','The CLI reopens the saved packet. Future AGI checks the quotes locally. The arithmetic and saved decision match on replay.','#terminal',8100);await dismiss();
    await click('#pairsTab');
    await hold('Paired runs','Paste classifier outputs, or use the real predictions from our synthetic development suite. Guarded got 34 right and BM25 got 16.','#csv',7300);
    await hold('Rounding','A 52.941-point lead falls short of 53. Removing any one of 16 cases would reverse the verdict. Those labels deserve a second look.','#findings .formula',7800);
    await page.fill('#lead','52.9');await click('#analyze');
    await hold('Sensitivity','At 52.9 points the claim passes. The receipt lists affected line numbers and leaves out raw prediction labels.','#findings .cardhead');
    await page.fill('#csv','id,expected,Orchid,Elm\nA,owl,owl,jay\nA,jay,jay,owl');await click('#analyze');
    assert.match(await page.innerText('#findings'),/Duplicate case ID/);
    await hold('Input check','A repeated case ID would count one observation twice. Margin withholds the comparison until the data is repaired.','#findings h2',5900);
    await click('#benchTab');await click('[data-filter="wrong"]');
    await hold('Fresh audit','A separate Codex agent wrote 24 format cases. The first pass got 14 right with evidence. Guarded passed all 24, including ten required abstentions.','#scores .summary',8100);
    await click('#openFix');
    await hold('Before fix','Two extra formats failed on first exposure. The frozen reader abstained here. Its local evaluation scored zero for both verdict and sources.','#trace .scoreline',7900);
    await click('[data-version=after]');
    await hold('After fix','The new reader binds ordered pairs only with explicit wording. On the same case the verdict, source and both citations now pass.','#trace .scoreline',7200);
    await click('#sourceTab');await click('[data-ref="1"]');
    await hold('The evidence','“Respectively” links Birch to 309 and Pine to 292. These two fixes are regression results. The evidence is synthetic, and an editor decides what to publish.','.sheet',8800);
    assert.deepEqual(errors,[]);
    const end=Date.now()-start;
    const video=page.video();
    await context.close();
    if(dry)return;
    await video.saveAs(join(temp,'screen.webm'));await video.delete();
    const cuesText=cues.map(({label,text,at},i)=>[i+1,stamp(at)+' --> '+stamp((cues[i+1]?.at??end)-40),label+' · '+text].join('\n')).join('\n\n');
    writeFileSync(join(out,'Margin.en.vtt'),'WEBVTT\n\n'+cuesText+'\n');
    writeFileSync(join(out,'transcript.md'),'# Margin · Video transcript\n\nThis silent demonstration includes captions and focus outlines. It uses synthetic examples and runs entirely offline. The two terminal panels show real command output.\n\n'+
      cues.map(({label,text,at})=>'**'+stamp(at).slice(3,8)+' · '+label+'**  \n'+text).join('\n\n')+'\n');
    console.log('Capture duration (ms)',end);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
