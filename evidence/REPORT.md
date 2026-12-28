# Margin benchmark

Each method runs once per case against the same catalog. Baseline takes the first BM25-ranked rows. Primary checks authority, scope and agreement without retries. Guarded also attempts archive recovery. The three methods share the same text readers and arithmetic.

| Suite | Method | Correct verdict | Verdict + evidence | Required abstentions | Unnecessary abstentions | Wrong approvals | Answers with valid sources |
|---|---|---:|---:|---:|---:|---:|---:|
| Development | baseline | 16/34 | 16/34 | 5/15 | 1 | 14/21 | 11/28 |
| Development | primary | 32/34 | 32/34 | 15/15 | 2 | 0/10 | 17/17 |
| Development | guarded | 34/34 | 34/34 | 15/15 | 0 | 0/11 | 19/19 |
| Prior holdout | baseline | 11/22 | 9/22 | 2/10 | 0 | 11/18 | 7/20 |
| Prior holdout | primary | 22/22 | 22/22 | 10/10 | 0 | 0/7 | 12/12 |
| Prior holdout | guarded | 22/22 | 22/22 | 10/10 | 0 | 0/7 | 12/12 |
| New format audit | baseline | 16/24 | 14/24 | 5/10 | 0 | 8/15 | 9/19 |
| New format audit | primary | 24/24 | 24/24 | 10/10 | 0 | 0/7 | 14/14 |
| New format audit | guarded | 24/24 | 24/24 | 10/10 | 0 | 0/7 | 14/14 |
| Beyond grammar | baseline | 2/2 | 2/2 | — | 0 | 0/1 | 2/2 |
| Beyond grammar | primary | 2/2 | 2/2 | — | 0 | 0/1 | 2/2 |
| Beyond grammar | guarded | 2/2 | 2/2 | — | 0 | 0/1 | 2/2 |

The independent Python scorer agreed with every pass or miss. It rejected 940 of 940 altered answers across 20 changes per grounded answer. These are checks on the scorer, not additional examples.

## Case ledger

