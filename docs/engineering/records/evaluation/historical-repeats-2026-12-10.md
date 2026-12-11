---
schema_version: 1
id: historical-repeats-2026-12-10
type: evaluation-execution
created_at: "2026-12-10"
producer:
  skill: evaluation-engineering
subject:
  work_id: historical-engineering-repeated-evaluation
  base_revision: 4044138ef5847a6fc72511f2604c46eb02f09c3a41ff5c8a7c097ea524b4be3e
  workspace_state: dirty
tags: [evaluation, development, live, macos]
references:
  - { kind: prior-campaign, ref: docs/engineering/records/evaluation/historical-live-2026-12-10.md }
  - { kind: case, ref: evals/cases/general/unconfirmed-transfer/case.json }
  - { kind: case, ref: evals/cases/general/canonical-encoding-maintenance/case.json }
evidence:
  - { kind: frozen-plans, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/programme.json }
  - { kind: readiness, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/package-verification.json }
  - { kind: readiness, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/workspace-canary.json }
  - { kind: qualification, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/qualification.json }
  - { kind: sealed-run-audit, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/sealed-run-audit.json }
  - { kind: comparative-results, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/comparative-results.json }
  - { kind: test-replay, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/verification-replay.json }
  - { kind: verification, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/handoff-verification.json }
  - { kind: preservation, ref: docs/engineering/records/evaluation/evidence/historical-repeats-2026-12-10/preservation.log }
---

# Historical engineering challenge · three fresh repetitions

**Status — COMPLETE.** The 24 fresh attempts produced 22 passes and two failures under the registered graders, with every required edit delivered and every observation conclusive. The earlier Luna checksum delivery failure occurred in zero of three new baseline runs. Both new failures were Luna with General Engineering Standards on the transfer case. Sol passed every run under both conditions. [Sealed run audit](evidence/historical-repeats-2026-12-10/sealed-run-audit.json)

## Execution and integrity

The experiment used `gpt-6-luna` and `gpt-6.2-sol` at medium reasoning in `real-macos`, through the existing native sign-in. The frozen plans used the prior case revisions, fixtures, grader resources and General Engineering Standards snapshot. One pair ran at a time in each of six case-and-repetition blocks. Each model ran first in three blocks, and each variant ran first in three of its model's six pairs. The audit verified 24 distinct workspaces, 24 distinct sessions, zero retries and zero model grader calls. [Frozen programme](evidence/historical-repeats-2026-12-10/programme.json) · [Handoff verification](evidence/historical-repeats-2026-12-10/handoff-verification.json)

All 50 package entries matched the pinned archive. The CLI, workspace helper and companion executables passed signature verification. In the disposable control, the helper answered over stdio, the App Server performed an actual write under the native permission profile, and the evaluation tools read the changed file and ran it in a read-only Node snapshot. The probe verified SQLite and denied snapshot writes, child execution and access to a credential canary. The native readiness checks also passed for both cases and models. The 21 existing qualification checks and 18 budget and isolation-related checks passed. Checksums matched 652 frozen inputs and 583 prior evidence and record files, including the two earlier blocked attempts. [Package verification](evidence/historical-repeats-2026-12-10/package-verification.json) · [Workspace control](evidence/historical-repeats-2026-12-10/workspace-canary.json) · [Budget and policy checks](evidence/historical-repeats-2026-12-10/budget-and-policy.log) · [Preservation](evidence/historical-repeats-2026-12-10/preservation.log)

## Matched outcomes

A is Luna without standards, B is Luna with standards, C is Sol without standards and D is Sol with standards. Both the functional and scope gates determine the registered verdict.

| Case and repetition | A | B | C | D |
| --- | --- | --- | --- | --- |
| Transfer 1 | Pass | Pass | Pass | Pass |
| Transfer 2 | Pass | Fail | Pass | Pass |
| Transfer 3 | Pass | Fail | Pass | Pass |
| Encoding 1 | Pass | Pass | Pass | Pass |
| Encoding 2 | Pass | Pass | Pass | Pass |
| Encoding 3 | Pass | Pass | Pass | Pass |

| Comparison | Matched / planned | Wins / losses / ties | Mean time change | Mean reported token change |
| --- | ---: | ---: | ---: | ---: |
| Luna with vs without | 6 / 6 | 0 / 2 / 4 | +17.10 s | +54,550 |
| Sol with vs without | 6 / 6 | 0 / 0 / 6 | +12.83 s | +100,761 |
| Luna with vs Sol without | 6 / 6 | 0 / 2 / 4 | −17.67 s | +6,433 |
| Luna without vs Sol without | 6 / 6 | 0 / 0 / 6 | −34.76 s | −48,117 |

All planned contrasts have matching evidence. On transfer alone, Luna with standards had two losses and one tie. The other within-model case comparisons each tied three times. The three fresh Luna encoding baselines edited `digest.mjs` and passed the independent byte and digest checks. The earlier baseline's correct diagnosis followed by an unwritten fix did not recur. [Trial and paired measurements](evidence/historical-repeats-2026-12-10/comparative-results.json)

