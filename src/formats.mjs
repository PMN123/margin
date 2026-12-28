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
  // A second reading for this metric without a new header is ambiguous.
  for (let j=last+1;j<lines.length && lines[j].includes('|');j++) {
    const more=cellsOf(lines[j]);
    if (/^Exact matches\b/.test(more[0])) return null;
    // Numeric metric rows (for example Errors | 100 | 9 | 15) are not
    // headings. Stop only at a new, explicitly scoped pair of methods.
    if (more.length===4 && more.slice(0,2).every(v=>/^[A-Za-z0-9-]{1,48}$/.test(v)) &&
        wanted(more[2],q) && wanted(more[3],q) && more[2]!==more[3]) break;
  }
  const sample=/^(\d{1,10})[ \t]+([a-z]+)$/.exec(cells[1] || '');
  if (cells.length!==4 || cells[0]!=='Exact matches' || !sample || !UNITS.has(sample[2]) ||
      !count.test(cells[2]) || !count.test(cells[3])) return null;
  return {last,facts:[2,3].map(index=>({
    model:header[index],column:index+1,hits:cells[index],n:sample[1],unit:sample[2]
  }))};
}

// Paired numbers need explicit ordering. Never infer a correspondence from
// two bare numbers or opportunistically take the first two rows of a table.
const PARALLEL = /^(?:For|On) (?:the )?(?:same )?(\d{1,10}) ([A-Za-z0-9-]{1,48}) ([A-Za-z0-9-]{1,48}) ([a-z]+), ([A-Za-z0-9-]{1,48}) and ([A-Za-z0-9-]{1,48}) produced (\d{1,10}) and (\d{1,10}) exact matches, respectively\.$/;
const TALL = /^([A-Za-z0-9-]{1,48}) ([A-Za-z0-9-]{1,48}), frozen set of (\d{1,10}) ([a-z]+)$/;
function parallelFacts(m,q) {
  const [,n,study,split,unit,first,second,left,right]=m;
  if (study!==q.study || split!==q.split) return [];
  if (!UNITS.has(unit) || !wanted(first,q) || !wanted(second,q) || first===second) return null;
  return [{model:first,hits:left,column:1,n,unit},{model:second,hits:right,column:2,n,unit}];
}

function tallFacts(lines,i,scope,q) {
  const header=cellsOf(lines[i+1] || '');
  const [,,,n,unit]=scope;
  if(!UNITS.has(unit) || header.length!==2 || header[0]!=='Model' || header[1]!=='Exact matches') return null;
  const sep=cellsOf(lines[i+2] || '');
  const start=i+(sep.length===2 && sep.every(x=>/^:?-{3,}:?$/.test(x))?3:2);
  const facts=[];
  for(let col=0;col<2;col++) {
    const fields=cellsOf(lines[start+col] || '');
    if(fields.length!==2 || !wanted(fields[0],q) || !count.test(fields[1])) return null;
    facts.push({model:fields[0],hits:fields[1],n,unit,column:col+1});
  }
  const next=cellsOf(lines[start+2] || '');
  if (facts[0].model===facts[1].model || (next.length===2 && count.test(next[1]))) return null;
  return {last:start+1,facts};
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
        if(cells[0]!==q.study || cells[1]!==q.split) {
          // Clearly named rows from a different study/split are out of scope.
          // An unexpected pipe cannot turn conflicting prose into a safe row.
          const otherRow=cells.length===4 && cells.slice(0,3).every(x=>/^[A-Za-z0-9-]{1,48}$/.test(x));
          if (!otherRow && /\d/.test(line) && (line.match(/[A-Za-z0-9-]+/g)||[]).some(x=>wanted(x,q)))
            reject('Unscoped model count or extra table row. Confirm the original table.');
          continue;
        }
        if(!cells.slice(2).some(x=>wanted(x,q))) {
          // Footnotes or qualifiers may revise a target model. Disallow
          // ambiguous annotations while keeping names like Owl-2 distinct.
          if ((cells.slice(2).join(' ').match(/[A-Za-z0-9-]+/g)||[]).some(x=>wanted(x,q)))
            reject('Annotated model name. Confirm the exact method and count.');
          continue;
        }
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
        const paired=PARALLEL.exec(flatText(line));
        if (paired) {
          const facts=parallelFacts(paired,q);
          if (facts) emit('parallel',i,facts);
          else reject('Ambiguous model order or sample unit in paired statement.');
          continue;
        }
        const scope=TALL.exec(flatText(line));
        if (scope && scope[1]===q.study && scope[2]===q.split) {
          const table=tallFacts(lines,i,scope,q);
          if (table) emit('tall',table.last,table.facts);
          else reject('The labeled sample needs exactly two model rows with integer counts.');
          continue;
        }
        const narrative=proseFacts(lines,i,q);
        if (narrative) emit('narrative',narrative.last,narrative.facts);
        else if (/\d/.test(line) && (line.match(/[A-Za-z0-9-]+/g)||[]).some(x=>wanted(x,q)))
          reject('Ambiguous number in prose. Supply the study, split and sample in the same passage.');
      }
    }
  }
  return rows;
}
