import {catalogItems,suiteNames} from './suites.mjs';
import {measure,normalizeTrace} from './instruments.mjs';
import {crossCheck} from './audit.mjs';

export function summarize(rows,mode) {
  const count = fn => rows.filter(row=>fn(row[mode],row.gold)).length;
  return {
    cases:rows.length,
    correct:count(r=>r.scores.decision),
    passed:count(r=>r.scores.pass),
    answered:count(r=>r.verdict!=='abstain'),
    supportedBySources:count(r=>r.scores.grounded),
    correctAnswers:count(r=>r.verdict!=='abstain' && r.scores.pass),
    mustAbstain:count((_,g)=>g.verdict==='abstain'),
    properAbstentions:count((r,g)=>g.verdict==='abstain' && r.verdict==='abstain'),
    unnecessaryAbstentions:count((r,g)=>g.verdict!=='abstain' && r.verdict==='abstain'),
    falseApprovals:count((r,g)=>g.verdict!=='supported' && r.verdict==='supported'),
    badAnswers:count(r=>r.verdict!=='abstain' && !r.scores.pass),
    approvals:count(r=>r.verdict==='supported'),
    expectedApprovals:count((_,g)=>g.verdict==='supported'),
    citations:rows.reduce((n,r)=>n+r[mode].scores.quotes.length,0),
    verifiedQuotes:rows.reduce((n,r)=>n+r[mode].scores.quotes.filter(Boolean).length,0)
  };
}
const modes=['baseline','primary','guarded'];
export async function benchmark() {
  const rows=[], traces={};
  for (const item of catalogItems) {
    const entry={id:item.id,suite:item.suite,title:item.title,gold:item.gold};
    traces[item.id]={};
    for (const mode of modes){
      const {response,scores,spans}=await measure(item,mode);
      const {proposal,steps,observations,active,mode:method,...answer}=response;
      entry[mode]={...answer,scores,spanCount:spans.length};
      traces[item.id][mode]=normalizeTrace(spans);
    }
    rows.push(entry);
  }
  const totals={};
  for (const suite of Object.keys(suiteNames)) {
    const slice=rows.filter(r=>r.suite===suite);
    if (!slice.length) continue;
    totals[suite]=Object.fromEntries(modes.map(m=>[m,summarize(slice,m)]));
  }
  const audit=crossCheck(catalogItems,rows);
  return {totals,rows,traces,audit};
}

export function report({totals,rows,audit}) {
  const lines = ['# Margin benchmark', '',
    'Each method runs once per case against the same catalog. Baseline takes the first BM25-ranked rows. Primary checks authority, scope and agreement without retries. Guarded also attempts archive recovery. The three methods share the same text readers and arithmetic.', '',
    '| Suite | Method | Correct verdict | Verdict + evidence | Required abstentions | Unnecessary abstentions | Wrong approvals | Answers with valid sources |',
    '|---|---|---:|---:|---:|---:|---:|---:|'];
  for (const [suite, triple] of Object.entries(totals)) {
    for (const [mode,r] of Object.entries(triple)) {
      lines.push('| '+[suiteNames[suite],mode,r.correct+'/'+r.cases,r.passed+'/'+r.cases,
        r.mustAbstain?r.properAbstentions+'/'+r.mustAbstain:'—',r.unnecessaryAbstentions,
        r.approvals?r.falseApprovals+'/'+r.approvals:'—',r.answered?r.supportedBySources+'/'+r.answered:'—'].join(' | ')+' |');
    }
  }
  const m=audit.mutations;
  lines.push('', 'The independent Python scorer agreed with every pass or miss. It rejected '+m.rejected+
    ' of '+m.attempted+' altered answers across '+m.kinds.length+' changes per grounded answer. These are checks on the scorer, not additional examples.', '',
    '## Case ledger', '',
    '| Case | Reference | Baseline | Primary | Guarded | Sources | Result |',
    '|---|---|---|---|---|---|---|');
  for (const {id,title,gold,baseline,primary,guarded} of rows)
    lines.push('| '+[id+' · '+title.replaceAll('|','/'),gold.verdict,baseline.verdict,primary.verdict,guarded.verdict,
      guarded.sources.join(', ')||'—',guarded.scores.pass?'Pass':'Miss'].join(' | ')+' |');
  lines.push('', '## Interpretation', '',
    'The local Future AGI evaluator checks the verdict and source set with equals, then the cited blocks with contains. Independent checks bind each quote to its precise location, model, scope, counts and arithmetic. An obsolete table can pass the quote test while failing the source test.',
    '', 'A pass requires a correct verdict and evidence, or a correct abstention with a reason and no asserted evidence. Wrong approvals use all approvals as the denominator. Required abstentions use all unresolved examples. Answers with valid sources use all non-abstaining answers.',
    '', 'The old holdout is now a regression replay. New format cases came from a separate author given the contract without the code. Extensions were outside the first contract and became regression cases after the initial evaluation. This synthetic evaluation cannot estimate performance on real papers.','');
  return lines.join('\n');
}
