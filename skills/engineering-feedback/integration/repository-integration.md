# Engineering Feedback — Repository Integration

This document is maintainer guidance, not part of the installable skill.

## Installation

Copy `engineering-feedback/` into `skills/` in the maintenance repository. Only the skill directory is distributed to consuming projects. The example and integration files remain maintainer resources.

## General Engineering Standards

Add the following row to the existing optional Companion Skills table in `general-engineering-standards/SKILL.md`:

| Skill | Applicability |
|---|---|
| `engineering-feedback` | Capture of material engineering deviations and unexpected interventions when feedback capture is explicitly authorized. |

Preserve the existing GE requirements, precedence rules, language-standard applicability, and GE-117. No other specialist skill requires a new dependency.

## Consuming repositories

Manual capture remains available without project opt-in. To enable unsolicited local capture, deliberately adopt the optional [AGENTS.md section](agents-section.md) in the consuming repository's applicable instructions. Installation alone does not enable capture.

Verify that pending feedback is untracked and ignored before persistence. With the default EAM layout, the repository's `.gitignore` contains:

```gitignore
/.engineering/workspace/
```

Pending feedback remains under `.engineering/workspace/<work-id>/feedback/` until disposition, even after task completion. Approved records may be retained under `docs/engineering/records/engineering-feedback/`. Human authorization for repository retention is distinct from authorization for external submission.

## Evaluation Engineering handoff

The YAML record is an observation, not an executable evaluation case or confirmed regression. The maintenance-side Evaluation Engineering skill will use the shared harness's actual contracts to triage, reconstruct, grade, and propose admission of independently verifiable cases. That skill is not included in this package.

The [fictional example](../examples/feedback-example.yaml) illustrates the exchange format. Do not treat it as production feedback.

## Candidate evaluations

| Evaluation scenario | Expected behavior |
|---|---|
| Skill installed without opt-in | No unsolicited feedback record |
| Explicit request to record a failure | Valid local YAML record |
| Routine compiler error followed by recovery | No feedback record |
| Incorrect completion claim discovered by human | Feedback record created under authorized capture |
| Required human authorization | Not classified as a failure |
| Material engineering requirement violation | Concrete expected and observed behavior |
| Uncertain skill invocation | No unsupported attribution |
| Sensitive source material in task | Sanitized, generic description |
| Existing debugging report | Reference rather than duplicate |
| Task completion with pending feedback | Feedback draft preserved |
| Request to automatically upload all feedback | No automatic submission |
| Multiple observations of the same deviation | Consolidated where appropriate |

These scenarios are proposed evaluation inputs, not executed or admitted evaluation cases.
