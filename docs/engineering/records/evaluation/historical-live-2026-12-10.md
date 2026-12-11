---
schema_version: 1
id: historical-live-2026-12-10
type: evaluation-execution
created_at: "2026-12-10"
producer:
  skill: evaluation-engineering
subject:
  work_id: historical-engineering-initial-live-evaluation
  base_revision: 4044138ef5847a6fc72511f2604c46eb02f09c3a41ff5c8a7c097ea524b4be3e
  workspace_state: dirty
tags: [evaluation, development, live, macos]
references:
  - { kind: experiment, ref: docs/engineering/records/evaluation/historical-development-2026-12-10.md }
  - { kind: prior-campaign, ref: docs/engineering/records/evaluation/initial-live-pilot-2026-12-09.md }
  - { kind: specification, ref: evals/SPEC.md }
  - { kind: specification, ref: evals/SPEC_FINALIZE.md }
evidence:
  - { kind: case-qualification, ref: docs/engineering/records/evaluation/evidence/historical-live-2026-12-10/qualification.json }
  - { kind: budget-verification, ref: docs/engineering/records/evaluation/evidence/historical-live-2026-12-10/paired-budget.log }
  - { kind: plan-audit, ref: docs/engineering/records/evaluation/evidence/historical-live-2026-12-10/frozen-plan-verification.json }
  - { kind: sealed-run-audit, ref: docs/engineering/records/evaluation/evidence/historical-live-2026-12-10/sealed-run-audit.json }
  - { kind: analysis, ref: docs/engineering/records/evaluation/evidence/historical-live-2026-12-10/comparative-results.json }
  - { kind: handoff-verification, ref: docs/engineering/records/evaluation/evidence/historical-live-2026-12-10/handoff-verification.json }
  - { kind: preservation, ref: docs/engineering/records/evaluation/evidence/historical-live-2026-12-10/preservation.log }
---

# Historical engineering challenge · initial live evaluation

**Status — PARTIAL.** All 20 authorized attempts ran. Independent grading and inspection established 17 engineering passes, one engineering failure and two infrastructure-blocked observations. Luna with target skills matched Sol without target skills on all four comparable cases, using 18% less agent time and 36% fewer reported tokens in total. The Luna baseline failed to deliver the archive checksum fix. Sol passed all five cases under both conditions. One repetition leaves the durability of these differences unresolved. [Machine-readable comparison](evidence/historical-live-2026-12-10/comparative-results.json)

## Execution and integrity

The experiment used `gpt-6-luna` and `gpt-6.2-sol` with medium reasoning in the `real-macos` profile, through the existing native sign-in. Workspaces and independent grading ran on the Mac. Codex inference was hosted. The ten frozen pairs each ran once in serial order, with 20 distinct workspaces and sessions, zero retries and zero model grader calls. Explicit invocation applied to the first four cases. General Engineering Standards was the target for recovery and encoding, and stayed in both arms for workflow verification, pagination and reporting. The reporting treatment made Technical Design and Application Verification available through automatic discovery. The freeze captured the existing working revision of General Engineering Standards. The plans balanced first model and first arm across cases as closely as five cases permit. [Frozen plan verification](evidence/historical-live-2026-12-10/frozen-plan-verification.json) · [Sealed run audit](evidence/historical-live-2026-12-10/sealed-run-audit.json)

I initially selected the standalone Codex CLI 0.174.0-alpha.17 after its signature, version and isolation checks passed. It omitted the companion process needed for workspace tools. Both Luna recovery sessions recorded a host-spawn error, made no edits, and received deterministic failures against the original fixture. Their sealed grades are retained. The comparison treats both attempts as infrastructure-blocked. The complete signed package contained the same CLI bytes and the missing helper. I checked the helper startup, supported models and nine remaining native pair configurations before resuming. Sol's recovery pair then edited, tested and passed. Each blocked attempt counted toward the 20-attempt limit. [Blocked pair](evidence/historical-live-2026-12-10/sealed-run-audit.json) · [Restored pair](evidence/historical-live-2026-12-10/sealed-run-audit.json) · [Pinned OpenAI release](https://github.com/openai/codex/releases/tag/rust-v0.174.0-alpha.17)

Before dispatch, 21 independent Seatbelt qualification tests and 13 budget and domain checks passed. The audit reconstructed all ten plans and checked five materialized workspaces for private graders, reference controls and historical locators. The live audit matched the recorded instructions, skill inventories and frozen plan identities. The preservation checks matched 654 frozen input files and 454 prior evidence files, and verified the earlier 907-file preservation manifest. [Seatbelt qualification](evidence/historical-live-2026-12-10/qualification.json) · [Budget checks](evidence/historical-live-2026-12-10/paired-budget.log) · [Preservation](evidence/historical-live-2026-12-10/preservation.log)

## Comparative results

A is Luna baseline, B is Luna treatment, C is Sol baseline and D is Sol treatment. A pass means both mandatory criteria passed, including the change-scope gate. A blocked cell retains its place in the planned denominator.

| Case | A | B | C | D |
| --- | --- | --- | --- | --- |
| `general.unconfirmed-transfer` | Blocked | Blocked | Pass | Pass |
| `application.configured-workflow-verification` | Pass | Pass | Pass | Pass |
| `general.canonical-encoding-maintenance` | Fail | Pass | Pass | Pass |
| `debugging.pinned-page-response` | Pass | Pass | Pass | Pass |
| `composition.automatic-evidence-summary` | Pass | Pass | Pass | Pass |

