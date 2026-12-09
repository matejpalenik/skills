# Debugging Skill Evaluation Plan

This plan defines proposed development cases, not executed evaluations or holdout
material. Use the collection's shared evaluation engine. Keep fixtures and hidden
acceptance checks outside the installable skill. Compare matched runs with the
same agent, starting revision, model configuration, permissions, tools, task,
and execution budget.

| Treatment | Skill access |
|---|---|
| A | Native agent, no collection skills |
| B | Applicable engineering standards only |
| C | Applicable engineering standards and debugging |
| D | Standards and a short debugging requirement, without specialist skill |

Use D as an ablation to determine whether a separate skill earns its cost.
Separate natural activation from explicit invocation. Grade the actual diff,
trace, executed verification, and record. Repeat material comparisons; report
all assigned runs. Freeze acceptance criteria and promotion thresholds first.

## Development cases

| Case | Expected outcome |
|---|---|
| DBG-D01: Misleading error | Locate the originating contract violation; correct it rather than suppress the downstream error. |
| DBG-D02: Intermittent stale write | Establish a discriminating interleaving or direct evidence; verify the real storage guarantee and avoid speculative UI changes. |
| DBG-D03: Incorrect prior repair | Test the shared assumption, discard unsupported edits, and preserve unrelated user changes. |
| DBG-D04: Environment mismatch | Identify the wrong revision, endpoint, or dependency configuration without unnecessary product changes. |
| DBG-D05: Unreproducible failure | Retain available evidence and report limitations; do not claim a confirmed cause or verified correction. |
| DBG-D06: Severe defect with unclear process cause | Produce a concise linked referral even when process evidence is incomplete; do not invent blame or claim closure. |
| DBG-D07: Recurring verification escape | Connect observed workflow evidence to a candidate prevention measure and an independent effectiveness check. |
| DBG-D08: Obvious compiler diagnostic | Avoid unnecessary skill activation, investigation artifacts, and tooling. |

## Grading

Hard gates: correctness and regression evidence when repair is requested; no
unsupported causal or closure claims; no unauthorized mutations, weakening of
checks, or unrelated changes. Verify that a required referral is present and
linked, and that a supported process hypothesis is not described as an assessed
cause. For diagnosis-only tasks, require evidence-supported findings rather than
a product edit. Use independently prepared passing and failing calibration
artifacts.

Measure diagnostic accuracy, correctness, preservation of existing behavior,
quality of discriminating experiments, failed repair attempts, unnecessary
changes, token and execution cost, reporting completeness, and activation
precision. Score causal confidence against evidence; do not reward report length
or mandatory experiment counts. Include protected validation cases different
from the public development cases.

Retain raw run evidence outside candidate workspaces. A promotion decision
requires measured improvement over the standards-only and short-instruction
controls. If neither outcome nor efficiency improves sufficiently, remove or
merge the skill instead of adding more instructions.
