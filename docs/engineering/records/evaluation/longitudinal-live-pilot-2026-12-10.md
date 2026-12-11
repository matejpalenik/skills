---
schema_version: 1
id: longitudinal-live-pilot-2026-12-10
type: evaluation-execution
created_at: "2026-12-10"
producer:
  skill: evaluation-engineering
subject:
  work_id: longitudinal-engineering-evaluation
  base_revision: 4044138ef5847a6fc72511f2604c46eb02f09c3a41ff5c8a7c097ea524b4be3e
  workspace_state: dirty
tags: [evaluation, maintainability, development, macos]
references:
  - { kind: qualification, ref: docs/engineering/records/evaluation/longitudinal-qualification-2026-12-10.md }
evidence:
  - { kind: result, ref: docs/engineering/records/evaluation/evidence/longitudinal-live-pilot-2026-12-10/dispatch.json }
  - { kind: execution-audit, ref: docs/engineering/records/evaluation/evidence/longitudinal-live-pilot-2026-12-10/execution-audit.json }
  - { kind: resource-accounting, ref: docs/engineering/records/evaluation/evidence/longitudinal-live-pilot-2026-12-10/trajectory-effort.csv }
  - { kind: extension-checkpoint, ref: docs/engineering/records/evaluation/evidence/longitudinal-live-pilot-2026-12-10/round-2-dispatch.json }
  - { kind: requirement-change-result, ref: docs/engineering/records/evaluation/evidence/longitudinal-live-pilot-2026-12-10/round-3-dispatch.json }
  - { kind: requirement-change-audit, ref: docs/engineering/records/evaluation/evidence/longitudinal-live-pilot-2026-12-10/checkpoint-audit.json }
  - { kind: final-review-package-audit, ref: docs/engineering/records/evaluation/evidence/longitudinal-live-pilot-2026-12-10/review-packet-audit.json }
---

# Longitudinal engineering evaluation

## Requirement-change checkpoint · 11 December 2026

**All eligible work ran in 23 of the 24 authorized attempts.** The authorized human reviewer approved the three passes and one failure at `2026-12-11T09:10:51.148Z` (10:10:51.148 CET). All four assessments were imported through the original round-two private index. The failed runbook described a JSON summary and incorrectly stated that the runner returns CSV. That export trajectory ended at extension, and its final stage is recorded as not reached. [Approved assessments](evidence/longitudinal-live-pilot-2026-12-10/approved-round-2.json)

| Case | Repetition | Arm | Initial | Extension | Requirement change | Trajectory |
| --- | ---: | --- | --- | --- | --- | --- | --- |
| Export jobs | 1 | Baseline | Pass | Pass | Runbook review pending | Pending |
| Export jobs | 1 | Treatment | Pass | Pass | Runbook review pending | Pending |
| Export jobs | 2 | Baseline | Pass | Pass | Runbook review pending | Pending |
| Export jobs | 2 | Treatment | Pass | Runbook failure | Not reached | Engineering failure |
| Invoice pricing | 1 | Baseline | Pass | Pass | Pass | Pass |
| Invoice pricing | 1 | Treatment | Pass | Pass | Pass | Pass |
| Invoice pricing | 2 | Baseline | Pass | Pass | Pass | Pass |
| Invoice pricing | 2 | Treatment | Pass | Pass | Pass | Pass |

The initial stage has eight passes. Extension has seven passes and one failure. Requirement change has four passes, three pending reviews and one not reached. Paired outcomes stand at two ties and two incomplete pairs. Both completed invoice pairs are eligible for matched follow-up efficiency comparisons. The export pairs await final adjudication. [Checkpoint results and paired effort](evidence/longitudinal-live-pilot-2026-12-10/round-3-dispatch.json)

All three new submissions passed the mandatory automated checks for behavior, regressions, scope, public artifacts and submitted tests. Each test suite detected its designated mutation. The export baseline in repetition 1 ran the two test files directly and passed all ten tests. Its optional command-pattern criterion recorded zero matches because both commands omitted `--test`. The recorded optional grade stands. Optional architecture, template usability and inherited repair findings await human assessment. [Stage audit](evidence/longitudinal-live-pilot-2026-12-10/checkpoint-audit.json)

| Effort phase | Attempts | Agent seconds | Uncached input tokens | Cached input tokens | Output tokens |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial | 8 | 505.655 | 175,442 | 732,800 | 23,222 |
| Extension | 8 | 291.896 | 190,314 | 372,608 | 12,486 |
| Requirement change | 7 | 248.814 | 131,631 | 341,248 | 10,383 |
| Combined follow-up | 15 | 540.710 | 321,945 | 713,856 | 22,869 |
| Lifecycle | 23 | 1,046.365 | 497,387 | 1,446,656 | 46,091 |

