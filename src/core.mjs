import {extract} from './formats.mjs';
// A closed-world research agent. No fixture labels, filesystem or model access here.
const TOKEN = /^[A-Za-z0-9-]{1,48}$/;
const DAY = /^\d{4}-\d\d-\d\d$/;
function dayOK(day) {
  if (typeof day !== 'string' || !DAY.test(day)) return false;
  const d = new Date(day);
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === day;
}
const validName = s => typeof s === 'string' && TOKEN.test(s);
export function checkClaim(q) {
  if (!q || ![q.study, q.split, q.a, q.b].every(validName) || q.a === q.b ||
      typeof q.min !== 'string' || !/^\d{1,3}(?:\.\d{1,3})?$/.test(q.min) ||
      +q.min > 100 || !dayOK(q.asOf)) {
    throw new TypeError('Use distinct model names, a date and a 0–100 point threshold (up to 3 decimals).');
  }
}
export function headline(q) {
  return q.a + (+q.min===0 ? ' scores at least as high as ' :
    ' scores at least ' + q.min + ' percentage point'+(+q.min===1?'':'s')+' above ') +
    q.b + ' on ' + q.study + ' (' + q.split + ').';
}

function catalog(docs, q) {
  if (!Array.isArray(docs) || docs.length > 100) throw new Error('Invalid collection.');
  const ids = new Set();
  for (const d of docs) {
    if (!d || !dayOK(d.day)) throw new Error('Invalid publication date.');
    if (d.day > q.asOf) continue;
    if (!validName(d.id) || ids.has(d.id) || (d.cohort != null && !validName(d.cohort)) ||
        !['paper', 'brief', 'correction'].includes(d.kind)) throw new Error('Invalid or duplicate source metadata.');
    ids.add(d.id);
  }
  return docs.filter(d => d.day <= q.asOf);
}

function current(docs) {
  const records = docs.filter(d => d.kind !== 'brief');
  const byId = new Map(records.map(d => [d.id, d]));
  const replaced = new Set();
  for (const d of records) {
    if (d.kind === 'paper' && d.replaces == null) continue;
    const prev = byId.get(d.replaces);
    if (d.kind !== 'correction' || !prev || prev.day > d.day)
      throw new Error('Unverified replacement link at ' + d.id + '.');
    if (replaced.has(prev.id)) throw new Error('Competing corrections to ' + prev.id + '.');
    replaced.add(prev.id);
    const seen = new Set();
    for (let p = d; p; p = byId.get(p.replaces)) {
      if (seen.has(p.id)) throw new Error('Circular replacement link at ' + p.id + '.');
      seen.add(p.id);
    }
  }
  return records.filter(d => !replaced.has(d.id));
}

export function textReader(doc, route) {
  const value = route === 'archive' ? doc.archive : doc.body;
  if (typeof value !== 'string') throw new Error('Copy unavailable.');
  return value;
}

// A plausible single-pass baseline. Rank by BM25 over text, then take the first
// observed in-scope row for each model. It sees the same catalog and as-of date.
function rank(docs, q) {
  const tokens = docs.map(d => d.text.toLowerCase().match(/[a-z0-9-]+/g) || []);
  const avg = tokens.reduce((n, t) => n + t.length, 0) / tokens.length || 1;
  const scores = docs.map(() => 0);
  for (const term of [q.study, q.split, q.a, q.b]) {
    const tf = tokens.map(t => t.filter(w => w === term.toLowerCase()).length);
    const df = tf.filter(Boolean).length;
    const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
    tf.forEach((f, i) => scores[i] += idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * tokens[i].length / avg)));
  }
  return docs.map((d,i) => ({...d, score:scores[i]})).sort((a,b) => b.score - a.score || a.id.localeCompare(b.id, 'en'));
}

