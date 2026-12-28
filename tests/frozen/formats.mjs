// Source facts carry the complete passage, never a synthetic paraphrase.
// A second sentence may inherit scope only from its adjacent explicit anchor.
const UNITS = new Set(['clips','items','cases','records','examples','queries','images','trials']);
const FULL = /^([A-Za-z0-9-]{1,48}) matched (\d{1,10}) (?:out )?of (?:the )?(\d{1,10}) ([A-Za-z0-9-]{1,48}) ([A-Za-z0-9-]{1,48}) ([a-z]+)\.$/;
const SAME = /^([A-Za-z0-9-]{1,48}) matched (\d{1,10}) (?:out )?of the same (\d{1,10})(?: ([a-z]+))?\.$/;
const count = /^\d{1,10}$/;
const flatText = s => s.trim().replace(/[ \t]+/g,' ');
const wanted = (model,q) => model === q.a || model === q.b;
function cellsOf(line) {
  return line.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(x=>x.trim());
}

function proseFacts(lines,i,q) {
  let parts = flatText(lines[i]).split(/(?<=\.) +/);
  let last=i;
  if (parts.length > 2) return null;
  const anchor = FULL.exec(parts[0]);
  if (!anchor || !UNITS.has(anchor[6])) return null;
  if (parts.length===1 && i+1<lines.length) {
    const following=flatText(lines[i+1]);
    if (SAME.test(following)) { parts.push(following); last++; }
  }
  const [,model,hits,n,study,split,unit]=anchor;
  const facts=[{model,hits,n,unit,column:1}];
  if (parts.length===2) {
    const follow=SAME.exec(parts[1]) || FULL.exec(parts[1]);
    if (!follow || follow[1]===model || +follow[3]!==+n) return null;
    if (follow.length===5 && follow[4] && follow[4]!==unit) return null;
    if (follow.length===7 && (follow[4]!==study || follow[5]!==split || follow[6]!==unit)) return null;
    facts.push({model:follow[1],hits:follow[2],n,unit,column:2});
  }
  if (study!==q.study || split!==q.split) return {last,facts:[]};
  const relevant=facts.filter(f=>wanted(f.model,q));
  if (relevant.length && relevant.length!==facts.length) return null;
  return {last,facts:relevant};
}

function gridFacts(lines,i,header,q) {
  if (header.length!==4 || !wanted(header[2],q) || !wanted(header[3],q) || header[2]===header[3]) return null;
  let last=i+1;
  const div=cellsOf(lines[last] || '');
  if (div.length===4 && div.every(cell=>/^:?-{3,}:?$/.test(cell))) last++;
  const cells=cellsOf(lines[last] || '');
  if (cellsOf(lines[last+1] || '')[0]==='Exact matches') return null;
  const sample=/^(\d{1,10})[ \t]+([a-z]+)$/.exec(cells[1] || '');
  if (cells.length!==4 || cells[0]!=='Exact matches' || !sample || !UNITS.has(sample[2]) ||
      !count.test(cells[2]) || !count.test(cells[3])) return null;
  return {last,facts:[2,3].map(index=>({
    model:header[index],column:index+1,hits:cells[index],n:sample[1],unit:sample[2]
  }))};
}

export function extract(doc,q,strict=false) {
  const rows=[];
  for (const [p,page] of doc.text.split('\f').entries()) {
    const lines=page.split(/\r?\n/);
    for (let i=0;i<lines.length;i++) {
      const line=lines[i];
      if (!line.trim()) continue;
      function reject(message) {
        if (strict) throw new Error(doc.id+' p.'+(p+1)+' L'+(i+1)+' · '+message);
      }
      function emit(format,last,facts) {
        const quote=lines.slice(i,last+1).join('\n');
        for (const f of facts) {
          const hits=Number(f.hits), n=Number(f.n);
          const valid=Number.isInteger(hits) && Number.isInteger(n) && hits>=0 && n>0 && n<=1e9 && hits<=n;
          if (!valid) { reject('Count outside the sample.'); continue; }
          rows.push({id:doc.id,page:p+1,line:i+1,endLine:last+1,format,column:f.column,
            quote,model:f.model,hits,n,unit:f.unit ?? null,valid,route:doc.route,cohort:doc.cohort});
        }
        i=last;
      }
      if (line.includes('|')) {
        const cells=cellsOf(line);
        if(cells[0]!==q.study || cells[1]!==q.split) continue;
        if(!cells.slice(2).some(x=>wanted(x,q))) continue;
        if(cells.length===4 && wanted(cells[2],q) && wanted(cells[3],q)) {
          const grid=gridFacts(lines,i,cells,q);
          if(grid) emit('grid',grid.last,grid.facts);
          else reject('Check both grid headings, counts and the shared sample.');
        } else {
          const pair=/^(\d{1,10})(?:\s*[/⁄]\s*|\s+of\s+)(\d{1,10})$/.exec(cells[3] || '');
          if (cells.length!==4 || !pair || !wanted(cells[2],q))
            reject('Check the model row and the fraction.');
          else emit('row',i,[{model:cells[2],hits:pair[1],n:pair[2],column:4}]);
        }
      } else {
        const narrative=proseFacts(lines,i,q);
        if (narrative) emit('narrative',narrative.last,narrative.facts);
        else if (/\d/.test(line) && (line.match(/[A-Za-z0-9-]+/g)||[]).some(x=>wanted(x,q)))
          reject('Ambiguous number in prose. Supply the study, split and sample in the same passage.');
      }
    }
  }
  return rows;
}
