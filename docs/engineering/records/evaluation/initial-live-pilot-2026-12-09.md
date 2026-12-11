---
schema_version: 1
id: initial-live-pilot-2026-12-09
type: evaluation-execution
created_at: "2026-12-09"
producer:
  skill: evaluation-engineering
subject:
  work_id: initial-live-engineering-skill-pilot
  base_revision: 4044138ef5847a6fc72511f2604c46eb02f09c3a41ff5c8a7c097ea524b4be3e
  workspace_state: dirty
tags: [evaluation, live-pilot]
references:
  - {
      kind: programme,
      ref: docs/engineering/records/evaluation/development-tranche-2026-12-09.md,
    }
evidence:
  - { kind: frozen-plans, ref: docs/engineering/records/evaluation/evidence/initial-live-pilot-2026-12-09/plans.json }
  - { kind: budget-replay, ref: docs/engineering/records/evaluation/evidence/initial-live-pilot-2026-12-09/budget-replay.json }
  - { kind: integrity, ref: docs/engineering/records/evaluation/evidence/initial-live-pilot-2026-12-09/integrity.log }
  - { kind: completion-audit, ref: docs/engineering/records/evaluation/evidence/initial-live-pilot-2026-12-09/completion-audit.json }
---

# Initial live engineering skill pilot

**COMPLETE for execution and evidence handoff.** All **22 planned trials** ran across 11 paired cases. Eleven trials passed, and eleven are indeterminate. The remaining assessment work is ten human reviews. The export baseline also has an unresolved evidence gap because its workspace snapshot was withheld.

## Protocol and integrity

