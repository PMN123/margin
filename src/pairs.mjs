// Exact-label imports for a single frozen split. This is intentionally a
// restricted CSV dialect. Never silently discard incomplete or duplicate rows.
function cells(line, mark, number) {
  const result = [];
  let token='', state='start';
  for (let i=0;i<line.length;i++) {
    const c=line[i];
    if (state==='quoted') {
      if (c==='"' && line[i+1]==='"') {token+='"';i++;}
      else if (c==='"') state='closed';
      else token+=c;
    } else if (c===mark) {
      result.push(state==='closed' && result.length>0 ? token : token.trim()); token=''; state='start';
    } else if (state==='start' && c==='"') state='quoted';
    else if (state==='closed' || c==='"') throw new Error('Unexpected quote at line '+number+'.');
    else { token+=c; state='normal'; }
  }
  if (state==='quoted') throw new Error('Unclosed or multiline quote at line '+number+'.');
  result.push(state==='closed' && result.length>0 ? token : token.trim());
  if (result.length!==4 || result.some(x=>!x.trim() || x.length>120 || /[\u0000-\u001f\u007f]/.test(x)))
    throw new Error('Line '+number+' needs exactly four nonempty fields of up to 120 characters.');
  return result;
}

export function pairedPacket(csv,{study='Margin',split='regression',min='53',asOf='2026-12-26'}={}) {
  if (typeof csv!=='string' || csv.length>2_000_000) throw new Error('Use at most 2 million characters.');
  const lines=csv.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n');
  if (lines.length<3 || lines.length>10001) throw new Error('Provide a header and 2 to 10,000 paired cases.');
  const mark=lines[0].includes('\t')?'\t':',';
  const [id,expected,a,b]=cells(lines[0],mark,1);
  if (id!=='id' || expected!=='expected' || [a,b].some(x=>['id','expected'].includes(x)))
    throw new Error('Header must be id,expected followed by two distinct method names.');
  const claim={study,split,a,b,min,asOf};
  if (![study,split,a,b].every(x=>typeof x==='string' && /^[A-Za-z0-9-]{1,48}$/.test(x)) ||
      a===b || !/^\d{1,3}(?:\.\d{1,3})?$/.test(min) || +min>100)
    throw new Error('Use distinct names (letters, digits or hyphens) and a lead of 0–100 with up to three decimals.');
  const seen=new Set(), rows=[], buckets=[0,0,0,0];
  for(let i=1;i<lines.length;i++){
    const [key,gold,left,right]=cells(lines[i],mark,i+1);
    if(seen.has(key)) throw new Error('Duplicate case ID at line '+(i+1)+'. Keep one paired result per case.');
    seen.add(key);
    const win=Number(left===gold), other=Number(right===gold);
    buckets[win*2+other]++;
    rows.push({line:i+1,key,gold,left,right,diff:win-other});
  }
  const [neither,bOnly,aOnly,both]=buckets;
  const counts=[both+aOnly,both+bOnly], n=rows.length;
  const body=['PAIRED PREDICTIONS   /   EXACT LABEL MATCH','',
    [study,split,a,counts[0]+'/'+n].join(' | '),
    [study,split,b,counts[1]+'/'+n].join(' | ')].join('\n');
  const docs=[{kind:'paper',id:'Pairs',day:asOf,cohort:'paired',body}];
  const target=Math.round(Number(min)*1000);
  const crosses=(d,size)=>100000*d>=target*size;
  const gap=aOnly-bOnly;
  const flips=rows.filter(r=>crosses(gap-r.diff,n-1)!==crosses(gap,n)).map(r=>r.line);
  return {id:'paired-input',claim,docs,rows,summary:{n,both,aOnly,bOnly,neither,counts,flips}};
}
