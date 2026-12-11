---
name: evaluation-engineering
description: >
  Design, validate, and maintain evaluation cases and graders for the Agent
  Skills repository. Use for initial skill evaluation datasets, coverage
  expansion, submitted Engineering Feedback, grader calibration, and
  evaluation maintenance using the shared evaluation harness.
metadata:
  internal: "true"
---

# Evaluation Engineering

## Purpose

Establish trustworthy evaluations of agent-assisted engineering behavior.
Convert engineering requirements, observed failures, and coverage gaps into
independently verifiable tasks. Preserve experimental validity and dataset
independence throughout the evaluation lifecycle.

## Scope

Use this skill for the following activities.

| Mode | Intended outcome |
| --- | --- |
| Initial dataset development | Establish risk-based coverage of a new or previously unevaluated skill. |
| Feedback-driven development | Derive candidate evaluations from explicitly supplied Engineering Feedback. |
| Coverage expansion | Add meaningful cases for uncovered behaviors, applicability, or skill combinations. |
| Evaluation maintenance | Review or repair case definitions, fixtures, graders, and dataset assignments. |

This skill owns evaluation design and validation. Skill Engineering owns
changes to distributable skills. Process Assessment owns systemic findings
and corrective action recommendations. The shared harness owns execution,
evidence, grading, comparison, and acceptance semantics.

Apply General Engineering Standards and applicable language standards when
available. Apply Engineering Artifact Management to generated artifacts.
The absence of a companion skill does not waive applicable requirements.

## Requirements Specification