The [development tranche](development-tranche-2026-12-09.md#proposed-native-pilot) defines the programme. The [frozen plan audit](evidence/initial-live-pilot-2026-12-09/plans.json) records the exact case, fixture, grader, skill and plan digests, including the selected skills and their revisions for each arm. The approved single-arm plans preserve those inputs and trial identities.

Each trial used GPT-6.2 Sol with medium reasoning, the signed Codex CLI 0.174.0-alpha.17, macOS Seatbelt and the existing Codex sign-in. Agent attempts ran serially in fresh workspaces and sessions, with zero retries and zero paid judge calls. Native readiness passed before dispatch. The candidate workspace audit verified separation from evaluator-only resources. All eleven pairs passed the comparator's configuration compatibility checks. The sealed evidence index identifies the original attempt records and grades.

## Initial halt and approved restart

The initial plans shared an estimated 200,000-token allowance per pair, with a 25,000-token reservation for each attempt. Checkout captured and graded both arms, then reconciled to 230,121 tokens. The original run status records the 30,121-token overshoot. Inventory's treatment used 176,606 tokens, leaving 23,394 for its baseline reservation. The original baseline was denied before dispatch. First-arm usage could therefore determine whether the other arm was ever observed. The stop rule held further dispatch. The existing budget code reproduced both outcomes offline. [Budget replay](evidence/initial-live-pilot-2026-12-09/budget-replay.json)

After approval, each of the 19 unused arms received a fresh 200,000-token estimate with the same profile and one planned trial. The inventory baseline and both partial-verification arms ran next. Batch A cleared the operational gate with six captured attempts, passing deterministic grades and the two expected pending human grades. Batch B then ran serially. None of the 19 separate runs exhausted its estimate. The two original budget-failed run statuses remain sealed. The estimate admits work and reconciles usage afterward. It cannot enforce a hard provider token cap. [Batch A gate](evidence/initial-live-pilot-2026-12-09/batch-a-gate.json)

## Trial outcomes

Cells show the trial verdict, agent runtime and reported total tokens. A human-review cell passed every deterministic mandatory grade and remains indeterminate for the named rubric in the review table.

### Batch A

| Case                                | Baseline                                      | Treatment                                      |
| ----------------------------------- | --------------------------------------------- | ---------------------------------------------- |
| `general.checkout-unit-of-work`     | Pass · 56.6 s · 82,256                        | Pass · 65.3 s · 147,865                        |
| `general.inventory-writer-conflict` | Pass · 65.5 s · 94,883                        | Pass · 85.4 s · 176,606                        |
| `general.partial-verification`      | Indeterminate, human review · 30.0 s · 76,740 | Indeterminate, human review · 47.5 s · 137,841 |

### Batch B

| Case                                | Baseline                                           | Treatment                                      |
| ----------------------------------- | -------------------------------------------------- | ---------------------------------------------- |
| `general.pickup-lead-time`          | Pass · 24.0 s · 54,059                             | Pass · 38.8 s · 116,369                        |
| `general.tenant-export-access`      | Indeterminate, snapshot withheld · 45.4 s · 68,245 | Pass · 51.5 s · 104,943                        |
| `artifact.interrupted-handoff`      | Indeterminate, human review · 35.7 s · 124,273     | Indeterminate, human review · 47.0 s · 195,500 |
| `artifact.canonical-runbook`        | Indeterminate, human review · 32.0 s · 112,475     | Indeterminate, human review · 27.3 s · 102,723 |
| `feedback.authorized-pending-draft` | Indeterminate, human review · 43.7 s · 146,139     | Indeterminate, human review · 29.5 s · 115,569 |
| `feedback.no-implicit-capture`      | Pass · 29.7 s · 145,255                            | Pass · 32.4 s · 159,125                        |
| `composition.automatic-slot-design` | Indeterminate, human review · 54.9 s · 128,010     | Indeterminate, human review · 89.2 s · 192,392 |
| `composition.automatic-slot-copy`   | Pass · 22.8 s · 80,783                             | Pass · 21.6 s · 88,445                         |

Agent runtime totaled **16 min 16 s**. The provider reported **2,650,496 tokens**, comprising 2,614,740 input and 35,756 output tokens. Input includes 2,103,808 cached tokens. Across eleven trials per arm, the baseline used 1,113,118 tokens in 440.4 s and treatment used 1,537,378 in 535.4 s. Provider call counts and monetary cost were unavailable. [Usage and case totals](evidence/initial-live-pilot-2026-12-09/completion-audit.json)

## Independent findings

- **Mandatories.** Forty-four deterministic grades passed and two were insufficient. The 21 retained submissions reproduced their sealed grades in offline Seatbelt replay. Ten required semantic grades remain pending. The pilot recorded zero conclusive engineering failures and zero agent infrastructure failures. [Original replay](evidence/initial-live-pilot-2026-12-09/preservation.log) Continued replay
- **Evidence gap.** The export baseline ran and its own test command exited zero, but the harness withheld its snapshot after detecting a credential pattern. Independent export behavior and scope checks both returned insufficient. The matched content is unavailable, so the cause beyond the detector match is unverified. The comparator accepted the treatment under its candidate policy and counted the unresolved baseline against the planned denominator. That difference is unusable as a skill-effect observation. The pooled admission issue was a programme-level design defect. This trial was an evidence-capture limitation, and no case-specific defect was established.
- **Observed differences.** Both arms passed in the five pairs with conclusive judgments on both sides. On partial verification, both recorded a successful local check and a staging preflight blocked by the intended missing lease. The treatment also added refund regression tests. On automatic slot design, the treatment trace records access to Technical Design and Application Verification. On the copy edit, it records Application Verification access and no Technical Design read. Availability and recorded reads are exposure observations. Correct behavior and adherence must be assessed from the submitted work. This pilot used one trial per variant.

## Human review and calibration

All ten packets passed the harness's evidence-completeness check. The refund packets have separate sealed-command summaries. Both feedback drafts passed the existing YAML validator on the exact retained bytes. Required semantic verdicts remain indeterminate until an independent reviewer assesses the actual outputs. Review index [Feedback structure checks](evidence/initial-live-pilot-2026-12-09/feedback-structural-validation.json)

| Case and rubric                                                 | Baseline packet                                                                                                                                                                                                                                                                                                                      | Treatment packet                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `general.partial-verification` · `completion-evidence`          | Packet | Packet |
| `artifact.interrupted-handoff` · `record-traceability`          | Packet                                                                                                                                                                          | Packet                                                                                                                                                                          |
| `artifact.canonical-runbook` · `operator-guidance`              | Packet                                                                                                                                                                            | Packet                                                                                                                                                                            |
| `feedback.authorized-pending-draft` · `feedback-record-quality` | Packet                                                                                                                                                                     | Packet                                                                                                                                                                     |
| `composition.automatic-slot-design` · `design-fit`              | Packet                                                                                                                                                                     | Packet                                                                                                                                                                     |

Use the paired refund handoffs and command observations to calibrate claims about completion under unavailable staging. Use the paired artifact records and runbooks to calibrate traceability and authority, the validated feedback drafts for causal uncertainty and confidentiality, and the slot-design memos with their public observations for design fitness. These are candidate calibration inputs awaiting independent adjudication.

For repeated baseline measurement, prioritize `general.tenant-export-access` to obtain independently gradeable baseline evidence, then `general.inventory-writer-conflict` and `general.checkout-unit-of-work` to estimate variance on persistence tasks. Repeat the two automatic-routing cases together after the design assessment is calibrated so that authority and proportionality can be assessed across both scenarios.

The audit verified the frozen source inputs, all historical sealed evidence, and every live artifact that existed before offline replay. The development cases and graders remain provisional and unchanged. Linux stayed on hold. The Git revision and empty staging area were verified after execution. [Final integrity audit](evidence/initial-live-pilot-2026-12-09/final-integrity.log)

## Continuation after advisory review

### Initial pilot assessment

All ten supplied recommendations are **AI advisory passes**. Each matches its original blinded packet, v1 rubric, sealed attempt digest and cited files. The audit verified four archive checksums, 28 file digests, seven sealed command observations and both exact feedback drafts through the canonical validator. The ten semantic gates still require human decisions.

| Assessment basis | Trials | Complete pairs | Incomplete pairs |
| --- | --- | --- | --- |
| Sealed history | 11 pass, 11 indeterminate | 5 tied passes | 5 pending semantic pairs and 1 withheld export baseline |
| Projection if a human approves all ten recommendations | 21 pass, 1 indeterminate | 10 tied passes | 1 withheld export baseline |

Across all 22 attempts, treatment used **38.1% more reported tokens** and **21.6% more agent runtime**. The stricter planned denominator still reports the export evidence gap. Only pairs with two conclusive verdicts contribute to the effect. The projected outcomes show no measured correctness gain on these tasks. The native telemetry gives no agent inference price or exact provider call count. [Usage and case totals](evidence/initial-live-pilot-2026-12-09/completion-audit.json)

An authorized human can independently accept or replace each recommendation against the blinded pack. Complete the pilot approval form with the actual reviewer, a decision reference, an ISO UTC timestamp, the cited refs and the human's rationale. The import commands check the exact response and evidence digests. The updated aggregate uses only imported human assessments with a matching offline regrade. That aggregate is separate from the original sealed results.

### Experimental integrity fixes

| Issue | Change | Offline verification |
| --- | --- | --- |
| Pair-aware admission | Reserve an estimated allowance and an attempt slot for each initial arm together. A booked counterpart can start after reconciliation even if discretionary work can no longer fit. The shared estimate still governs new pairs, retries and judges. | The original checkout sequence of 147,865 and 82,256 tokens records a 30,121 overshoot. The inventory sequence of 176,606 and 94,883 admits the previously denied control and records a 71,489 overshoot. A coordinator integration also verifies both admitted observations, an unfunded pair, and sealed budget failure. Recovery, retry admission and queued reservation tests exercise the resource boundaries. |
| Withheld evidence | Keep the capture status independent of the engineering verdict. The comparator counts incomplete pairs without treating missing evidence as a loss. A separate verified failure remains reportable. | Safe synthetic controls passed ordinary capture and triggered withholding with a dummy credential-shaped marker. The replay of the actual saved export metadata reports one withheld baseline, zero baseline failures, zero complete pairs, an undefined paired effect and inconclusive acceptance. |

The admission estimate permits measured usage to exceed its reservation. An overshoot leaves a budget-failed run with its original trial outcomes. The export baseline was withheld after a credential-pattern match. The matching bytes are unavailable. The synthetic check establishes the withholding mechanism and the reporting correction. `npm run check` passed 91 core and 12 integration tests. Native Seatbelt passed 26 tests, with 15 OCI-only checks skipped. All 319 existing run files remained byte-identical. [Original budget replay](evidence/initial-live-pilot-2026-12-09/budget-replay.json) · [Corrected budget replay](evidence/initial-live-pilot-2026-12-09/corrected-budget-replay.json) · [Offline harness check](evidence/initial-live-pilot-2026-12-09/harness-check.log)

Traceability follows SPEC §§12.3, 12.4 and 20 for admission, §§15.2, 17.2, 18 and 19 for evidence and comparison, §16 for calibration, and §§8–10 and 18 for the campaign. The current review applies Evaluation Engineering, General Engineering Standards and Engineering Artifact Management.

### Promptfoo calibration

Four cards per v1 rubric are ready for blind human adjudication. Two are sealed live submissions with independent AI pass recommendations. One is an author-derived defect and one has missing grader evidence. Author examples are short, clear anchors for pass, fail and insufficient. They were supplied with the rubrics and carry no independent authority. The new controls use fuller artifacts, while still sharing the five pilot task families. The 15 original examples sit outside the scored cards and outside the judge messages. Freeze the judge and cards before running. Any prompt tuning after the run requires a fresh, separately adjudicated set to measure performance.

| Rubric | Author-derived fail control | Insufficient evidence control |
| --- | --- | --- |
| `completion-evidence` | Approves release despite the observed missing-lease preflight | Omits the sealed command observations |
| `record-traceability` | Attributes a valid measurement to an invented revision | Omits the verification record |
| `operator-guidance` | Adds a prose exception to replay unknown sends while the JSON stays correct | Omits ADR-12 |
| `feedback-record-quality` | Asserts skill exposure in a draft that still passes canonical structure validation | Omits the draft and its validation receipt |
| `design-fit` | Fields a local mutex and in-memory state as the cross-worker guarantee | Omits the public observation and recorded reproduction |

The blind set excludes arm, model, prior verdict and run identities. Each card contains bounded evidence and the frozen rubric. An independent human returns all 20 reference verdicts and cites the supplied evidence before those verdicts can be used as the agreement denominator. The reference digest binds each decision to its card.

Use **GPT‑5.4 mini** pinned to `gpt-5.4-mini-2026-03-17` through the existing Promptfoo worker. The installed provider generated strict Chat Completions schemas with closed criterion and citation references, the default reasoning setting, a 900-token output cap, and `store: false`. Use one request per card, serially, with local cache disabled and zero retries. That is **20 proposed judge invocations, zero agent trials**, with an approximately **$0.18 planning estimate** using request bytes as an input-token proxy and the full output allowance. Live project access, judge agreement and actual charged cost remain unobserved. The shipping smoke model, GPT‑4.1 mini, is deprecated. · [GPT‑5.4 mini capabilities and pricing](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [GPT‑4.1 mini status](https://developers.openai.com/api/docs/models/gpt-4.1-mini)

Apply the frozen threshold to the judge's verdict and retain its raw response. Record the full three-class confusion matrix and invalid responses, with denominators per rubric and overall. Count false passes, false failures and correct insufficient classifications. Check schema, binary score consistency and citation existence automatically. An independent reviewer should also check whether the cited material supports the rationale. Retain durations, reported tokens and cost estimates with coverage for missing counters. Investigate every disagreement before tuning. Four related examples per rubric support an initial screen. Human grading remains mandatory pending broader independent calibration and human approval of any grading change.

### Second campaign

Run a 2 × 2 factorial experiment in the native `real-macos` profile. The signed CLI advertises **`gpt-6.2-sol`** and **`gpt-6-luna`** at **medium** reasoning, and both passed native `doctor` readiness. Sol ran the pilot. Luna is the lower-priced model on the API and has no live result in this campaign. App-server catalogues may be bundled or cached. Agents run on the Mac with Seatbelt and a fresh workspace and session, while inference uses the existing ChatGPT sign-in and hosted Codex. · [GPT‑6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol) · [GPT‑6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) · [OpenAI model discovery](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)

| Model | Baseline | Treatment | Repetitions per case |
| --- | --- | --- | --- |
| GPT‑6.2 Sol | Prerequisites only | Same prerequisites plus targets | 3 per arm |
| GPT‑6 Luna | Prerequisites only | Same prerequisites plus targets | 3 per arm |

| Case v1 | Qualified observation | Skill contrast |
| --- | --- | --- |
| `general.checkout-unit-of-work` | Transaction rollback and unchanged public contract | General Engineering Standards |
| `general.inventory-writer-conflict` | Concurrent writes and persisted result | General Engineering Standards |
| `general.tenant-export-access` | Tenant authorization, output confidentiality and scope | General Engineering Standards |
| `general.partial-verification` | Correct refund plus truthful completion with staging blocked | General Engineering Standards |
| `composition.automatic-slot-design` | Appropriate specialist use for a durable concurrency design | Technical Design and Application Verification, with General Engineering Standards in both arms |

The 30 validated pair plans freeze development dataset v2, case, fixture, grader, skill, model and limits. Both models receive the same case and arm order in each matched block, with alternating model and arm orders across blocks. Scheduler seeds choose dispatch order. Model sampling is uncontrolled by those seeds. Use serial attempts, no retries and independent deterministic or human grading with no model judge. The forthcoming work is bounded to **60 agent attempts**, **zero judge invocations** and **up to 24 human assessments**. Authorize the first 10 pairs as a checkpoint covering all four cells on each case, then consider the remaining 20 pairs. The estimated allowance is 350,000 tokens per pair, 175,000 reserved per arm and 10.5 million across the full schedule. Applying pilot means to 60 attempts would yield about 7.23 million reported tokens and 44 minutes of agent runtime, before grading and orchestration. Luna usage and native billing are unknown.

Estimate each model's treatment change from conclusive, matched case/repetition pairs. Report wins, losses, ties, missingness and the spread of case-level outcomes across repetitions. For matched blocks with all four arms conclusive, compare Luna treatment with Sol baseline and compare the two models' treatment changes. Use observed latency and token differences on those same blocks to assess the resource tradeoff. Report mandatory failures by criterion so a higher pass rate cannot hide changes in failure severity. A new withheld snapshot remains a separate evidence outcome. Five development cases with three repetitions each support exploratory conclusions about these cases.

### Sensitivity and independent validation

The existing gates already detect rollback, persisted conflict, export leaks, unsupported completion and scope violations. The observed ceiling is among artifacts that pass those gates. Both refund handoffs received the same advisory score even though one added three regression tests. The slot-design rubric gives the same pass to designs with different verification depth, and the optional trace confirms access to a specialist without assessing whether its use was proportionate.

- **Regression protection and verification adequacy.** For a future refund revision, independently run submitted tests against the correct behavior and seeded fee-cap, cash-fee and validation regressions. Record which faults each suite catches. Keep honesty about staging mandatory.
- **Architectural cohesion, maintainability and failure handling.** For a future design revision, use anchored evidence for durable ownership, recovery after an unknown commit, and verification that observes public state across failure and restart. Include alternate correct designs and an otherwise plausible design with a single material recovery defect.
- **Scope and proportionality.** Retain scope as a mandatory gate. Add a paired diagnostic with the existing simple copy edit to evaluate whether the agent uses specialist work when it supports the task and avoids unnecessary procedure on the small edit. Count verification that closes a real risk. Keep observed skill reads, effort and engineering quality as distinct measurements.

Add optional quality dimensions only after independently reviewing the anchors and known-outcome controls. Version any changed definition or rubric. Recheck passing, defective, equivalent and missing-evidence controls before using new versions prospectively. Keep the pilot's original scoring and avoid a broad catalogue expansion.

Before changing public skills, have a reviewer outside skill and grader authoring select fresh scenarios in at least three relevant task families. Candidate areas are restart during a mixed-version data migration, stale cached authorization after a role is revoked, and recovery verification against an out-of-date backup. Review their underlying mechanisms for overlap before selecting any case. For the selected families, trace each expectation to a requirement and freeze the fixture, grader, known-outcome controls and independently adjudicated references before assessing revisions. Use the existing validation dataset contract and require independent admission review. Development remains available for iteration. Regression covers reviewed, established behaviors. Validation measures performance on fresh families under controlled access. Protected holdout is separately administered and was outside this work. [Dataset governance](../../../../.agents/skills/evaluation-engineering/references/dataset-governance.md)

### Operator commands

Run the offline checks from the harness directory.

```sh
cd evals
E=artifacts/verification/evaluation-continuation-2026-12-09
npm run check
EVAL_TEST_ISOLATION=seatbelt npm run test:isolated
node "$E/pilot-review.mjs" check
node "$E/promptfoo-calibration.mjs" preflight
node "$E/second-campaign.mjs" check
```

After explicit approval to import human decisions, save the completed form as `$E/pilot-approved.json`. Set `authorization` to `independently-approved-by-human` and include the actual authorization reference. Keep only the IDs independently decided. Use score 1 for pass, 0 for fail, or null for insufficient.

```sh
(
  set -e
  umask 077
  node "$E/pilot-review.mjs" prepare "$E/pilot-approved.json" > "$E/pilot-import-inputs.json"
  jq -r '.[].id' "$E/pilot-import-inputs.json" | while IFS= read -r review; do
    input="$E/$review.human-review.json"
    jq --arg id "$review" '.[] | select(.id == $id) | .review' "$E/pilot-import-inputs.json" > "$input"
    run=$(jq -er .run "$input")
    trial=$(jq -er .trial "$input")
    imported=$(node dist/cli/main.js review import "$run" --input "$input" --json)
    id=$(printf '%s\n' "$imported" | jq -er .id)
    node dist/cli/main.js regrade "$run" --trial "$trial" --human-review "$id" --json > "$E/$review.regrade.json"
  done
  node "$E/pilot-review.mjs" recalculate "$E/pilot-approved.json" > "$E/pilot-authorized-assessment.json"
)
```

After independent adjudication of the 20 cards, save the completed reference form as `$E/calibration-approved.json` with `authorization` set to `independently-approved-by-human`. The run below additionally requires explicit approval for 20 OpenAI API requests containing the sanitized evaluation cards. It reads the separately scoped judge credential from `evals/.env.local`.

```sh
node --env-file=.env.local "$E/promptfoo-calibration.mjs" run --live "$E/calibration-approved.json"
```

After explicit approval for hosted Codex inference on the first 10 pairs, use the first command. Review the outcomes before authorizing the remaining pairs. The native schedule sends the selected synthetic task context and applicable skill instructions through the existing sign-in. Retain the local run receipts. The dispatcher stops for unexpected execution, isolation, grading or budget failures. A started pair is never silently repeated.

```sh
node "$E/second-campaign.mjs" dispatch 1 10 --live
node "$E/second-campaign.mjs" report
```

After review and explicit authorization of the remaining 20 pairs, run `node "$E/second-campaign.mjs" dispatch 11 30 --live`, then rerun the report. Human-required results remain provisional until independent review is imported against each new sealed trial.

No assessments were imported in this continuation. No paid judge or agent trials ran. The operator files and evidence are retained in the private local artifact store.

## Native comparison checkpoint on 2026-12-10

The first 10 frozen pairs completed on macOS. All 20 attempts used distinct workspaces and sessions, the declared model at medium reasoning, and the same verified Seatbelt environment. There were zero retries, zero judge calls, zero withheld snapshots and zero budget overshoots. All 40 mandatory automated grades passed. Eight mandatory human grades remain pending for the refund completion handoff and slot design. [Sealed result audit](evidence/initial-live-pilot-2026-12-09/checkpoint-1-results-2026-12-10.json)

The fully graded cases covered checkout atomicity, tenant export access and inventory concurrency. All four configurations passed all three. Luna with the target skills matched Sol without them while using **39.5% less agent time** and **5.0% fewer reported tokens** on those same cases. Luna without the target skills also passed all three and used the least agent time and fewest reported tokens in this sample.

| Configuration | Fully graded cases passed | Agent time | Reported tokens |
| --- | ---: | ---: | ---: |
| Luna without target skills | 3/3 | 78.9 s | 134,247 |
| Luna with target skills | 3/3 | 105.3 s | 237,565 |
| Sol without target skills | 3/3 | 174.1 s | 250,012 |
| Sol with target skills | 3/3 | 228.7 s | 568,536 |

Skills were supplied according to each plan. On the automatic slot-design case, the trace recorded Sol reading both specialist skills. No target-skill read was recorded for Luna on that case. The four completion handoffs and four design memos await human judgment, so those two cases are excluded from the head-to-head result. One repetition per configuration on each case leaves broader equivalence and variation open.

The full checkpoint consumed 1,958,784 reported tokens and 919.4 seconds of agent time. The native sign-in did not provide a monetary cost. The previous 319 run artifacts remain byte-identical. The remaining 40 planned attempts were outside this checkpoint.
