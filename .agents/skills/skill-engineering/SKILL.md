---
name: skill-engineering
description: >
  Author, review, and improve distributable Agent Skills using clear
  engineering requirements, authoritative guidance, controlled evaluation
  evidence, and progressive disclosure. Use when creating or modifying a
  skill, correcting instructions, assessing composition, or preparing a
  candidate skill revision for review and release.
metadata:
  internal: "true"
---

# Skill Engineering

## Purpose

Maintain concise, portable, independently verifiable engineering skills.
Improve their effectiveness through controlled evidence rather than
instruction accumulation or subjective preference.

## Scope

Use this skill when authoring, reviewing, or modifying distributable or
repository-local maintenance skills. It owns skill instruction design,
requirement quality, packaging, composition, and candidate revision review.

Evaluation Engineering owns evaluation design, graders, and dataset
admission. The shared harness owns controlled execution and comparison.
Process Assessment owns systemic findings and corrective action proposals.
Skill Engineering does not grant authorization to change evaluation
criteria, access protected holdouts, or publish releases.

Apply General Engineering Standards, the applicable language standards for
bundled code, and Engineering Artifact Management when available and
applicable. Respect project requirements and established skill conventions.

## Requirements Specification

Interpret uppercase normative terms according to [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119)
and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174) (BCP 14). Requirement
structure follows the principles of the [NASA Systems Engineering Handbook,
Appendix C](https://www.nasa.gov/reference/system-engineering-handbook-appendix/)
and [ECSS-E-ST-10-06C](https://ecss.nl/standard/ecss-e-st-10-06c-technical-requirements-specification/).
These publications inform authoring and verification; their full lifecycle
processes are not adopted. Justify material departures from SHOULD
requirements in the existing engineering record or report.

## Resources

- [Authoring and Review](references/authoring-and-review.md): research, normative rules, composition, and packaging.
- [Evaluation and Release](references/evaluation-and-release.md): change classification, controlled comparisons, regression decisions.
- [Skill Change Review Template](assets/skill-change-review-template.md): compact decision record when needed.

Read only applicable references.

## SE-001 — Engineering Objective and Scope

### Requirements

Before modifying a skill, inspect the current skill, relevant project
requirements, related skills, applicable evaluation evidence, and authorized
scope. Establish the intended behavior and the reason for the change.

The agent MUST distinguish a missing requirement, ambiguous instruction,
incorrect applicability, excessive instruction cost, implementation or
runtime limitation, and evaluation defect when the evidence permits.

The agent MUST NOT attribute every engineering failure to a deficient skill.
An observation without established cause MAY motivate an experiment but
MUST NOT be reported as a confirmed root cause.

Prefer the smallest change that establishes the intended outcome. Preserve
unrelated requirements and user changes. Do not expand a skill into a new
responsibility without a justified and authorized design decision.

## SE-002 — Standards and Evidence

### Requirements

Use primary, authoritative, and applicable engineering guidance when
establishing or materially changing requirements. Verify version, adoption
scope, applicability, and conflicts with existing project decisions.

The agent MUST distinguish adopted normative requirements from advisory
practices and illustrative examples. It MUST NOT claim formal compliance
with an external standard merely because selected practices were adopted.

Prefer widely used, openly accessible specifications and supported tools.
Do not introduce a requirement solely because another organization uses a
particular process or implementation. Explain the engineering purpose of
material new obligations.

## SE-003 — Requirement Quality

### Requirements

Use the repository's existing requirement identifier, heading, terminology,
and reference conventions. Preserve stable identifiers and normative
strength unless the authorized change requires otherwise.

Each normative rule MUST have a defined scope, a clear obligation or
prohibition, and an observable basis for verification. State exceptions and
applicability separately when necessary. Use uppercase BCP 14 terms
consistently. Avoid vague adjectives, compound obligations, circular
requirements, and arbitrary implementation mandates.

The agent MUST NOT silently weaken a requirement, introduce conflicting
obligations, or replace meaningful outcomes with mechanical proxies.
Examples MUST NOT establish hidden additional obligations.

Prefer controlled, direct technical language and outcome-based requirements.
Use concise verification guidance for material guarantees.

## SE-004 — Composition and Responsibility Ownership

### Requirements

Identify which skill owns each requirement. Preserve the governing role of
General Engineering Standards and the applicable language standards.
Specialist and cross-cutting companion skills MUST NOT duplicate or silently
override governing requirements.

A companion skill SHOULD remain independently usable. Reference another
skill only when its responsibility is relevant. Missing optional skills
MUST NOT waive mandatory engineering outcomes.

Maintain optional companion discovery in General Engineering Standards and
repository-local maintenance discovery in the root AGENTS.md as appropriate.
Do not add maintenance-only skills to the public GE companion catalogue.
Resolve real precedence or responsibility conflicts before release.

## SE-005 — Packaging and Context Discipline

### Requirements

Follow the [Agent Skills specification](https://agentskills.io/specification)
and repository conventions. Use a valid SKILL.md manifest with a name that
matches its directory and a description that identifies applicability.

Keep core instructions concise and directly usable. Move detailed guidance,
examples, and optional templates into referenced resources. Load resources
only when applicable. Reference canonical requirements rather than copying
them. Avoid empty directories, unused assets, and redundant reporting.

Public skills reside in the distributable skill catalogue. Repository-local
maintenance skills reside under `.agents/skills/` and MUST be marked
`metadata.internal: "true"`. Verify distribution exclusions using the actual
release and installation tooling. Internal metadata is not a security boundary.

Do not add runtime scripts, dependencies, services, or data collection
without an established requirement. Preserve portable use and authorized
execution boundaries.

## SE-006 — Evaluation-Driven Revision

### Requirements

For material behavioral changes, identify relevant existing evaluations
and obtain a compatible baseline where feasible. When coverage is missing,
use the Evaluation Engineering skill or its established workflow to request
independently reviewed cases.

The agent MUST evaluate candidate changes against criteria fixed before
candidate comparison. Use the actual harness, controlled non-treatment
variables, pinned skill snapshots, appropriate repetitions, and declared
acceptance policy. Evaluate applicability and efficiency when relevant.

The agent MUST NOT weaken graders, change protected holdouts, remove failed
cases, or reinterpret mandatory criteria to make a candidate appear better.
Report evaluation defects separately for authorized repair and independent
review. Use a compatible corrected comparison if grading policy changes.

Purely editorial changes MAY use targeted static and review verification
when there is a defensible basis that behavior is unchanged. Record the
rationale and any unverified behavioral assumptions. Formatting alone does
not establish that a natural-language instruction change is behaviorally
neutral.

## SE-007 — Candidate Assessment and Release

### Requirements

Assess the candidate against the intended improvement, existing required
behaviors, regressions, applicability, composition, and efficiency.
Preserve mandatory gates and report uncertainty, sample sizes, and material
tradeoffs. An unchanged or failed comparison MUST NOT be presented as a
measured improvement.

Verify manifest validity, internal references, requirement identity,
precedence, distribution scope, and affected packaging or installation
contracts. Inspect the final diff and review material changed instructions.

The agent MUST NOT self-authorize dataset admission, release, publication,
or changes to acceptance criteria. Record the actual review and approval
state. Report incomplete verification, unresolved defects, and limitations
under the applicable completion criteria.

## Procedure

1. Establish the skill change objective, scope, and evidence.
2. Inspect applicable requirements, neighboring skills, and authoritative guidance.
3. Identify existing evaluation coverage and the intended comparison.
4. Design and implement the smallest coherent revision.
5. Validate requirements, composition, manifest, and resource references.
6. Execute applicable authorized evaluation and compare compatible evidence.
7. Review regressions, efficiency, limitations, and the final diff.
8. Prepare the candidate for independent review and human approval.

## Completion Criteria

- The changed skill has a defined objective and clear responsibility boundary.
- Requirements are consistent, traceable, and verifiable.
- Skill packaging, applicability, and references are valid.
- Applicable evaluation evidence and limitations are accurately reported.
- Approved evaluation criteria and protected datasets are preserved.
- No unauthorized publication or release has occurred.

Use the existing review or completion report. Use the [Skill Change Review
Template](assets/skill-change-review-template.md) only when equivalent
information is not already retained. Report under GE-117 when applicable.