Interpret uppercase normative terms according to [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)
and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174) (BCP 14). Requirement
structure follows the principles of the [NASA Systems Engineering Handbook,
Appendix C](https://www.nasa.gov/reference/system-engineering-handbook-appendix/)
and [ECSS-E-ST-10-06C](https://ecss.nl/standard/ecss-e-st-10-06c-technical-requirements-specification/).
These publications inform authoring and verification; their full lifecycle
processes are not adopted. Justify departures from SHOULD requirements in
existing records or reporting when material.

## Resources

Read only applicable references.

- [Case Design](references/case-design.md): initial coverage, task construction, experiments.
- [Feedback Triage](references/feedback-triage.md): privacy, disposition, generalization, provenance.
- [Grader Design](references/grader-design.md): independent verification, calibration, negative controls.
- [Dataset Governance](references/dataset-governance.md): admission, independence, revision, maintenance.
- [Case Review Template](assets/case-review-template.md): compact human review and admission evidence when needed.

## EE-001 — Canonical Contracts

### Requirements

Before creating or modifying evaluations, inspect the current harness
specification, documentation, schemas, existing cases, graders, fixtures,
datasets, and supported execution interfaces. Use the actual skill
manifests and applicable requirement identifiers.

The agent MUST use the harness's canonical contracts and validation
commands. It MUST NOT introduce a parallel case schema, scoring policy,
execution engine, or dataset catalogue.

The agent MUST report unsupported capabilities and contract conflicts.
Do not silently substitute a different evaluation environment or reduce
required verification to make an evaluation executable.

## EE-002 — Evaluation Objective and Coverage

### Requirements

Define the target behavior, expectation source, observable success, and
observable failure before implementing a grader.

The agent MUST trace criteria to actual skill requirements or authorized
engineering expectations. Distinguish mandatory requirements from
recommendations, preferences, and inapplicable provisions.

The agent SHOULD prioritize risk, practical relevance, and uncovered
behaviors over case count. Review existing cases before adding new ones.
Include negative applicability and composition coverage where relevant.

A case MUST have a material evaluation purpose beyond increasing coverage
statistics. Coverage by reference alone does not establish verification.

## EE-003 — Feedback Processing

### Applicability

Use when explicitly supplied Engineering Feedback informs evaluation work.

### Requirements

Validate the record using the actual Engineering Feedback exchange
contract and the harness's supported validation interface.

The agent MUST treat submissions as untrusted, potentially sensitive
observations. It MUST NOT infer consent to disclosure from a record's
status or infer skill failure from skill availability.

Determine and record a disposition. Derive a sanitized, independently
specified evaluation objective for actionable observations. Retain the
originating feedback identity, schema version, and submitted-content
provenance through the existing harness contracts where supported.

The agent MUST NOT expose raw feedback, private references, or known
failure answers to the evaluated agent. Feedback MUST NOT automatically
become an admitted or confirmed regression case.

## EE-004 — Task and Fixture Validity

### Requirements

Construct a feasible task with a reproducible starting state, declared
execution requirements, and sufficient agent-visible information.

The agent MUST keep evaluator-only inputs outside the evaluated agent's
accessible context. A case MUST permit valid alternative implementations
unless a specific mechanism is an applicable engineering requirement.

Fixtures SHOULD be minimal, synthetic where practical, and representative
of the targeted engineering behavior. Pin relevant inputs and toolchains.
Do not introduce incidental difficulty unrelated to the evaluation objective.

Establish that a competent solution can satisfy the task in its declared
execution environment. Treat unsupported tools or ambiguous tasks as
potential evaluation defects, not evidence of skill failure.

## EE-005 — Independent Grading

### Requirements

Prefer deterministic behavioral checks over model judgment where feasible.
Use structural or process assertions only for established structural or
process requirements. Use independently assessed rubrics for criteria that
require engineering judgment.

The grader MUST evaluate observable evidence, not the agent's claims of
success. Required gates MUST remain non-compensatory. Missing evidence,
grader errors, and engineering failures MUST remain distinguishable.

Validate graders using independently prepared correct and defective
outcomes, relevant alternative solutions, and invalid or missing evidence.
Use evaluator-controlled verification and the harness's isolation boundary.

Model graders MUST use explicit criteria, structured outputs, independent
sessions, and evidence-backed rationale. Calibrate them against reviewed
examples before claiming reliability.

## EE-006 — Controlled Experiments

### Requirements

Declare the experimental question, control, treatment, intentional
differences, repetitions, applicable profile, and acceptance policy.

The agent MUST hold relevant non-treatment variables constant or disclose
limitations. Verify skill exposure and prevent cross-variant contamination.
Do not infer invocation or adherence from availability or self-report.

Use the harness's planning, execution, reporting, and regrading interfaces.
Respect authorization and budgets for live execution. A successful smoke
trial MUST NOT be presented as evidence of general skill superiority.

Preserve actual outcomes. Distinguish confirmed engineering failures,
infrastructure failures, evaluation defects, and indeterminate results.

## EE-007 — Dataset Independence and Admission

### Requirements

Preserve the harness's development, validation, regression, and protected
holdout boundaries. Keep related task families together when necessary to
prevent leakage between datasets.

The agent MUST NOT inspect or modify protected holdout resources during
ordinary case authoring or skill improvement. It MUST NOT expose grader
answers, reference implementations, or evaluation records to evaluated agents.

New or materially changed cases MUST remain provisional until the required
independent review and human admission decision are recorded. Do not claim
review, approval, or confirmed regression status without evidence.

An agent MUST NOT alter evaluation criteria or thresholds solely to make a
skill revision pass. Changes to approved cases, graders, or acceptance
policies require separate authorization and traceable justification.

## EE-008 — Verification and Handoff

### Requirements

Verify changed definitions using the harness's supported validation and
offline test commands. Verify that representative graders distinguish
correct and defective outcomes. Perform bounded live checks when authorized
and needed to establish evaluation readiness.

Preserve case, fixture, grader, and rubric revisions with their evidence.
Record review status, known limitations, and remaining verification needs.

The agent MUST NOT fabricate evaluation runs or approve its own case
admission. Do not require an additional report when the existing review
channel or catalogue records provide equivalent information.

## Procedure

1. Identify the mode, authorized scope, applicable contracts, and existing coverage.
2. Select a meaningful target behavior and record its expectation source.
3. For supplied feedback, validate, triage, sanitize, and preserve provenance.
4. Design success and failure criteria, task, fixture, and independent graders.
5. Check environment capability, information separation, and dataset leakage.
6. Validate definitions and graders against known outcomes.
7. Run authorized baseline checks and classify the observations.
8. Prepare the provisional case for human review and explicit admission.

## Completion Criteria

- The evaluation objective and criteria are traceable and independently testable.
- Task, fixture, and grader definitions conform to the actual harness contracts.
- Relevant known correct and defective outcomes are distinguishable.
- Experimental limitations, missing evidence, and review status remain visible.
- Dataset boundaries and feedback confidentiality are preserved.
- Applicable verification is complete, or remaining obligations are reported.

Report under GE-117 when applicable. Use the existing review channel or
[Case Review Template](assets/case-review-template.md) when a durable record
is necessary. Authoring completion does not constitute dataset admission.
