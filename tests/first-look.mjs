// Run with the measured files from the first, pre-extension reader. All
// unmodified files are shared with the current release.
import {benchmark} from '../src/benchmark.mjs';
const {totals,rows,audit,traces}=await benchmark();
const failures=rows.filter(r=>r.suite==='extension' && !r.guarded.scores.pass);
const replay=Object.fromEntries(failures.map(r=>[r.id,{
  expected:r.gold.verdict,observed:r.guarded.verdict,reason:r.guarded.reason,
  scores:r.guarded.scores,spans:traces[r.id].guarded
}]));
// stderr carries the replayed trace separately so stdout can be compared with
// the original first-look receipt without changing a byte of the latter.
console.error(JSON.stringify(replay,null,2));
console.log(JSON.stringify({totals,mutations:audit.mutations,
  cases:rows.map(r=>({id:r.id,reference:r.gold.verdict,observed:r.guarded.verdict,
    pass:r.guarded.scores.pass,reason:r.guarded.reason}))},null,2));
