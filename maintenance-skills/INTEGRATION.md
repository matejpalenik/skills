# Maintenance Skills — Repository Integration

## Installation

Merge the `.agents/skills/` directory from this archive into the Agent Skills
maintenance repository. Preserve existing repository-local skills and
unrelated files. This is a package for repository-local use, not public
skill distribution. Do not add the three maintenance skills to the public
`skills/` catalogue or GE companion table. This guide is for the maintainer;
it need not be committed.

The package contains no scripts, runtime dependencies, database, network
service, telemetry, or new evaluation schema. The skills use the current
harness contracts, supported commands, and repository conventions.

Each manifest uses `metadata.internal: "true"`. The Skills CLI supports
this metadata for excluding internal skills from ordinary installation;
verify the actual installed CLI and release configuration. This does not
prevent local discovery by compatible agents and is not a confidentiality
boundary. A public Git repository remains public. Keep holdout material
and restricted feedback in separately controlled storage.

## AGENTS.md Amendment

Merge the following section into the existing root AGENTS.md. Do not
replace existing repository instructions. Reconcile any overlapping skill
selection guidance rather than duplicating it.

```markdown
## Maintenance Skills

Use the repository-local skills under `.agents/skills/` when applicable to
the assigned maintenance activity.

| Skill | Applicability |
| --- | --- |
| `evaluation-engineering` | Initial evaluation datasets, case and grader design, coverage expansion, submitted Engineering Feedback, and evaluation maintenance. |
| `skill-engineering` | Authoring, reviewing, or modifying engineering skills and preparing evidence-backed candidate revisions. |
| `process-assessment` | Material or recurring engineering process deficiencies, corrective action proposals, and effectiveness assessment. |

Load only applicable skills and their relevant resources. Use the actual
shared evaluation harness contracts and supported commands. Public skills
reside under `skills/`; maintenance skills MUST NOT be distributed by default
or exposed to evaluated agents unless explicitly selected in a dedicated
maintenance-skill experiment.

Preserve approved evaluation criteria, dataset independence, and protected
holdout isolation. Do not inspect protected holdouts during ordinary skill
maintenance. Human authorization governs dataset admission, material
changes to evaluation criteria, live execution budgets, and release.
Process only explicitly submitted feedback. Do not initiate background
collection, automatic submission, or publication.
```

## Harness Integration

The harness already has a public skill catalogue and an evaluator-only
resource boundary in its intended architecture. Verify its actual current
implementation rather than assuming discovery behavior from folder naming.

- Configure or verify default evaluation discovery under `skills/`.
- Ensure `.agents/skills/` is excluded from ordinary public experiments,
  including baseline instructions, global discovery, and trial workspaces.
- Enable a separate explicit selection only if evaluating maintenance skills
  in the future. Do not introduce a separate evaluation engine.
- Use the existing Engineering Feedback YAML contract, feedback validation,
  and case provenance support. If the finalization goal has not delivered
  these, report the limitation; do not invent a competing schema.
- Verify public release/install filtering, including any CLI option that
  exposes internal skills. The metadata flag alone is not isolation.

## Recommended First Use

After harness finalization, explicitly invoke `evaluation-engineering` to
review the existing provisional evaluation cases and graders. Establish a
risk-based coverage map, preserve valid cases, correct defects, and propose
initial cases for newly discovered public skills. Do not create a duplicate
suite or fabricate protected holdout data. Keep new cases provisional until
review and explicit admission. Run live evaluations only within approved
budgets.

Then use `skill-engineering` to propose and validate targeted improvements.
Use `process-assessment` when material or recurring evidence warrants a
systemic assessment. Its conclusions remain evidence-bounded, and actions
remain open until effectiveness is verified or residual risk is authorized.

```mermaid
flowchart TD
    F[Voluntarily submitted feedback] --> E[Evaluation Engineering]
    R[Skill requirements and coverage gaps] --> E
    E --> A[Human-reviewed evaluation cases]
    A --> H[Shared evaluation harness]
    H --> P[Process Assessment when warranted]
    H --> S[Skill Engineering]
    P --> S
    P --> O[Other responsible workflows]
    S --> H
    O --> H
    H --> V[Independent review and release decision]
```

## Verification Boundary

Package structure and internal references can be verified without the
maintenance repository. Actual discovery, release filtering, harness
compatibility, and live agent adherence require verification in that
repository. No case definitions, public skill changes, or releases are
included in this package.