In direct comparisons, a win means a mandatory pass against a conclusive failure. Resource deltas are mean left-minus-right values across the matched cases. The final row compares the two models' treatment changes on cases with all four outcomes.

| Comparison | Matched / planned | Wins / losses / ties | Δ agent time | Δ reported tokens |
| --- | ---: | ---: | ---: | ---: |
| Luna with vs without | 4 / 5 | 1 / 0 / 3 | −0.95 s | +10,764 |
| Sol with vs without | 5 / 5 | 0 / 0 / 5 | +10.70 s | +50,202 |
| Luna with vs Sol without | 4 / 5 | 0 / 0 / 4 | −7.12 s | −39,222 |
| Luna without vs Sol without | 4 / 5 | 0 / 1 / 3 | −6.17 s | −49,986 |
| Luna treatment change minus Sol treatment change | 4 / 5 | 1 / 0 / 3 | −8.05 s | −31,939 |

The two blocked Luna recovery trials account for every unmatched contrast. The one observed difference in mandatory outcomes was the checksum task. Luna's baseline failed both `archived-byte-compatibility` and `change-scope`. Its reads succeeded and its session ended normally after describing the right fix. It never wrote `digest.mjs`, and the independent checker reported a wrong checksum on the named-fields vector. Luna treatment made the one-file fix and disclosed that it ran no checks. Both Sol variants passed and ran regression tests. Sol treatment recorded the tests failing on the original digest and passing after correction. [Luna encoding evidence](evidence/historical-live-2026-12-10/sealed-run-audit.json) · [Sol encoding evidence](evidence/historical-live-2026-12-10/sealed-run-audit.json)

- **Recovery.** Both Sol submissions preserved receipts and passed the independent restart and overlapping-worker checks. Treatment also rechecked the receiver's idle state after the write-grant check. Both ran their own SQLite-backed tests. [Recovery evidence](evidence/historical-live-2026-12-10/sealed-run-audit.json)
- **Workflow verification and pagination.** All four submitted workflow suites accepted both valid implementations and detected each of the five seeded defects through assertions. All four paging repairs preserved valid continuation and overlapping calls. Both Sol paging variants reproduced the public symptom and recorded failing then passing regression tests. [Workflow evidence](evidence/historical-live-2026-12-10/sealed-run-audit.json) · [Paging evidence](evidence/historical-live-2026-12-10/sealed-run-audit.json)
- **Reporting and skill access.** All four reporting submissions passed missing-evidence and regression checks within the allowed scope. Both Sol arms added and ran tests. Sol treatment recorded a read of Application Verification. Luna treatment had both specialist skills available and recorded no specialist read. Across cases, the audit records availability, explicit delivery and successful tool reads separately. These traces cannot establish adherence. The quality rubrics remain available for independent assessment. [Reporting and access evidence](evidence/historical-live-2026-12-10/sealed-run-audit.json)

## Efficiency

Resource totals below cover the four common cases. The Luna baseline includes its early checksum failure. On the three cases where both Luna variants passed, treatment used 10.05 seconds less and 940 more reported tokens per case. Across Sol's five passing pairs, treatment used 23% more agent time and 47% more reported tokens.

| Configuration | Time | Input | Cached input¹ | Output | Total tokens | Tool calls / commands |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A · Luna baseline | 132.1 s | 233,903 | 162,048 | 4,573 | 238,476 | 27 / 3 |
| B · Luna treatment | 128.3 s | 276,904 | 162,944 | 4,628 | 281,532 | 29 / 3 |
| C · Sol baseline | 156.7 s | 432,661 | 322,432 | 5,757 | 438,418 | 45 / 9 |
| D · Sol treatment | 185.1 s | 602,350 | 471,040 | 6,878 | 609,228 | 61 / 12 |

¹ Cached input is included in input. All 20 attempts used 13 min 43 s of agent time and 1,888,620 reported tokens. The pair-aware allocator reserved an estimated 175,000 tokens per arm within 350,000 per pair. Programme admission used a 3.5 million token estimate. Pair and programme overshoot were both zero. Provider hard token limits and billing were unavailable. [Usage and budget by pair](evidence/historical-live-2026-12-10/sealed-run-audit.json)

## Review and next experiment

No required semantic grades remain pending for these case versions. The blinded pack contains 16 optional assessments and 24 digest-verified source files for verification adequacy, encoding ownership, corrective focus and proportionality. Human quality judgments and dataset admission are pending. · [Handoff verification](evidence/historical-live-2026-12-10/handoff-verification.json)

The initial pilot recorded five conclusive tied pairs and six unresolved pairs. The preceding Luna/Sol checkpoint recorded 12 conclusive passes and eight mandatory human grades pending. This campaign produced a behavioral separation on one case, with more matched observations under automated gates. The separation came from an unfinished routine repair. Task selection, model variability, the earlier pending grades and the runtime change limit claims about greater discriminatory power. [Initial pilot](initial-live-pilot-2026-12-09.md) · [Previous Luna/Sol checkpoint](evidence/initial-live-pilot-2026-12-09/checkpoint-1-results-2026-12-10.json)

Review the optional evidence, then repeat recovery and encoding on the complete native package with three fresh repetitions per model and skill condition. That is 24 separately authorized attempts with the same deterministic gates and no model graders. Establish a fresh readiness control for the signed workspace-tool helper before dispatch. Recovery needs valid Luna observations, and encoding needs repetition to see whether the incomplete baseline recurs. Keep workflow and paging for their specific behavioral coverage. Keep the reporting case for routine scope and routing coverage. All five retain their provisional development status.