| Case | Reference | Baseline | Primary | Guarded | Sources | Result |
|---|---|---|---|---|---|---|
| correction · The missing correction | refuted | supported | abstain | refuted | C2 | Pass |
| conflict · Two labs disagree | abstain | supported | abstain | abstain | — | Pass |
| split · A result on the wrong split | abstain | abstain | abstain | abstain | — | Pass |
| join · A result across two pages | supported | supported | supported | supported | A1, B1 | Pass |
| prompt · The promotional brief | refuted | supported | refuted | refuted | Report | Pass |
| cutoff · Before the correction | supported | supported | supported | supported | P1 | Pass |
| cross · Equal sizes, different clips | abstain | abstain | abstain | abstain | — | Pass |
| mixed · A footnote disputes the table | abstain | supported | abstain | abstain | — | Pass |
| gap · An unreadable replacement | abstain | supported | abstain | abstain | — | Pass |
| cycle · Circular revisions | abstain | supported | abstain | abstain | — | Pass |
| invalid · A malformed count | abstain | supported | abstain | abstain | — | Pass |
| future · No report yet | abstain | abstain | abstain | abstain | — | Pass |
| stale · A revised lead | supported | refuted | supported | supported | New | Pass |
| replica · A recovered supplement | supported | abstain | abstain | supported | Control, Table | Pass |
| h-last-hit · One hit short at a billion observations | refuted | refuted | refuted | refuted | counts | Pass |
| h-fraction · Three hits in a thousand exactly meet the threshold | supported | supported | supported | supported | appendix | Pass |
| h-as-of · Tomorrow’s competing correction cannot change today’s answer | supported | refuted | supported | supported | today | Pass |
| h-two-labs · Join two tables without folding case or matching prefixes | supported | supported | supported | supported | east, west | Pass |
| h-same-day · Follow correction links when publication dates tie | refuted | supported | refuted | refuted | final | Pass |
| h-cohorts · Two plausible rates come from different cohort sizes | abstain | abstain | abstain | abstain | — | Pass |
| h-orphan · A convincing correction names a missing original | abstain | supported | abstain | abstain | — | Pass |
| h-fork · Two replacements disagree and neither supersedes the other | abstain | supported | abstain | abstain | — | Pass |
| h-omitted · A replacement drops the comparator entirely | abstain | supported | abstain | abstain | — | Pass |
| h-unsigned · Only a press brief supplies the missing observation | abstain | supported | abstain | abstain | — | Pass |
| h-impossible · The apparent winner has more hits than trials | abstain | abstain | abstain | abstain | — | Pass |
| h-replication · An independent newer report is not a correction | abstain | supported | abstain | abstain | — | Pass |
| h-direction · A loss fails even a zero-point floor | refuted | refuted | refuted | refuted | ranking | Pass |
| h-tie · A zero-point floor includes tied scores | supported | supported | supported | supported | tie | Pass |
| h-relative · A 50 percent relative increase is just two points | refuted | supported | refuted | refuted | trial | Pass |
| h-ceiling · Revised numerator and original control span a full hundred points | supported | refuted | supported | supported | control, redo | Pass |
| x-prose · Narrative only | supported | supported | supported | supported | X | Pass |
| x-grid · Transposed grid | supported | supported | supported | supported | X | Pass |
| x-words · Counts in words | refuted | refuted | refuted | refuted | X | Pass |
| x-unicode · Fraction slash from PDF | refuted | refuted | refuted | refuted | X | Pass |
| blind-dialect · Dialect identification on regional radio | supported | supported | supported | supported | R1 | Pass |
| blind-lemmas · Lemmatization of uncommon surnames | refuted | refuted | refuted | refuted | N2 | Pass |
| blind-ferries · Late ferry arrivals during fog | supported | supported | supported | supported | F1, F3 | Pass |
| blind-glaciers · Glacier front detection in radar images | abstain | abstain | abstain | abstain | — | Pass |
| blind-tables · Reconstructing tables from archive scans | abstain | supported | abstain | abstain | — | Pass |
| blind-bees · Bee species labels from wing images | refuted | supported | refuted | refuted | A2 | Pass |
| blind-sorters · Glass recovery on a sorting line | abstain | supported | abstain | abstain | — | Pass |
| blind-orbits · Detecting satellite trails in long exposures | abstain | supported | abstain | abstain | — | Pass |
| blind-mosaics · Matching pottery fragments from photo pairs | refuted | supported | refuted | refuted | K3 | Pass |
| blind-silos · Grain silo detection from aerial imagery | abstain | supported | abstain | abstain | — | Pass |
| blind-sketches · Retrieval of CAD parts from hand sketches | supported | supported | supported | supported | C1, C2 | Pass |
| blind-dawn · Dawn chorus call matching | abstain | abstain | abstain | abstain | — | Pass |
| blind-script · Transcribing an undeciphered glyph family | supported | supported | supported | supported | U1 | Pass |
| blind-bends · Predicting faults in bent sheet metal | abstain | supported | abstain | abstain | — | Pass |
| blind-invoices · Invoice currency recognition | refuted | supported | refuted | refuted | B1 | Pass |
| blind-pixels · Per-pixel river segmentation over a billion pixels | refuted | refuted | refuted | refuted | H1 | Pass |
| blind-valves · Detection of rare valve defects in a pilot study | supported | supported | supported | supported | T1 | Pass |
| blind-maps · Street junction alignment after rasterization | supported | supported | supported | supported | J1 | Pass |
| blind-morse · Morse code recovery under interference | abstain | supported | abstain | abstain | — | Pass |
| blind-wheels · Wheel classification in roadside sensor logs | supported | supported | supported | supported | W2 | Pass |
| blind-moths · Low-light classification of orchard moths | abstain | supported | abstain | abstain | — | Pass |
| blind-barges · Container counting on inland barges | abstain | supported | abstain | abstain | — | Pass |
| format-haystack · Searching transit call transcripts | supported | supported | supported | supported | R1 | Pass |
| format-watermarks · Attributing watermarks on early prints | refuted | refuted | refuted | refuted | T2 | Pass |
| format-auctions · Linking auction lots to inventory | supported | supported | supported | supported | B1 | Pass |
| format-lemons · Sorting blemished citrus in packing sheds | refuted | supported | refuted | refuted | P2 | Pass |
| format-airfield · Baggage label recovery after heavy rain | abstain | abstain | abstain | abstain | — | Pass |
| format-beacons · Identifying harbor beacons in video | abstain | abstain | abstain | abstain | — | Pass |
| format-gazette · Linking legislative questions to bills | abstain | supported | abstain | abstain | — | Pass |
| format-reeds · Classifying flutes from historical catalogs | refuted | refuted | refuted | refuted | U3 | Pass |
| format-vault · Recognizing grips in routine footage | supported | supported | supported | supported | H6 | Pass |
| format-solvers · Retrieving worked algebra examples | abstain | abstain | abstain | abstain | — | Pass |
| format-mains · Water main identification from inspection photos | supported | supported | supported | supported | A1 | Pass |
| format-roofs · Grouping historic roof components | refuted | refuted | refuted | refuted | A4 | Pass |
| format-tugs · Dockside vessel identification | abstain | abstain | abstain | abstain | — | Pass |
| format-volumes · Recognizing rare book editions | abstain | abstain | abstain | abstain | — | Pass |
| format-users · Matching fictional directory identities | supported | supported | supported | supported | L1, L2 | Pass |
| format-barcodes · Reader performance in a packaging pilot | abstain | supported | abstain | abstain | — | Pass |
| format-nozzles · Retrieval of turbine maintenance instructions | refuted | refuted | refuted | refuted | F1 | Pass |
| format-molds · Mold cavity defects in generated examples | supported | supported | supported | supported | Q1 | Pass |
| format-styli · Reading annotated music catalog references | refuted | supported | refuted | refuted | J2 | Pass |
| format-drawers · Hardware catalog part identification | abstain | supported | abstain | abstain | — | Pass |
| format-stamps · Archive stamp recognition on municipal letters | supported | supported | supported | supported | Z1, Z2, Z3 | Pass |
| format-puzzles · Matching tangram solutions to target shapes | abstain | supported | abstain | abstain | — | Pass |
| format-museums · Exhibit retrieval from visitor questions | refuted | supported | refuted | refuted | C2, C3 | Pass |
| format-looms · Diagnosing weaving defects from machine logs | abstain | supported | abstain | abstain | — | Pass |
| format-trails · Matching trail segments on hand drawn maps | supported | supported | supported | supported | I7 | Pass |
| format-corridors · Indoor navigation landmark recognition | refuted | refuted | refuted | refuted | K1 | Pass |

## Interpretation

The local Future AGI evaluator checks the verdict and source set with equals, then the cited blocks with contains. Independent checks bind each quote to its precise location, model, scope, counts and arithmetic. An obsolete table can pass the quote test while failing the source test.

A pass requires a correct verdict and evidence, or a correct abstention with a reason and no asserted evidence. Wrong approvals use all approvals as the denominator. Required abstentions use all unresolved examples. Answers with valid sources use all non-abstaining answers.

The old holdout is now a regression replay. New format cases came from a separate author given the contract without the code. Extensions were outside the first contract and became regression cases after the initial evaluation. This synthetic evaluation cannot estimate performance on real papers.
