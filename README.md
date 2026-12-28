# Margin

**Should this accuracy claim go in the report?** An editor can quote a table perfectly and still cite a result the authors corrected. Margin follows the revisions, checks a minimum lead in percentage points and takes the reader to the exact counts.

**[Open Margin.html](Margin.html)** in a modern browser. The file works offline with no installation. [Watch the captioned demo](demo/Margin-demo.mp4) · [Read the transcript](demo/transcript.md) · [Inspect the measurements](evidence/REPORT.md)

## Track 05 · Best RL environment

Investigate the claim yourself, then [test three policies](ARENA.md) on a clean report, a missing correction and a dispute. Each episode starts with only a catalog and a claim. The grader uses Future AGI’s Agent Learning Kit to check evidence and reward a supported decision or a proven conflict. Run `npm run arena` after installing dependencies. See [the recorded run](evidence/arena.txt).

## Try a review

1. **Review desk** opens a five-point claim. Select **P1** and turn to page two. Its eight-point lead drops to three in **C2**. Click a model under the table to locate its count. Open **Agent trace** for the failed primary read and archive recovery. Uncheck **Use archive** to see the agent withhold the claim.
2. **+ New review** accepts two exact-match counts and an optional full-table correction. Choose **Grid**, swap the model order or edit a count and check the claim. **Review note → Save review JSON** includes the full excerpts. Keep sensitive material out of shared files.
3. **Check runs** accepts paired predictions from a single frozen split. Paste CSV or TSV headed `id,expected,Trial,Reference`. Use 2–10,000 unique IDs. The included [measured predictions](evidence/runs.csv) miss a 53-point claim but clear 52.9. Inspect which omissions would change the answer. This receipt omits raw labels and case IDs.
4. **Benchmark → Compare SDK traces** replays a failed evaluation and the fix on identical evidence. Follow the source link for the pair of numbers that the older reader missed.

## Reproduce the run

Use Node.js 22.18+ with npm and Python 3.10+ as `python3`. Run from this folder. Only dependency installation needs npm registry access when no local cache is available. The CLI needs no API key, account, remote model or Python packages.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run demo
node margin.mjs check < corpus/example.json
node margin.mjs audit < evidence/margin-review.json
node margin.mjs pairs --study Margin --split regression --min 53 < evidence/runs.csv
npm test
npm run verify
```

**Verify before rebuilding.** Verification reruns all three policies, compares six outputs byte for byte and replays the frozen earlier reader. `npm run build` regenerates the app and evidence. `node margin.mjs list` lists the cases. Add `--json` to demo, check, audit or pairs for actual TraceAI IDs and timings. An audit mismatch exits with status 2. See the [input and verification guide](evidence/VERIFICATION.md).

## Results on synthetic cases

A pass requires both the correct decision and supporting evidence, or an expected abstention with no asserted evidence.

| Suite | BM25 first pass | Checks without recovery | Guarded |
|---|---:|---:|---:|
| Development | 16/34 | 32/34 | 34/34 |
| Earlier holdout, now replayed | 9/22 | 22/22 | 22/22 |
| Fresh format audit | 14/24 | 24/24 | 24/24 |
| Two extensions after inspection | 2/2 | 2/2 | 2/2 |

The first evaluation passed the 24 new in-scope cases and abstained on both extensions. The [original receipt](evidence/first-look.json) remains reproducible. The two fixes count as regressions. No real-world accuracy or time savings are claimed.

## Scope

Problem 05 · Research and knowledge work. Margin is a deterministic agent over supplied text and paired results. It cannot discover omitted papers, authenticate a supplied correction, infer whether two unnamed samples truly match, read arbitrary PDFs or establish statistical significance. A person decides whether to publish. The browser shows captured SDK traces for unmodified cases and live browser steps for edits. **Future AGI evaluation and tracing run locally in Node.** Hosted access and dashboard behavior are untested.

[Source, data and AI assistance](ATTRIBUTION.md) · [Evidence and limitations](evidence/VERIFICATION.md) · [English captions](demo/Margin.en.vtt)
