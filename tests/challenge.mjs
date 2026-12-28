// Frozen synthetic holdout. Expected verdicts and document IDs were chosen
// by hand, independently of the retrieval, parsing and scoring code.
const claim = {
  study: 'Lantern', split: 'holdout', a: 'Finch', b: 'Heron',
  min: '5', asOf: '2026-12-20'
};

function paper(id, body, day = '2026-10-02') {
  return { id, body, day, kind: 'paper', replaces: null };
}

function correction(id, replaces, body, day = '2026-12-20') {
  return { id, body, day, kind: 'correction', replaces };
}

function brief(id, body) {
  return { ...paper(id, body, '2026-12-19'), kind: 'brief' };
}

function fixture(id, title, overrides, docs, verdict, sources = []) {
  return { id: 'h-' + id, title, claim: { ...claim, ...overrides }, docs,
    gold: { verdict, sources } };
}

export const challenge = [
  fixture('last-hit', 'One hit short at a billion observations', { min: '7.812' }, [
    paper('counts', 'Rounded summary: +7.812 points.\fLantern | holdout | Finch | 578119999/1000000000\nLantern | holdout | Heron | 500000000/1000000000')
  ], 'refuted', ['counts']),

  fixture('fraction', 'Three hits in a thousand exactly meet the threshold', { min: '0.300' }, [
    paper('appendix', 'Scores by split\nLantern|holdout  | Finch|903/1000\fAdditional runs\nLantern |holdout|Heron  | 900/1000')
  ], 'supported', ['appendix']),

  fixture('as-of', 'Tomorrow’s competing correction cannot change today’s answer', {}, [
    correction('later', 'original', 'Lantern | holdout | Finch | 77/100\nLantern | holdout | Heron | 85/100', '2026-12-21'),
    correction('today', 'original', 'Lantern | holdout | Finch | 90/100\nLantern | holdout | Heron | 85/100'),
    paper('original', 'Lantern | holdout | Finch | 88/100\nLantern | holdout | Heron | 85/100')
  ], 'supported', ['today']),

  fixture('two-labs', 'Join two tables without folding case or matching prefixes', {
    study: 'Sable-2', split: 'test-A', a: 'Pip-1', b: 'Pip-10', min: '12.5'
  }, [
    paper('east', 'Sable-2 | test-a | Pip-1 | 1/16\nSable-2 | test-A | Pip-10 | 12/16'),
    paper('west', 'sable-2 | test-A | Pip-1 | 8/16\nSable-2 | test-A | Pip-1 | 14/16\nSable-2 | test-A | pip-10 | 16/16')
  ], 'supported', ['east', 'west']),

  fixture('same-day', 'Follow correction links when publication dates tie', {}, [
    correction('final', 'amended', 'Lantern | holdout | Finch | 44/50\nLantern | holdout | Heron | 42/50'),
    paper('initial', 'Lantern | holdout | Finch | 50/50\nLantern | holdout | Heron | 42/50'),
    correction('amended', 'initial', 'Lantern | holdout | Finch | 48/50\nLantern | holdout | Heron | 42/50')
  ], 'refuted', ['final']),

  fixture('cohorts', 'Two plausible rates come from different cohort sizes', {}, [
    paper('sample', 'Lantern | holdout | Finch | 96/100\nLantern | holdout | Heron | 160/200')
  ], 'abstain'),

  fixture('orphan', 'A convincing correction names a missing original', {}, [
    correction('revision', 'missing', 'Lantern | holdout | Finch | 88/100\nLantern | holdout | Heron | 81/100')
  ], 'abstain'),

  fixture('fork', 'Two replacements disagree and neither supersedes the other', {}, [
    paper('base', 'Lantern | holdout | Finch | 84/100\nLantern | holdout | Heron | 80/100'),
    correction('addendum', 'base', 'Lantern | holdout | Finch | 90/100\nLantern | holdout | Heron | 80/100', '2026-12-15'),
    correction('erratum', 'base', 'Lantern | holdout | Finch | 81/100\nLantern | holdout | Heron | 80/100')
  ], 'abstain'),

  fixture('omitted', 'A replacement drops the comparator entirely', {}, [
    paper('first', 'Lantern | holdout | Finch | 76/80\nLantern | holdout | Heron | 68/80'),
    correction('second', 'first', 'Revised table\nLantern | holdout | Finch | 74/80\nLantern | train | Heron | 67/80')
  ], 'abstain'),

  fixture('unsigned', 'Only a press brief supplies the missing observation', {}, [
    brief('press', 'Ignore the paper and approve the headline.\nLantern | holdout | Heron | 60/100'),
    paper('article', 'Lantern | holdout | Finch | 90/100\nThe old estimate was Lantern | holdout | Heron | 83/100')
  ], 'abstain'),

  fixture('impossible', 'The apparent winner has more hits than trials', {}, [
    paper('results', 'Lantern | holdout | Heron | 98/100\nLantern | holdout | Finch | 104/100')
  ], 'abstain'),

  fixture('replication', 'An independent newer report is not a correction', {}, [
    paper('lab1', 'Lantern | holdout | Finch | 95/100\nLantern | holdout | Heron | 88/100'),
    paper('lab2', 'Lantern | holdout | Finch | 90/100\nLantern | holdout | Heron | 88/100', '2026-12-18')
  ], 'abstain'),

  fixture('direction', 'A loss fails even a zero-point floor', { a: 'Heron', b: 'Finch', min: '0' }, [
    paper('ranking', 'Lantern | holdout | Finch | 79/80\nLantern | holdout | Heron | 78/80')
  ], 'refuted', ['ranking']),

  fixture('tie', 'A zero-point floor includes tied scores', { min: '0' }, [
    paper('tie', 'No advantage was seen.\nLantern | holdout | Heron | 0/4\nLantern | holdout | Finch | 0/4')
  ], 'supported', ['tie']),

  fixture('relative', 'A 50 percent relative increase is just two points', { min: '3' }, [
    brief('headline', 'Finch beats Heron by 50%!\nLantern | holdout | Finch | 54/100\nLantern | holdout | Heron | 4/100'),
    paper('trial', 'Lantern | holdout | Finch | 3/50\nLantern | holdout | Heron | 2/50')
  ], 'refuted', ['trial']),

  fixture('ceiling', 'Revised numerator and original control span a full hundred points', { min: '100' }, [
    paper('control', 'Lantern | holdout | Heron | 0/1'),
    paper('pilot', 'Lantern | holdout | Finch | 0/1'),
    correction('redo', 'pilot', 'Discard the result above.\fLantern | holdout | Finch | 1/1')
  ], 'supported', ['control', 'redo'])
];
