// Explicit processors replace the Future AGI network exporter. There is no
// global tracer registration, cloud fallback, instrumentor or API client.
import {LocalEvaluator} from '@future-agi/agent-learning-kit/evals/local';
import {FITracerProvider} from '@traceai/fi-core';
import {ROOT_CONTEXT, trace, SpanStatusCode} from '@opentelemetry/api';
import {InMemorySpanExporter, SimpleSpanProcessor} from '@opentelemetry/sdk-trace-base';
import {review} from './core.mjs';
import {diskReader} from './cases.mjs';
import {verifyWitness} from './witness.mjs';

const sdk = new LocalEvaluator();
function metric(name, response, args) {
  const result = sdk.evaluate(name, [{response}], {...args, caseSensitive:true});
  const score = result.results.eval_results[0];
  if (result.executedCloud.length || result.errors.length ||
      !result.executedLocally.includes(name) || ![0,1].includes(score?.output))
    throw new Error('Expected a local ' + name + ' score.');
  return score.output;
}
const equals = (a,b) => metric('equals',a,{expected:b,trim:false});
const ids = names => JSON.stringify([...names].sort());

// Independently check the rendered result as a rational interval. A rounded-up
// claim must fail even if the decision string happens to be correct.
function numericCheck(q,r) {
  if (!Array.isArray(r.counts) || r.counts.length!==2 ||
      !Number.isInteger(r.n) || r.n<1 || r.n>1e9 ||
      !r.counts.every(x=>Number.isInteger(x)&&x>=0&&x<=r.n) ||
      r.diff!==r.counts[0]-r.counts[1] || !/^-?\d+(?:\.\d{1,12})?$/.test(r.delta)) return false;
  const n = BigInt(r.n);
  const num = 100n*BigInt(r.diff);
  const decimals = (q.min.split('.')[1] || '').length;
  const ok = num * 10n**BigInt(decimals) >= BigInt(q.min.replace('.',''))*n;
  const [whole, part=''] = r.delta.split('.');
  const shown = BigInt(whole+part.padEnd(12,'0'));
  const residual = num*10n**12n - shown*n;
  return r.verdict === (ok?'supported':'refuted') && r.exact === (residual===0n) &&
    (num<0n ? residual<=0n && residual> -n : residual>=0n && residual<n);
}

// The scorer reopens the cited copy. A good quote alone does not establish
// that the version, line, sample or calculation was correct.
function evidence(item, response) {
  const {claim:q, gold} = item;
  const docs=item.docs.filter(d=>d.day<=q.asOf);
  const decision = gold ? equals(response.verdict, gold.verdict) : null;
  const sources = gold ? equals(ids(response.sources), ids(gold.sources)) : null;
  const locations = new Set();
  const quotes = response.citations.map(c => {
    try {
      const doc = docs.find(d => d.id === c.id);
      if (!doc || !['primary','archive'].includes(c.route) || doc.day > q.asOf ||
          (doc.cohort ?? null)!==c.cohort) return false;
      const address=JSON.stringify([c.id,c.page,c.line,c.column]);
      if (locations.has(address) || ![c.page,c.line,c.endLine,c.column].every(x=>Number.isInteger(x) && x>=1) ||
          c.endLine<c.line || c.endLine-c.line>4) return false;
      locations.add(address);
      const page=diskReader(doc,c.route).split('\f')[c.page-1]?.replaceAll('\r\n','\n');
      if (page===undefined) return false;
      const lines=page.split('\n');
      return c.endLine<=lines.length && !!metric('contains',page,{keyword:c.quote}) &&
        !!equals(lines.slice(c.line-1,c.endLine).join('\n'),c.quote) &&
        [q.a,q.b].includes(c.model) && c.n===response.n &&
        c.hits===response.counts[Number(c.model===q.b)] && verifyWitness(c,q);
    } catch (e) {
      if (/^Expected a local/.test(e.message)) throw e;
      return false;
    }
  });
  const answered = response.verdict !== 'abstain';
  let grounded = null;
  if (answered) {
    const models = new Set(response.citations.map(c => c.model));
    const cited = ids(new Set(response.citations.map(c => c.id)));
    const authoritative=response.citations.every(c=>{
      const doc=docs.find(d=>d.id===c.id);
      return ['paper','correction'].includes(doc?.kind) && !docs.some(d=>d.kind==='correction' &&
        d.replaces===c.id && d.day<=q.asOf);
    });
    grounded = (!gold || !!sources) && cited === ids(response.sources) && models.has(q.a) && models.has(q.b) && quotes.every(Boolean)
      && authoritative && new Set(response.citations.map(c=>c.cohort)).size===1 &&
      new Set(response.citations.map(c=>c.unit).filter(Boolean)).size<=1 &&
      (!gold?.counts || (JSON.stringify(gold.counts)===JSON.stringify(response.counts) && gold.n===response.n));
  }
  const arithmetic = answered ? numericCheck(q,response) : null;
  const valid = answered ? grounded && arithmetic :
    !response.citations.length && !response.sources.length && !!response.reason?.trim() &&
      ['delta','diff','n','exact','counts'].every(field=>response[field]===undefined);
  return {decision,sources,quotes,grounded,arithmetic,valid};
}

