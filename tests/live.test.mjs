import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {review} from '../src/core.mjs';
import {auditEvidence,measure,normalizeTrace} from '../src/instruments.mjs';
import {catalogItems} from '../src/suites.mjs';

test('custom evidence validation rejects misleading exact quotes and numeric scope errors without gold',()=>{
  const packet=JSON.parse(readFileSync(new URL('../corpus/example.json',import.meta.url)));
  const result=review(packet.claim,packet.docs);
  assert.equal(auditEvidence(packet,result).consistent,true);
  for(const mutate of [
    r=>r.citations[0].line++,
    r=>r.citations[0].quote=r.citations[0].quote.slice(1),
    r=>r.citations[0].quote=r.citations[0].quote.toLowerCase(),
    r=>r.citations[0].model='Jay',
    r=>r.citations[1].id='R7',
    r=>r.citations[1].route='archive',
    r=>r.citations[1].n++,
    r=>r.sources.push('R7'),
    r=>r.diff++,
    r=>r.delta='4.5',
    r=>r.verdict='supported',
    r=>r.citations.push(r.citations[0]),
    r=>r.citations=[]
  ]){
    const copy=structuredClone(result);
    mutate(copy);
    assert.equal(auditEvidence(packet,copy).consistent,false,String(mutate));
  }
  const stale=review(packet.claim,[packet.docs[0]]);
  assert.equal(auditEvidence(packet,stale).consistent,false);
});
test('every frozen case replays the same answer through the unscored live path',async()=>{
  for(const item of catalogItems){
    const frozen=await measure(item);
    const live=await measure({...item,gold:undefined});
    assert.equal(live.scores,null);
    assert.equal(live.audit.consistent,true,item.id);
    assert.equal(live.audit.quotes.length,frozen.scores.quotes.length,item.id);
    assert.deepEqual(live.response,frozen.response,item.id);
    assert.deepEqual(normalizeTrace(live.spans).slice(0,-2),normalizeTrace(frozen.spans).slice(0,-2));
  }
});