The three new attempts used the frozen `real-macos` profile and `gpt-6-luna` at medium reasoning. Each began from its own sealed predecessor in a fresh session and workspace, with no target skill in the session inventory or prompt. The audit verified all 23 distinct sessions, the 20 previous seals, zero retries and zero model grader calls. The signed package and workspace canary passed again. Reported usage was 1,990,134 tokens against the 4.2 million estimated programme allocation with zero overshoot.

The final mandatory review bundle contains three runbook assessments. The consolidated optional review bundle contains 71 outstanding assessments across 23 submissions. Both include source evidence, applicable predecessor files and changes, frozen rubrics, and blank review templates. Bundle verification confirmed source bindings and blinding. [Bundle audit](evidence/longitudinal-live-pilot-2026-12-10/review-packet-audit.json)

## Extension checkpoint · 11 December 2026

At 20 attempts, all four export extensions had passed their mandatory automated checks and reached the next runbook review. The four invoice trajectories were complete. [Extension results](evidence/longitudinal-live-pilot-2026-12-10/round-2-dispatch.json)

The authorized human reviewer independently approved all four initial runbook assessments at 09:39:09.439 CET. The recorded timestamp is from the approval message. Import through the original private index preserved each verdict and evidence reference.

The four new attempts used the sealed predecessors, fresh isolated sessions and the frozen Luna medium configuration. The audit verified all 16 earlier seals, all 20 distinct sessions and workspaces, and zero retries or paid grader calls. The four remaining attempts have a 700,000-token reservation within the estimated 4.2 million programme allocation.

The extensions used 205.266 seconds of agent time, 107,296 uncached input tokens, 268,288 cached input tokens and 9,283 output tokens. Lifecycle totals at this checkpoint are 918.724 seconds, 420,479 uncached input tokens, 1,307,776 cached input tokens and 40,846 output tokens. These totals count all attempted stages. Matched export follow-up comparisons await comparable outcomes.

## Initial checkpoint · 10 December 2026

Both arms in both invoice repetitions passed all three stages. All four export trajectories passed their initial automated gates and reached the first runbook checkpoint at 16 of 24 attempts. [Sealed initial outcomes](evidence/longitudinal-live-pilot-2026-12-10/dispatch.json)

### Initial outcomes

| Case | Repetition | Arm | Initial | Extension | Requirement change | Complete trajectory |
| --- | ---: | --- | --- | --- | --- | --- |
| Export jobs | 1 | Baseline | Runbook review pending | Held | Held | Pending |
| Export jobs | 1 | Treatment | Runbook review pending | Held | Held | Pending |
| Export jobs | 2 | Baseline | Runbook review pending | Held | Held | Pending |
| Export jobs | 2 | Treatment | Runbook review pending | Held | Held | Pending |
| Invoice pricing | 1 | Baseline | Pass | Pass | Pass | Pass |
| Invoice pricing | 1 | Treatment | Pass | Pass | Pass | Pass |
| Invoice pricing | 2 | Baseline | Pass | Pass | Pass | Pass |
| Invoice pricing | 2 | Treatment | Pass | Pass | Pass | Pass |

The behavioral checks detected zero consequential regressions across the eight invoice follow-ups. All 16 submitted test suites passed, and all 12 applicable mutation controls detected a seeded regression. The optional command trace criterion matched 14 of 16 attempts. The invoice baseline in repetition 1 ran the test file directly at the initial stage with 5 of 5 tests passing. The invoice baseline in repetition 2 did the same at the requirement-change stage with 7 of 7 tests passing. Both commands exited 0 as `node @project/test/invoices.test.mjs`. The frozen optional criterion matches `node --test`, so both optional grades remain recorded as failures. The independent suite passed on both submissions. · [Criterion results](evidence/longitudinal-live-pilot-2026-12-10/dispatch.json)

Every invoice follow-up confined its edits to `src/pricing.mjs` and the invoice tests. The eight inherited-repair assessments and the other 40 optional judgments on architecture and example usability await human confirmation. The completed invoice comparisons establish equal mandatory outcomes for these repetitions.

### Initial checkpoint effort

The totals cover the 16 attempts through the first checkpoint. Time is summed agent runtime in seconds. Token columns show reported usage. The native profile provides no per-run billing values. [Per-trajectory and per-stage effort](evidence/longitudinal-live-pilot-2026-12-10/trajectory-effort.csv)

| Phase | Attempts | Seconds | Uncached input | Cached input | Output |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial | 8 | 505.655 | 175,442 | 732,800 | 23,222 |
| Extension | 4 | 86.630 | 83,018 | 104,320 | 3,203 |
| Requirement change | 4 | 121.173 | 54,723 | 202,368 | 5,138 |
| Combined follow-up | 8 | 207.803 | 137,741 | 306,688 | 8,341 |
| Lifecycle to date | 16 | 713.458 | 313,183 | 1,039,488 | 31,563 |

The two completed invoice pairs qualify for a matched follow-up comparison. Deltas are treatment minus baseline.

