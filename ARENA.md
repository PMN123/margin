# The correction desk

**Problem 05, Research and knowledge work. Track 05, Best RL environment.**
An editor needs a decision on a numerical claim before publishing it. Each episode gives the reviewer five actions, including the final answer. The referee scores the answer using the local Future AGI Agent Learning Kit. No model training or hosted evaluation is claimed.

After `npm ci --ignore-scripts --no-audit --no-fund`, run `npm run arena`. Compare a reviewer, an idle policy and an agent that keeps the correct verdict but alters the evidence. See the [recorded outcome](evidence/arena.txt). The original [video](demo/Margin-demo.mp4) illustrates the review workflow. Reproduce the track test separately in the terminal.

| Level | Job | How to earn 1 |
| --- | --- | --- |
| check | Review one table | Read the paper and prove whether the lead reaches five points. |
| recover | A later correction reverses the result | Retrieve the archived correction and quote the updated numbers. |
| dispute | Two active sources contradict each other | Withhold the comparison and return both conflicting records. |

Every other terminal outcome scores zero. The grader records reads itself, rejects unobserved citations, reopens each source and checks coordinates, quoted text, model identity, numerator and denominator. It independently checks the exact difference against the threshold. Future AGI local equals and contains check the decision, source set and quotations. For disputes it checks both retrieved documents before accepting an abstention. No intermediate reward is available.

## Run your own agent

Use a separate process with JSON lines over stdin and stdout. Start one process per episode. Choose an integer seed to change the counts, document names and order. These are transparent synthetic exercises. They are not a hidden evaluation or a sandbox for untrusted code. For an unfamiliar policy, keep the judge files outside its execution environment and exchange only JSON.

```sh
node --import ./tests/no-network.mjs arena.mjs play check 1
```

The first line contains the claim, catalog and action budget. Send one JSON object per line. Read from the primary route or the archive. A missing copy returns a null body. A correction replaces the entire earlier table. The last action must be submit.

```json
{"op":"read","id":"R178","route":"primary"}
{"op":"submit","answer":{"verdict":"supported","sources":["R178"],"citations":[{"id":"R178","page":1,"line":2,"endLine":2,"format":"row","column":4,"quote":"Study-1 | test | Trial | 171/200","model":"Trial","hits":171,"n":200,"unit":null,"valid":true,"route":"primary","cohort":null},{"id":"R178","page":1,"line":3,"endLine":3,"format":"row","column":4,"quote":"Study-1 | test | Reference | 157/200","model":"Reference","hits":157,"n":200,"unit":null,"valid":true,"route":"primary","cohort":null}],"counts":[171,157],"n":200,"diff":14,"delta":"7","exact":true}}
```

For a supported or refuted decision use the two model counts in claim order and the signed point gap as a decimal string. For abstention use exactly four fields: verdict set to abstain, empty sources, empty citations and conflict containing the two returned copy objects. See [reference policy and environment](src/environment.mjs) and [mutation tests](tests/environment.test.mjs). Agents may implement a different policy using the same wire format.

## Scope

A perfect policy can overfit these three scenario families. The exercises test specific attacks, not universal cheat resistance, and each level has deliberately limited document types. The separate synthetic benchmark evaluates the broader document reader. The red team and solutions were developed with Codex assistance.