export function assess(item, response) {
  if (!item.gold) throw new Error('A reference is required for a correctness score.');
  const {valid,...scores}=evidence(item,response);
  return {...scores,pass:!!scores.decision && valid};
}

// A reviewer's own evidence has no reference verdict. Re-read it with the SDK
// and the separate semantic witness without treating consistency as accuracy.
export function auditEvidence({claim,docs},response) {
  const {quotes,grounded,arithmetic,valid}=evidence({claim,docs},response);
  const answered=response.verdict!=='abstain';
  return {
    kind:answered?'source-and-arithmetic':'abstention-shape',
    quotes,grounded,arithmetic,consistent:valid,
    summary:answered?'Citations '+quotes.filter(Boolean).length+'/'+quotes.length+
      ' · source checks '+(grounded?'pass':'fail')+' · arithmetic '+(arithmetic?'pass':'fail'):
      'Abstention structure '+(valid?'pass':'fail')+' · no citations evaluated'
  };
}

export async function measure(item, mode='guarded', claim=item.claim) {
  const exporter = new InMemorySpanExporter();
  const provider = new FITracerProvider({projectName:'margin-private',
    spanProcessors:[new SimpleSpanProcessor(exporter)]});
  const tracer = provider.getTracer('margin');
  const root = tracer.startSpan('margin.'+mode,{attributes:{'case.id':item.id,'fi.span.kind':'AGENT'}});
  const ctx = trace.setSpan(ROOT_CONTEXT,root);
  function record(event, work) {
    const kind=['read','rank','catalog'].includes(event.tool)?'RETRIEVER':'TOOL';
    const span = tracer.startSpan(event.tool,{attributes:{detail:event.detail,'fi.span.kind':kind}},ctx);
    try {
      const value = work();
      span.setAttribute('result',event.result);
      return value;
    } catch (err) {
      span.setStatus({code:SpanStatusCode.ERROR,message:err.message});
      throw err;
    } finally { span.end(); }
  }
  try {
    const response = review(claim,item.docs,{mode,read:diskReader,record});
    root.setAttribute('verdict',response.verdict);
    // Gold is only defined for the frozen inputs.
    let scores=null, audit=null;
    if (item.gold && claim===item.claim) {
      const evalSpan=tracer.startSpan('evaluate',{attributes:{
        'fi.span.kind':'EVALUATOR', detail:'Future AGI · local equals and contains'
      }},ctx);
      try {
        scores=assess(item,response);
        root.setAttribute('eval.pass',scores.pass);
        evalSpan.setAttributes({'eval.pass':scores.pass,'eval.verdict':scores.decision,'eval.sources':scores.sources,
          'eval.quote_count':scores.quotes.length,'eval.local':true,
          result:'Verdict '+scores.decision+'/1 · sources '+scores.sources+'/1 · citations '+
            scores.quotes.filter(Boolean).length+'/'+scores.quotes.length+' · '+(scores.pass?'pass':'miss')});
      } finally { evalSpan.end(); }
    } else {
      const answered=response.verdict!=='abstain';
      const evalSpan=tracer.startSpan('audit',{attributes:{
        'fi.span.kind':'EVALUATOR',detail:answered?'Future AGI · local contains and equals · no reference':'Abstention structure · no reference'
      }},ctx);
      try {
        audit=auditEvidence({claim,docs:item.docs},response);
        root.setAttribute('audit.consistent',audit.consistent);
        evalSpan.setAttributes({'audit.consistent':audit.consistent,'audit.kind':audit.kind,
          'eval.quote_count':audit.quotes.length,'eval.local':answered,result:audit.summary});
      } catch(error) {
        evalSpan.setStatus({code:SpanStatusCode.ERROR,message:error.message});
        throw error;
      } finally { evalSpan.end(); }
    }
    root.end();
    await provider.forceFlush();
    const spans = exporter.getFinishedSpans().map(s=>({
      name:s.name, traceId:s.spanContext().traceId, id:s.spanContext().spanId,
      parent:s.parentSpanContext?.spanId || null, durationUs:Math.round(s.duration[0]*1e6+s.duration[1]/1000),
      attributes:s.attributes, status:s.status
    }));
    if (spans.length !== response.steps.length+2 || spans.at(-1).parent!==null ||
        new Set(spans.map(s=>s.id)).size!==spans.length ||
        spans.slice(0,-1).some(s=>s.parent!==spans.at(-1).id || s.traceId!==spans.at(-1).traceId))
      throw new Error('Incomplete TraceAI run.');
    return {response, scores, ...(audit?{audit}:{}), spans};
  } finally { await provider.shutdown(); }
}

// Keep every measured attribute and status. Replace random IDs by structural
// indices for deterministic replay. --json retains the raw IDs and durations.
export function normalizeTrace(spans) {
  const ids=new Map(spans.map((s,i)=>[s.id,i+1]));
  return spans.map(({id,parent,name,status,attributes})=>({
    id:ids.get(id),parent:parent===null ? null : ids.get(parent),name,status,attributes
  }));
}