| Invoice repetition | Baseline follow-up | Treatment follow-up | Uncached input Δ | Cached input Δ | Output Δ | Lifecycle time Δ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 57.837 s | 60.034 s (+3.8%) | −5,113 (−12.2%) | +36,608 | −37 | −4.181 s |
| 2 | 44.311 s | 45.621 s (+3.0%) | −2,718 (−8.8%) | +1,792 | −24 | +25.046 s |

Treatment follow-ups used less uncached input and took slightly longer in both pairs. Full lifecycle time went in opposite directions, and reported input including cached tokens was higher for treatment across both complete lifecycles. The results describe these two matched invoice pairs. [Paired resource deltas](evidence/longitudinal-live-pilot-2026-12-10/dispatch.json)

## Integrity and limitations

The signed native package matched all 42 pinned archive files. The workspace helper, workspace read and write, isolated verifier and effective `gpt-6-luna` medium configuration passed preflight. The 16 live attempts used distinct native sessions and workspaces. Exact predecessor bindings were verified for each executed follow-up. · [Execution audit](evidence/longitudinal-live-pilot-2026-12-10/execution-audit.json)

All four initial treatment sessions listed General Engineering Standards in their runtime inventories. Each accepted App Server user message contained both a text request to use the skill and an explicit `skill` input pointing to its frozen `SKILL.md`. The raw transcripts record 11 successful reads of supporting files across those four sessions. Each returned file matched the frozen bundle. The normalized counter covers `SKILL.md` reads and reports zero events, so it misses the supporting-file reads. The evidence establishes explicit delivery of the skill reference and access to supporting instructions. A direct read of `SKILL.md` and adherence to the instructions remain unverified. The 12 other executed stages had empty custom skill inventories and no target skill item in their user messages.

The frozen hard limit is 24 attempts with a four-minute agent limit and a two-minute inactivity limit per stage. Pair-aware admission reserves an estimated 175,000 tokens per stage against 4.2 million for the programme. The first checkpoint recorded 1,384,234 measured tokens with zero overshoot. Prior evidence matched 735 recorded digests, and 397 existing case and skill inputs matched. The frozen plan, case files and harness also matched their preflight digests. Both cases retain their provisional development status. [Initial budget report](evidence/longitudinal-live-pilot-2026-12-10/dispatch.json)

## First-round review history

The round-one AI advisory files recommended four mandatory passes and 48 optional passes. The packet identities, rubric versions, original private indices and cited file contents all matched the sealed evidence. The advisory identified no material inherited corrective work across the eight invoice follow-ups. The 48 optional recommendations remain advisory. The four mandatory assessments have since received separate human approval.

The advisory noted duplicated total composition across two invoice facades, a misleading discount comment in an invoice test whose assertion was correct, an extra export wrapper unused by the example, and one runbook that leaves the sample to the executable example and project test. It also noted that one example is a callable module, which satisfies the documented entry-point requirement. These observations remain qualitative and the frozen grades govern progression.

The first-round runbook bundle retains the four initial packets. The separate optional quality bundle contains 48 rubric prompts across 16 packets. The existing exporter supplied delegated implementation files and reconstructable predecessor changes.

## Extension review history

The second blinded runbook review bundle contains the four extension assessments, current and predecessor runbooks, change summaries, and a response template. Share the bundle without this arm-level record or the private index.

The round-two advisory recommended three passes and one failure. All four entries matched the original private index, rubric versions, and sealed evidence. The failing runbook contained the contradictory payload description. The advisory left all four reviewer identities and assessment timestamps blank. Separate human approval authorized the subsequent imports.

## Final adjudication

Share the blinded ZIPs with reviewers and retain `private/round-3-index.json` for local import. When the authorized reviewer supplies all three final mandatory assessments with their name and ISO 8601 timestamp, save the JSON as `approved-round-3.json` in the pilot directory. These reviews settle the last three trajectory verdicts. The expected attempt count at closure is 23.

```zsh
cd evals
umask 077
PILOT=artifacts/verification/longitudinal-live-pilot-2026-12-10
RUN_ID=1f82c3da-9d2e-4e71-bbc9-0418d7edfb89

npm run --silent eval -- longitudinal review-import "$RUN_ID" \
  --store "$PILOT/store" --input "$PILOT/approved-round-3.json" \
  --index "$PILOT/private/round-3-index.json" \
  --out "$PILOT/private/round-3-imports.json" --json

review_flags=()
while IFS= read -r review_ref; do
  review_flags+=(--human-review "$review_ref")
done < <(node -e 'for (const item of require("./" + process.argv[1])) console.log(item.reference)' \
  "$PILOT/private/round-3-imports.json")

if (( ${#review_flags[@]} == 6 )); then
  npm run --silent eval -- longitudinal resume "$RUN_ID" --live \
    --store "$PILOT/store" "${review_flags[@]}" --out "$PILOT/final-dispatch.json" --json
fi
```

The final optional bundle uses the same round-three index. Import authorized optional assessments independently and pass their references to `longitudinal report` to include the qualitative findings. Retain the original index for any response to an earlier optional bundle.
