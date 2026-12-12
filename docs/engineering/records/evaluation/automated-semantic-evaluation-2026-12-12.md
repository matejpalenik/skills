---
schema_version: 1
id: automated-semantic-evaluation-2026-12-12
type: evaluation-qualification
created_at: "2026-12-12"
producer:
  skill: evaluation-engineering
subject:
  work_id: automated-semantic-evaluation
  base_revision: 18f4c3dcb92b0d9efe344ba7b95930332da51d3bc64ce4ea41d9afa6692bb576
  workspace_state: dirty
tags: [evaluation, grading, calibration, longitudinal]
references:
  - { kind: contract, ref: evals/SPEC.md }
  - { kind: procedure, ref: evals/SEMANTIC_EVALUATION.md }
  - { kind: prior_evidence, ref: docs/engineering/records/evaluation/longitudinal-live-pilot-2026-12-10.md }
evidence:
  - { kind: verification, ref: docs/engineering/records/evaluation/evidence/automated-semantic-evaluation-2026-12-12/offline-check.log }
  - { kind: preservation, ref: docs/engineering/records/evaluation/evidence/automated-semantic-evaluation-2026-12-12/historical-replay.json }
---

# Automated semantic evaluation offline qualification

The ordinary and longitudinal coordinators accepted independently qualified
scripted judgments through the new semantic policy. Both trajectories in the
autonomous longitudinal control completed all three stages. The test recorded
six distinct agent workspaces, six agent attempts, 14 judge requests, and a
completed programme seal. No human assessment was imported. Reopening and
resuming the sealed programme reproduced the result without further requests.
[Autonomous execution test](../../../../evals/tests/integration/longitudinal-execution.integration.test.ts)

## Observed verification

| Requirement | Observation |
| --- | --- |
| Frozen input and provenance | The mock transport received one stateless structured Responses request with Sol at `xhigh`. Tests checked blinded task and contract data, known identity and credential echoes, and the binding between each saved response, rubric, prompt and attempt. |
| Invalid or incomplete evidence | Wrong criteria or rubric versions, inconsistent scores, fabricated or repeated citations, missing files, unobserved commands and a mismatched model configuration failed qualification or left the criterion unresolved. |
| Qualification | The proposed suite froze 80 requests across four criterion scopes. Independent code execution distinguished the correct and equivalent implementations from contradictory prose, duplicate ownership and unsupported completion claims. The scripted panel qualified on those controls. A script that always returned pass failed admission. |
| Adjudication and progression | A third judge resolved disagreement when two judgments agreed. Configured policies diverged on a split that included an insufficient vote. Three different verdicts, persistent provider errors and exhausted budgets produced indeterminate trajectories. A mandatory failure stopped progression even when the optional judgment passed. |
| Resource and restart behavior | Request caps and estimated expenditure caps independently denied further calls. Restart reused a saved response, charged an unconfirmed dispatch and used only a remaining retry when the response was missing. The agent ran once per reached stage. |
| Existing isolation and history | All six native longitudinal fixture checks passed. Read-only replay matched the saved 23-attempt historical report by canonical digest, with four passed trajectories, one failure and three pending human reviews. |

`npm run check` passed formatting, lint, type checking, build, schema and
catalogue validation, 93 core tests and 47 integration tests. A targeted
macOS Seatbelt run passed six native tests after the initial workspace sandbox
blocked nested Seatbelt startup. The verification used Node 26.10.0.
[Offline check](evidence/automated-semantic-evaluation-2026-12-12/offline-check.log) ·
[Historical replay](evidence/automated-semantic-evaluation-2026-12-12/historical-replay.json)

## Live status

The Sol request passed the mocked transport test. Scripted responses exercised
all three settings against the proposed controls. Live authorization and
criterion-level judge reliability remain open. The runbook gives the exact
preparation, calibration, execution and recovery commands. Calibration allows
up to 80 requests with a USD 52 estimated admission budget. The subsequent
programme has separate agent and judge limits.
[Semantic evaluation runbook](../../../../evals/SEMANTIC_EVALUATION.md)
