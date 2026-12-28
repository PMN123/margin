# Verify a claim, then audit the verifier

## Trace one failure

Run `node --import ./tests/no-network.mjs margin.mjs demo --json`. In [one raw run](raw-trace.json), follow the shared trace ID from the failed primary read through the archive read, evaluation and parent. [The trace view](trace.png) and [evaluation view](evaluation.png) display captured Node events. The local SDK setup is in [instruments.mjs](../src/instruments.mjs).

- The catalog has a paper and a full replacement. The file `corpus/primary/C2.txt` is deliberately absent. A real filesystem read returns ENOENT. The original paper suggests 100 × (174 − 158) / 200 = 8 points.
- The active version is C2. Margin reads the [archive](../corpus/archive/C2.txt), verifies its catalog SHA-256 and cites page 2, lines 5–6. The corrected gap is 100 × (164 − 158) / 200 = 3 points, below the requested 5. [The recovery test](../tests/recovery.test.mjs) damages and repairs actual files in a disposable copy.
- Future AGI TraceAI uses an explicit in-memory OpenTelemetry exporter. The Agent Learning Kit local evaluator checks verdict and source IDs with `equals`, quotes with `contains` and exact blocks with `equals`. A second parser verifies the cited model, scope, position, unit, numerator and sample. Exact arithmetic uses integer comparisons before formatting.
- Edited inputs have no reference verdict. The Node CLI reopens quoted evidence and checks arithmetic. It reports consistency with a null correctness score. An abstention receives only a structural check. The [saved example](margin-review.json) came from the video. Try `node margin.mjs audit < evidence/margin-review.json`. A changed saved answer produces a mismatch. Consistency cannot establish the authenticity of the input itself.

## Compare methods and reproduce the fix

[Scores by case](scores.json) and [246 normalized traces](traces.json) cover all three policies. For each input, the first pass uses BM25 and the first in-scope observations. The second resolves dated full replacements, excludes briefs and requires agreement. The third also retries unreadable active sources from the archive. All three use the same readers, date cutoff and numerical comparisons. Development recovery restored **correction** and **replica**, both of which the second policy withheld.

The [format freeze](format-freeze.sha256) binds the reader, scorer and test data used for the [first evaluation](first-look.json). Under `npm run verify`, [check-first.py](../tests/check-first.py) stages those files in a temporary folder, checks their hashes and reruns the prior reader. Its two failed cases are in [the pre-fix replay](prior-replay.json). Random span IDs and durations are replaced with event order and parent links for reproducible comparison. The local process blocks TCP connections and fetch during tests. This tripwire is not a sandbox.

**Compare [before](before.png) and [after](after.png).** The older reader abstained on an ordered pair in format-trails. The phrase “respectively” now ties 309 to Birch and 292 to Pine. The 17/360 gap clears 4.5 points. In format-corridors, the sample is in a caption above a two-column table. Binding both rows to that caption yields 9/250, or 3.6 points. The two outcomes are post-fix regression checks. The [24 other cases](benchmark.png) were scored before inspecting the new batch. A separate Codex context wrote them to the input contract. No external field validation was performed.

The [Python scorer](../tests/oracle.py) independently checks answer content against the same fixtures using rational arithmetic. [All 246 pass or miss decisions agreed](audit.json). On 47 guarded answers, 20 alterations each changed the location, quote, attribution, scope, arithmetic or other required detail. All 940 were rejected. This measures the scorer's sensitivity to those changes. It adds no new benchmark cases. The guarded policy issued 35 expected abstentions. See [full denominators](REPORT.md).

## Input contract

Use [example.json](../corpus/example.json) for the inline CLI schema. The threshold is a decimal string from 0 to 100 with up to three fractional digits. IDs, study, split and model names are case-sensitive strings of 1–48 ASCII letters, digits or hyphens. Use ISO calendar dates and integer counts up to one billion. A form feed separates pages in JSON. The editor uses a line containing only three hyphens. A correction replaces its entire named predecessor.

Choose a template in [New review](editor.png). Accepted forms include a scoped pipe row, a [narrative pair](narrative.png), a [transposed grid](grid.png), an explicitly ordered pair and a two-row table under a frozen-set caption. The narrow grammar recognizes clips, items, cases, records, examples, queries, images and trials. Supply the same cohort ID across sources when known. Absent identifiers leave pairing to the reviewer. Ambiguous matching numeric text can cause abstention. Omitted or unrecognized context can still change the meaning.

In [Check runs](pairs.png), use one line per labeled example. Unquoted cells and IDs are trimmed. Quoted labels preserve spaces and case. An escaped double quote is doubled. Missing fields, multiline labels and duplicate IDs fail closed. The sensitivity test removes one paired row at a time. It cannot detect missing rows, incorrect reference labels or dataset leakage.

## Optional browser and film replay

With Playwright and its Chromium browser already available on the Node module path, run `node tests/browser.cjs`. Add `--screens` to regenerate screenshots. The test opens the built single file offline at widths 1360, 820, 390 and 320. It checks every case plus custom inputs, downloads, receipt replay, before and after traces and network requests. [Browser receipt](browser-test.txt) · [Unit receipt](unit-tests.txt) · [Mobile view](mobile.png)

To recapture the video, run `node tests/film.cjs` followed by `sh tests/encode.sh` with FFmpeg and ffprobe available. These overwrite the film, captions, transcript and synthetic review packet. Capture timing and raw span IDs vary. Browser capture and media tools are optional for ordinary replay.
