// Second pass: can the stored numbers be located at the claimed physical
// address? This verifier does not invoke the extractor or BM25.
const units = new Set('clips items cases records examples queries images trials'.split(' '));
const cellList = s => s.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
const isCount = text => /^\d{1,10}$/.test(text);
const pairMatches = (c,h,n,unit) => isCount(h) && isCount(n) &&
   Number(h)===c.hits && Number(n)===c.n && c.hits<=c.n && c.n>0 && c.n<=1e9 &&
   (unit===null || units.has(unit)) && c.unit===unit;

export function verifyWitness(c,q) {
  const lines=c.quote.split('\n');
  if (c.format==='row') {
    const f=cellList(c.quote);
    const m=f[3]?.match(/^(\d+)\s*(?:of|[/⁄])\s*(\d+)$/);
    return lines.length===1 && f.length===4 && !!m && c.column===4 &&
      f[0]===q.study && f[1]===q.split && f[2]===c.model && pairMatches(c,m[1],m[2],null);
  }
  if (c.format==='grid') {
    if (lines.length<2 || lines.length>3 || ![3,4].includes(c.column)) return false;
    const header=cellList(lines[0]), data=cellList(lines.at(-1));
    if (lines.length===3) {
      const separator=cellList(lines[1]);
      if (separator.length!==4 || !separator.every(s=>/^:?-{3,}:?$/.test(s))) return false;
    }
    if (header.length!==4 || data.length!==4 || header[0]!==q.study || header[1]!==q.split ||
        !header.slice(2).includes(q.a) || !header.slice(2).includes(q.b) ||
        header[c.column-1]!==c.model || data[0]!=='Exact matches') return false;
    const info=data[1].split(/\s+/);
    return info.length===2 && data.slice(2).every(x=>isCount(x) && +x<=+info[0]) &&
      pairMatches(c,data[c.column-1],info[0],info[1]);
  }
  if (c.format!=='narrative' || ![1,2].includes(c.column) || lines.length>2) return false;
  const text=c.quote.trim();
  const statements=text.slice(0,-1).split(/\.\s+/);
  if (!text.endsWith('.') || statements.length>2) return false;
  let anchor;
  for(const [index,stmt] of statements.entries()) {
    const words=stmt.trim().split(/\s+/);
    const [model,verb,hits]=words.splice(0,3);
    if (!isCount(hits) || ![q.a,q.b].includes(model) || verb!=='matched') return false;
    if(words[0]==='out') words.shift();
    if(words.shift()!=='of') return false;
    const the=words[0]==='the';
    if(the) words.shift();
    let n,unit;
    if(words[0]==='same' && words.length<=3) {
      if (!the || !anchor) return false;
      n=words[1];
      unit=words[2] ?? anchor.unit;
    } else {
      if(words.length!==4 || words[1]!==q.study || words[2]!==q.split) return false;
      n=words[0]; unit=words[3];
    }
    if(!units.has(unit) || !isCount(n) || +hits>+n || +n>1e9 || +n===0) return false;
    if(anchor && (anchor.model===model || +n!==+anchor.n || unit!==anchor.unit)) return false;
    if(c.column===index+1 && (model!==c.model || !pairMatches(c,hits,n,unit))) return false;
    anchor={model,n,unit};
  }
  return c.column<=statements.length;
}
