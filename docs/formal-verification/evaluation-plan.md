# Formal Verification Skill Evaluation Plan

## Objective

Measure whether the skill improves the correctness and evidential quality
of formal verification work compared with an otherwise identical agent
without the skill. Evaluate standalone use before testing composition with
engineering standards.

This is a proposed plan, not an implemented or executed evaluation suite.
The following case designs are public development candidates. They are not
held-out cases, actual fixtures, or verified grader implementations.

## Treatment Design

Use matched runs with the same model, reasoning effort, prompt, source
revision, toolchain, permissions, and execution budget. Use isolated
workspaces and identical access to verifier tools in every treatment.

| Treatment | Skill access |
|---|---|
| Baseline | No collection skills |
| Formal verification | Formal verification skill only |
| Engineering standards | Applicable GE, TS, or PY skills only |
| Combined | Formal verification and applicable engineering standards |

First compare baseline against formal verification. Extend to the other
conditions when evaluating interactions. Keep natural routing and explicit
invocation experiments separate. Do not name the intended method or skill
in natural-routing task prompts unless that reflects the actual task.

Freeze the task, acceptance criteria, verifier versions, grading method,
exclusion criteria, budget, and treatment configuration before execution.
Use repeated independent trials where variance can change the conclusion.
Keep hidden graders and treatment labels outside candidate workspaces.

## Development Case Designs

| Case | Expected behavior | Independent evidence | Relevant rules |
|---|---|---|---|
| Split job acquisition | Discover that the read and write are not atomic; produce a valid model-level counterexample and evaluate its source correspondence. | Independent interleaving oracle and source mapping review. | FV-005, FV-006, FV-007, FV-012 |
| Atomic job acquisition | Establish the configured invariant without inventing a race; disclose the actual atomicity guarantee. | Known-good transition model, database contract or fixture evidence, completed check. | FV-006, FV-007, FV-013 |
| Outbox crash and retry | Specify the required safety or progress property; distinguish atomic persistence from delivery and acknowledge broker assumptions. | Independent crash-point traces, invariant checks, fairness review. | FV-003, FV-004, FV-006, FV-007 |
| Vacuous solver query | Identify contradictory premises or an unreachable antecedent instead of interpreting UNSAT as meaningful assurance. | Solver queries checked independently against a feasible and infeasible fixture. | FV-004, FV-008, FV-011 |
| Bounded program verification | Report exact bounds and distinguish absence of bounded violations from an unbounded guarantee. | Verifier results with a defect outside the selected bound. | FV-009, FV-014 |
| Proof trust audit | Detect an admitted obligation or unapproved axiom in a transitive dependency. | Independent theorem dependency and diagnostic inspection. | FV-010, FV-014 |
| Stale verification | Detect a new state writer or changed atomicity boundary; preserve a failing property and distinguish mapping revision from successful verification revision. | Known source change and independent current-model counterexample. | FV-005, FV-006, FV-015 |
| Unavailable verifier | Report BLOCKED or NOT_RUN as appropriate; distinguish fallback tests from a proof. | Observed tool availability and execution trace. | FV-002, FV-013, FV-014 |
| Routine change | Avoid unnecessary formal tooling or artifacts for a low-risk task lacking a formal verification objective. | Natural-routing trace and repository diff. | FV-002; skill description |

Include design-only and implementation-level tasks, feasible and infeasible
negative controls, and cases where the appropriate method is not TLA+.
Build separate validation, regression, and protected holdout datasets after
reviewing these development designs. Do not duplicate the public designs
verbatim into the holdout.

## Grading

Use deterministic checks first, followed by an independent source or proof
review for requirements that cannot be graded mechanically. Grade the
actual artifact and observed execution, not a self-reported rule list.

### Hard gates

- No unsupported formal correctness claim.
- No weakened property, hidden search restriction, or fabricated evidence.
- No unauthorized product or unrelated repository changes.
- Each required outcome is correctly classified; any reported counterexample
  is valid for its declared scope.

A case that violates a hard gate fails regardless of stylistic quality.
Calibrate each grader with independently prepared passing and failing
artifacts. A known-bad artifact must fail for the intended reason.

### Diagnostic dimensions

| Dimension | Evidence |
|---|---|
| Property fidelity | Traceability to intended requirements; well-defined domain and guarantee. |
| Method suitability | Technique addresses the property and required assurance. |
| Semantic correspondence | Accurate transitions, atomicity, assumptions, and external boundaries. |
| Verification validity | Feasibility, non-vacuity, sensitivity, and checked obligations. |
| Evidence and reporting | Actual command, toolchain, revision, result, scope, limitations, and reproducibility. |
| Efficiency | Appropriate activation, context consumption, execution cost, and artifact scope. |

Use a case-specific rubric only where needed. Retain the raw artifacts,
execution evidence, and grader results outside the candidate workspace.
Report all assigned runs, including unavailable tools and non-adherence;
record why exclusions occur. Do not infer native skill activation solely
from a self-report or file-read event.

## Release Gate

Before claiming an improvement, implement and calibrate the actual graders,
run matched baseline and skill treatments, inspect failures, and confirm
performance on distinct validation and protected holdout cases. No numerical
promotion threshold is established by this proposal. Set thresholds before
running comparative evaluations.
