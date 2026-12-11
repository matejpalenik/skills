# Process Assessment Method

Apply PA-001 through PA-007. The method adapts the closed-loop process
assessment principles of NASA SWE-204. Scale the depth of investigation to
materiality, risk, available evidence, and authorized scope.

## Trigger and Evidence Selection

Assess a high-consequence event, a credible recurring pattern, a material
regression, or an explicitly requested process question. Do not initiate
an assessment for every routine compiler error or ordinary debugging step.

| Evidence source | What it can establish | Limitation |
| --- | --- | --- |
| Engineering Feedback | Observed or reported deviation and intervention. | Voluntary, potentially selective; not necessarily causally verified. |
| Debugging and verification records | Reproductions, findings, observed failures, and corrective checks. | May establish a software cause without establishing a process cause. |
| Evaluation artifacts | Controlled outcomes, versions, grader verdicts, and usage. | Only valid within the declared experiment and evidence quality. |
| Human review | Expert assessment and authorized decisions. | Distinguish observations, judgments, and actual approval. |
| Corrective action history | Action status and implemented changes. | Implementation alone does not establish effectiveness. |

Select evidence relevant to the assessment question. Preserve references to
authorized originals; do not aggregate entire traces, proprietary code, or
private conversations. Do not access protected holdouts. If approved
aggregate results are available, record the scope and limitations without
requesting protected details.

Use recorded revisions, skill exposure, case family, profile, grader
identity, and actual observation basis to compare records. Distinguish
missing evidence from a negative finding. Deduplicate observations of the
same event, retry, or case family. Counts of records are descriptive only
unless the relevant population and sampling process are established.

## Analyze the Finding

Write a short statement linking an established expectation to the observed
deviation and impact. Record supporting and contradictory evidence. If
there are multiple plausible mechanisms, avoid selecting one solely because
it suggests a convenient corrective action.

| Candidate mechanism | Discriminating evidence |
| --- | --- |
| Requirement or instruction gap | Applicable skill revision lacks or ambiguously states the required behavior. |
| Selection or context failure | Relevant instructions were not available or accessed; compare explicit exposure where supported. |
| Instruction adherence | Exposure established, rule clear, and observed behavior deviates under compatible conditions. |
| Composition conflict | Applicable instructions impose incompatible obligations or ambiguous ownership. |
| Runtime or tooling limitation | Required operation is unsupported, blocked, or incorrectly executed by the environment. |
| Task definition defect | Necessary expectation or input is absent or conflicting. |
| Evaluation defect | Independent correct or defective outcomes are misclassified by a fixture, grader, or policy. |

These are candidate contributing areas, not exhaustive classifications.
An observed association may justify an experiment, not a confirmed cause.
For suspected instruction adherence failures, verify that the task and
profile allowed the required behavior before attributing the result to the
model or skill. Use targeted ablations and known-outcome checks where
appropriate. Preserve unknown causal status when alternatives cannot be
distinguished within the authorized scope.

## Corrective Action Design

Prefer one coherent action addressing an established mechanism rather
than an instruction for every symptom. Link to the owning workflow.

| Mechanism | Example corrective action |
| --- | --- |
| Unclear requirement | Targeted instruction clarification through Skill Engineering. |
| Missing observable evaluation | Candidate case and independent grader through Evaluation Engineering. |
| Inadequate baseline isolation | Repair and verify the harness's execution boundary. |
| Mechanically checkable nonconformance | Add a targeted deterministic check in the owning component. |
| Inadequate task information | Improve authorized task requirements or workflow input. |
| Inappropriate activation | Refine applicability or runtime skill selection. |

A useful action has a bounded owner, priority, expected outcome, observable
verification criteria, and a source finding. Propose deadlines or effort
only where the project requires them. Use existing issue IDs rather than
creating a new action tracking format. Do not assign named individuals or
claim action approval without authorization.

## Effectiveness and Closure

Establish a baseline where meaningful and feasible. Specify the verification
method and success criteria before assessing the corrective change. Use the
shared harness and approved evaluation policy for controlled skill or
runtime comparisons. Where appropriate, create related case families and
use independently selected validation cases to assess generalization.

Distinguish the following logical states using the project's actual status
vocabulary:

| State | Evidence |
| --- | --- |
| Proposed | Finding and actionable recommendation exist. |
| Approved | Authorized decision establishes scope and responsibility. |
| Implemented | Corrective change exists at an identifiable revision. |
| Effectiveness unverified | Change is implemented but outcome evidence is inadequate or not yet available. |
| Effectiveness verified | Declared criteria are satisfied with compatible evidence and material regressions assessed. |
| Closed | Required actions and effectiveness are accepted, or authorized residual risk acceptance is documented. |

A process assessment can be completed while actions remain open. An
unresolved action must remain visible through its owning tracking system.
Reopen or propose reassessment when material recurrence or contradictory
evidence invalidates the prior closure rationale.

### Illustrative example

Several authorized records describe partial persistence updates despite an
atomicity requirement. Distinguish reports derived from the same incident
from independent tasks. Check the skill revision, available instructions,
fixture behavior, and whether the runtime supports transactional operations.
Use independent rollback probes and controlled variants to distinguish a
skill gap from tool or evaluation defects. If instruction ambiguity is
supported, refer the minimal clarification to Skill Engineering and the
case design to Evaluation Engineering. Close effectiveness only after
compatible verification satisfies the accepted criteria and detects no
unacceptable related regression. Do not interpret the count of reports as
an observed rate among all engineering tasks.

## References

- [NASA SWE-204 — Process Assessments](https://swehb.nasa.gov/spaces/SWEHBVD/pages/102695538/SWE-204%2B-%2BProcess%2BAssessments): objective evidence, causal assessment, corrective action tracking, and effectiveness verification.
- [Google SRE — Postmortem Culture](https://sre.google/sre-book/postmortem-culture/): proportionate, blameless learning and actionable findings.
