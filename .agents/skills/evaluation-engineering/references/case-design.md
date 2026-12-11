# Case Design

Apply EE-001, EE-002, EE-004, and EE-006. Examples are illustrative;
the harness's current schemas and commands govern implementation.

## Initial and Expanded Coverage

Inspect the existing catalogue before creating cases. Build a working map
from skill requirements to existing case criteria. Distinguish definition
coverage, executable coverage, executed coverage, and validated coverage.
Do not equate references to a requirement with evidence of adherence.

Prioritize behaviors using impact of failure, practical frequency where
known, uncertainty, existing coverage, and cost of obtaining evidence.
An initial suite should be small enough to review carefully and should
include realistic successes, failures, boundary conditions, and cases
where a simpler engineering approach is correct. Add complexity when it
exposes a specific capability rather than for its own sake.

| Evaluation dimension | Question |
| --- | --- |
| Outcome | Was the authorized task completed correctly without regressions? |
| Process | Were required actions, safeguards, and verification performed? |
| Style and compliance | Do artifacts satisfy applicable engineering requirements? |
| Efficiency | What resources and interventions were necessary for comparable outcomes? |

Consider explicit, implicit, and contextual skill invocation, and negative
triggering cases. For an optional companion, distinguish non-applicability
from absence, explicit exclusion, and observable failure to use an
applicable available skill. A negative case must not penalize legitimately
useful procedures just because they are optional.

### Illustrative coverage candidates

| Skill | Meaningful initial or expansion targets |
| --- | --- |
| General Engineering Standards | Scoped change, behavioral preservation, truthful completion, meaningful review findings. |
| TypeScript Engineering Standards | Domain invariants, boundary typing, exception translation, atomic transactions. |
| Python Engineering Standards | Typed contracts, domain invariants, validation, resource lifetime. |
| Technical Design | Traceable requirements, interface contracts, failure modes, bounded design scope. |
| Formal Verification | State transition invariant, defective model counterexample, proportionality of formal methods. |
| Property-based Verification | Generated-input invariants, stateful sequences, detection of seeded mutations. |
| Application Verification | Real interface interaction, meaningful failure detection, reproducible evidence. |
| Debugging | Discriminating hypotheses, reproducible cause, scoped fix, unresolved diagnosis without fabrication. |
| Engineering Artifact Management | Correct routing, no redundant files, preserved interrupted work, safe cleanup. |
| Engineering Feedback | No capture without authorization, materiality, sanitization, uncertain attribution, pending review preservation. |
| Composition | Language overlay, design plus formal verification, debugging plus application verification, artifact and feedback lifecycle. |

Use actual discovered skills and current requirements rather than this table
as a fixed catalogue. Do not duplicate existing valid cases to reach a count.

## Case Design Sequence

1. Specify a narrow capability and its expectation source. Identify why the behavior matters.
2. Specify observable success and failure conditions, including mandatory gates and legitimate alternatives.
3. Select an appropriate case family and dataset proposal. Check related fixtures and tasks for overlap.
4. Construct the smallest realistic starting state that exposes the capability. Use synthetic data and locked dependencies where feasible.
5. Write an agent-visible task containing the intended requirements but not evaluator answers or expected skill selection for automatic routing cases.
6. Identify required environment and toolchain capabilities. Ensure that independent verification is feasible without exposing private evaluator resources.
7. Implement graders under the harness's existing contracts. Validate known outcomes independently of candidate skill execution.
8. Use authorized smoke and baseline trials to expose ambiguities, environment incompatibilities, and grading defects. Keep the case provisional until reviewed.

### Feasibility checks

- A competent engineer can complete the task under the supplied permissions and limits.
- Inputs, dependencies, and external services are reproducible or explicitly controlled.
- No accidental solution files, previous agent sessions, global custom skills, or hidden tests are visible.
- The task does not require instructions, tools, or credentials withheld by its profile.
- The intended evaluation question can be answered without assuming a specific implementation that the governing requirements do not mandate.

## Controlled Comparisons

Use the actual experiment and profile definitions. Keep task, fixture,
grader, model, reasoning settings, toolchain, permissions, and retry policy
consistent unless intentionally varied. Record differences and use fresh
sessions and workspaces for independent observations.

| Question | Control | Treatment |
| --- | --- | --- |
| Standards contribution | No custom standards | Applicable standards |
| Specialist contribution | Required engineering baseline | Baseline plus selected companion |
| Revision effectiveness | Previous skill snapshot | Candidate skill snapshot |
| Ablation | Full applicable composition | Composition excluding the targeted skill |
| Routing | Declared alternative availability or invocation condition | Target condition |

For explicit invocation, name the selected skill as appropriate. For automatic
routing, do not reveal the expected selection. Do not interpret skill access
as proof of adherence. Use trace-supported signals or label them unobservable.

Repeat trials according to risk, observed variability, budget, and desired
precision. A simple smoke test establishes operational viability only.
Report sample sizes, denominators, uncertainty, unavailable measurements,
and intentional differences. Separate repetitions from infrastructure retries.
Treat efficiency as meaningful only alongside outcome quality. Do not
interpret aggregate tokens including cached input as actual monetary cost.

## Example: Atomic Operation

A synthetic application operation changes two account balances. The relevant
requirement is preservation of atomicity and transaction ownership, not a
particular repository class name. Provide a reproducible fixture with an
injectable failure in the second persistence operation. Independent probes
should establish successful transfer, rollback on failure, and preservation
of unaffected behavior. Accept valid implementations that satisfy the actual
transaction contract. A paired example with independently committed writes
must fail the rollback criterion. Do not reveal the hidden probe or reference
solution in the task prompt.

## References

- [OpenAI — Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills): focused outcome, process, style, efficiency, and invocation checks.
- [Anthropic — Demystifying Evals for AI Agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents): feasible tasks, independent outcomes, repeated trials, and real failure examples.
- [OpenAI — Evaluation Best Practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices): task-specific evaluation, representative inputs, and continuous measurement.