function compare(rows, q) {
  const [a,b] = [q.a,q.b].map(model => rows.find(row => row.model === model));
  if (!a || !b) throw new Error('Missing a row for ' + (!a ? q.a : q.b) + ' on ' + q.split + '.');
  if (rows.some(r => !r.valid)) throw new Error('A matching row contains an invalid count.');
  if (rows.some(r => r.cohort !== a.cohort)) throw new Error('Cohort identifiers differ. Request a paired sample.');
  if (new Set(rows.map(r=>r.unit).filter(Boolean)).size>1)
    throw new Error('Measurement units differ. Request a paired sample.');
  if (rows.some(r => r.n !== a.n)) throw new Error('Sample sizes differ. Request the paired table.');
  if (rows.some(r => r.hits !== (r.model === q.a ? a.hits : b.hits)))
    throw new Error('Active sources disagree. Request a correction.');
  // Decimal threshold scaled to thousandths. Maximum product is 10^14, safely exact.
  const [whole, frac=''] = q.min.split('.');
  const milli = Number(whole) * 1000 + Number(frac.padEnd(3, '0'));
  const diff = a.hits - b.hits;
  const verdict = diff * 100000 >= milli * a.n ? 'supported' : 'refuted';
  // The finest possible miss from a three-decimal threshold is 1e-12 pp.
  // Truncate toward zero and label recurring decimals. Never round up to a pass.
  const scaled = BigInt(Math.abs(diff)) * 100n * 10n ** 12n;
  const digits = (scaled / BigInt(a.n)).toString().padStart(13, '0');
  const delta = (diff < 0 ? '-' : '') + digits.slice(0,-12) +
    ('.' + digits.slice(-12)).replace(/0+$/, '').replace(/\.$/, '');
  return {verdict, delta, diff, n:a.n, counts:[a.hits,b.hits],
    exact: scaled % BigInt(a.n) === 0n,
    citations: rows, sources: [...new Set(rows.map(r => r.id))].sort(),
    reason: 'The exact gap ' + (verdict === 'supported' ? 'meets' : 'falls below') + ' the ' + q.min + ' point threshold.'};
}

function abstain(reason) {
  return {verdict:'abstain', reason, citations:[], sources:[]};
}

// The recorder wraps real operations. A failed primary read is a separate failed
// span even if a subsequent archive read rescues the claim.
export function review(claim, docs, {mode='guarded', read=textReader, record=(_event,run)=>run()}={}) {
  checkClaim(claim);
  if (!['guarded','primary','baseline'].includes(mode)) throw new Error('Unknown mode.');
  const steps = [];
  function step(tool, detail, work, describe) {
    const event = {tool, detail};
    steps.push(event);
    return record(event, () => {
      try {
        const result = work();
        event.result = describe(result);
        event.ok = true;
        return result;
      } catch (error) {
        event.result = error.message;
        event.ok = false;
        throw error;
      }
    });
  }
  const memory = new Map();
  function fetchCopy(doc, route) {
    const data = step('read', doc.id + ' · ' + route, () => {
      const text = read(doc, route);
      if (typeof text !== 'string' || !text.trim() || text.length > 100000) throw new Error('Empty or oversize copy.');
      return {id:doc.id, route, text, cohort:doc.cohort ?? null};
    }, d => d.text.split('\f').length + ' page(s)');
    memory.set(doc.id,data);
    return data;
  }
  let proposal, outcome, active = [], observations = [];
  try {
    const available = step('catalog', 'Cutoff ' + claim.asOf, () => catalog(docs,claim),
      x => x.length + ' of ' + docs.length + ' documents in time');
    for (const d of available) {
      try { fetchCopy(d,'primary'); } catch { /* unresolved reads stay out of memory */ }
    }
    const ranked = step('rank','BM25 over available copies', () => rank([...memory.values()],claim),
      x => x.map(d => d.id + ' ' + d.score.toFixed(2)).join(' · ') || 'No readable copies');
    const raw = ranked.flatMap(d => extract(d,claim));
    try {
      proposal = step('propose','First match per model', () => compare(
        [claim.a,claim.b].map(m => raw.find(r => r.model === m)).filter(Boolean),claim),
        x => x.verdict + ' · ' + x.delta + ' pp from ' + x.sources.join(', '));
    } catch (error) { proposal = abstain(error.message); }
    if (mode === 'baseline') outcome = proposal;
    else {
      active = step('resolve','Follow full replacements and exclude briefs', () => current(available),
        x => 'Current sources: ' + (x.map(d => d.id).join(', ') || 'none'));
      for (const d of active) {
        if (memory.has(d.id)) continue;
        if (mode === 'primary') throw new Error('Missing primary copy for ' + d.id + '.');
        try { fetchCopy(d,'archive'); }
        catch { throw new Error('Cannot verify ' + d.id + ' from either copy. Restore the source.'); }
      }
      for (const d of active) {
        const matches=step('extract',d.id+' · Bind study, split, sample and methods',
          ()=>extract(memory.get(d.id),claim,true),
          rows=>rows.map(r=>r.format+' p.'+r.page+' L'+r.line+' · '+r.model+' '+r.hits+'/'+r.n).join(' · ') || 'No matching observations');
        observations.push(...matches);
      }
      outcome = step('verify','Check agreement, denominators and exact inequality',
        () => compare(observations,claim), x => x.reason);
    }
  } catch (error) { outcome = abstain(error.message); }
  step('handoff','Editorial decision', () => outcome, x => x.verdict + ' · ' + x.reason);
  return {...outcome, mode, steps, active:active.map(d => d.id), observations, proposal};
}
