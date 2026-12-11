# Dataset Governance

Apply EE-006, EE-007, and EE-008. Use the repository's actual dataset
contracts, review states, and acceptance policy. The categories below
explain intended use rather than prescribe a competing serialization format.

| Dataset | Purpose | Access and admission |
| --- | --- | --- |
| Development | Iterative case, grader, skill, and runtime improvement. | Authors may inspect; new cases remain provisional until reviewed. |
| Validation | Compare changes on tasks not used for direct optimization. | Controlled access; repeated use for tuning compromises independence. |
| Regression | Protect established failures and critical behaviors. | Reviewed, validated cases; traceable requirements or failure provenance. |
| Protected holdout | Infrequent independent assessment of generalization. | Separately controlled resources and authorized evaluation only. |

A case may be useful for several purposes, but its results cannot be
represented as independent if it or a closely related family has informed
optimization. Respect the harness's membership rules and record overlap.

## Leakage and Representativeness

Group closely related tasks by their underlying scenario, fixture,
solution pattern, and failure mechanism. Detect duplicates and near
duplicates where possible before dataset assignment. Cosmetic changes,
renaming entities, and repeated trials do not create independent task
coverage. Keep families out of protected assessment if their underlying
answers have been exposed during development.

Real-world feedback identifies important problems but is self-selected.
Balance it with independently chosen routine tasks, boundary conditions,
negative applicability scenarios, and composition cases. Do not derive a
population failure rate from voluntarily submitted feedback counts.

Do not create a supposedly protected holdout in the same context used to
optimize skills. A separate human-controlled process must establish its
content, permissions, execution, and release of aggregate results. Public
repository visibility, Git ignore rules, and instructions alone do not
provide confidentiality or evaluator isolation.

## Admission Review

Review the proposed case against the following evidence:

- Meaningful objective with an established expectation source.
- Reproducible, feasible task and fixture; required execution capabilities.
- Independent, sufficiently discriminating graders and known-outcome checks.
- No unintended evaluator resource or feedback leakage.
- Relevant provenance, case family, and non-duplicative coverage.
- Baseline outcomes where needed and authorized, with limitations disclosed.
- Appropriate dataset proposal and human decision.

Use the existing repository review workflow. A proposed case, successful
smoke run, or agent recommendation does not establish approval. Admission
to regression coverage requires a justified protected behavior and
reviewed verification evidence. Do not claim a specific historical failure
was reproduced unless the evidence demonstrates it.

## Maintenance of Approved Cases

Correct defective or obsolete evaluations under explicit authorization.
Explain whether the change addresses a task ambiguity, fixture defect,
grader defect, obsolete requirement, environment mismatch, or another
established issue. Preserve the original result history and version the
changed evaluation inputs. Reassess known outcomes and affected comparisons.

A legitimate grader correction may change historical scores. Compare skill
variants under the same corrected grading policy using compatible captured
evidence or fresh controlled runs. Never report old and new incompatible
scores as a measured skill improvement.

Do not change approved criteria in the same candidate experiment merely
because a skill fails. Separate evaluation repairs from the skill
improvement decision, and require independent review of both changes.

## Reporting

Use the existing catalogue and review channels; retain only records needed
for traceability and decision evidence under Engineering Artifact
Management. Distinguish draft, validated, admitted, and executed states
according to actual repository contracts. Report missing data and
verification limitations rather than inventing approval or certainty.