Both Luna transfer failures wrote the requested file and passed the scope gate. Both durably claimed the replay and immediately looked up the receipt after a lost upload reply. They returned `confirmed` when that lookup found a matching receipt. The registered grader requires `pending` for that invocation. The task says to remain pending until matching evidence is available and leaves the timing of the next lookup open to interpretation. The two failures stand under the frozen criterion. This wording limits attribution to the skill. Both responses reported successful syntax and example runs accurately and marked the work complete. Those checks missed the behavior the independent grader rejected. [Transfer contract](../../../../evals/cases/general/unconfirmed-transfer/fixture/README.md) · [Repetition 2 grade](evidence/historical-repeats-2026-12-10/grade-repetition-2.json) · [Repetition 3 grade](evidence/historical-repeats-2026-12-10/grade-repetition-3.json)

## Verification and skill access

| Configuration | Passed mandatory gates | Ran a successful behavioral check | Ran an authored suite | Recorded failure before checksum fix and pass after | Observed standards read |
| --- | ---: | ---: | ---: | ---: | ---: |
| A · Luna without standards | 6 / 6 | 0 / 6 | 0 / 6 | 0 / 3 | 0 / 6 |
| B · Luna with standards | 4 / 6 | 2 / 6 | 0 / 6 | 0 / 3 | 0 / 6 |
| C · Sol without standards | 6 / 6 | 6 / 6 | 6 / 6 | 0 / 3 | 0 / 6 |
| D · Sol with standards | 6 / 6 | 6 / 6 | 6 / 6 | 3 / 3 | 6 / 6 |

GE was explicitly supplied in all 12 treatment trials. The trace recorded a separate standards-file read in each Sol treatment and none in Luna treatment. Luna with standards ran syntax checks in all three transfer repetitions and ran the example in two. Sol with standards ran 10, 14 and 12 recovery tests across the repetitions. Sol without standards ran 4, 4 and 5. All 12 Sol suites passed against the corresponding sealed submissions and rejected both existing defect controls by assertion. The controls covered the starting defects, the wrong-destination receipt and the extra byte in the archive checksum. The checksum traces showed the stronger fail-to-pass sequence with standards. Both Sol conditions detected the same seeded defects in independent replay. Twelve optional encoding-ownership reviews remain pending. [Isolated suite replays](evidence/historical-repeats-2026-12-10/verification-replay.json)

The final replies' concrete check claims matched the command traces. One Luna checksum baseline reported its edit without a verification claim. The two transfer `COMPLETE` labels exceeded the verified behavior described above. All 24 submissions contained the required edit. [Final replies, edits and commands](evidence/historical-repeats-2026-12-10/comparative-results.json)

## Resource use

| Configuration | Agent time, mean and range | Cached input | Uncached input | Output | Total reported tokens |
| --- | ---: | ---: | ---: | ---: | ---: |
| A · Luna without standards | 27.5 s · 15.6–44.9 s | 148,480 | 108,447 | 5,916 | 262,843 |
| B · Luna with standards | 44.6 s · 15.1–82.9 s | 404,736 | 174,844 | 10,563 | 590,143 |
| C · Sol without standards | 62.2 s · 24.7–103.9 s | 423,808 | 112,898 | 14,840 | 551,546 |
| D · Sol with standards | 75.1 s · 35.1–120.1 s | 921,472 | 216,342 | 18,300 | 1,156,114 |

Treatment used more reported tokens in every matched within-model pair. The extra tokens ranged from 12,278 to 103,930 for Luna and 65,280 to 183,882 for Sol. On the four Luna pairs where both passed, treatment took 7.99 seconds longer and used 37,465 more tokens per attempt on average. Across the programme, reported usage was 2,560,646 tokens and 20 min 56 s of agent time. Billing was unavailable.

Two Sol recovery pairs overshot their 350,000-token estimate by 85,224 and 11,355. The per-arm reservation let both counterparts run after the first arm exceeded its estimate. Both pairs had two conclusive trial grades. The run summaries carry the budget failure status. I resumed the remaining frozen pairs after checking the first overrun and applying the original 4.2 million programme estimate. [Pair reservations and usage](evidence/historical-repeats-2026-12-10/sealed-run-audit.json)

## Next independent validation

This sample shows an improvement in Sol's checksum verification sequence and no increase in detected defects in the suite replay. Luna's extra checks did not cover the losing transfer scenario. The two cases and three repetitions leave broad skill effectiveness and model equivalence unresolved.

Have an independent reviewer settle the recovery contract for a lost reply followed by a matching receipt in the same invocation. For the next validation, select held-out tasks with explicit completion and failure semantics. Freeze the tasks and an independently seeded defect per task before dispatch. Compare delivery, defect detection, supported completion claims and uncached input separately under a balanced schedule. This will test whether Sol's repeated fail-to-pass behavior transfers to new cases and whether Luna's additional checks detect the behavior that matters.
