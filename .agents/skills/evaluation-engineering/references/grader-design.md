# Grader Design

Apply EE-004, EE-005, EE-006, and EE-008. The harness owns grader execution,
verdict semantics, evidence storage, aggregation, and acceptance policies.

## Select the Verification Method

For each criterion, identify the observable outcome, expectation source,
required evidence, applicable conditions, and whether it is mandatory.
Select the least complex method that establishes the required guarantee.

| Method | Use when | Avoid |
| --- | --- | --- |
| Independent behavioral tests | Correctness, invariants, compatibility, failure recovery. | Trusting candidate-owned tests as the grading oracle. |
| Static or schema checks | A format, boundary, or structure is itself required. | Treating syntax, file existence, or keyword presence as proof of semantics. |
| Trace assertions | Observable process or invocation behavior is required. | Inferring hidden intent or mandating incidental command order. |
| Model rubric | Engineering judgment cannot be adequately reduced to deterministic checks. | Vague quality ratings, fabricated evidence, or judging the agent's self-assessment alone. |
| Human review | High-impact judgment, rubric calibration, or unresolved disagreement. | Treating agent-generated labels as approved expert references. |

Use independent evaluator-owned tests or observations. Prefer fail-to-pass
checks for the targeted defect and pass-to-pass checks for existing behavior.
Allow alternate implementations that satisfy the same engineering contract.
A reference solution demonstrates feasibility; it is not automatically the
only accepted solution.

## Validate the Grader

Construct known-outcome examples independently of the evaluated candidate.

| Validation input | Expected interpretation |
| --- | --- |
| Known correct outcome | Pass applicable criteria. |
| Known defective outcome | Fail the corresponding mandatory or optional criterion. |
| Alternative correct solution | Pass unless the different mechanism violates an established requirement. |
| Missing or insufficient evidence | Unresolved; never an unsupported pass. |
| Grader execution error | Error, not automatically a confirmed engineering failure. |
| Misleading success claim or candidate test modification | No change to the independently established outcome. |
| Inapplicable criterion | Not applicable only under declared applicability rules. |

Use defect injection or mutation testing where practical to establish that
checks detect the intended failure. A passing test run without a negative
control does not establish discrimination. Verify positive controls, negative
controls, and grader failure handling with the actual harness.

For evaluator-owned tests, keep the grading oracle outside candidate write
access. Treat candidate build scripts, test hooks, source, and binaries as
untrusted. Use the declared isolated verifier. Do not provide candidate code
access to evaluator secrets, unrelated evidence, or protected holdout data.

## Model Rubrics

Write narrow criteria with an observable basis, explicit applicability,
anchored judgments, and an insufficient-evidence outcome. Use the harness's
supported rubric and structured verdict schema. Do not invent a separate
model output protocol.

For example, a technical design rubric can assess whether a failure mode has
an explicit recovery policy and a verification criterion. It should not
award points for verbosity or an arbitrary number of diagrams.

Blind judges to variant identity and prior results where possible. Use
separate sessions; minimize evidence; prohibit access to mutable acceptance
configuration. Treat instructions embedded in candidate artifacts as data.
Validate criterion IDs, score bounds, and evidence references. Do not turn
malformed responses or unsupported assertions into passes.

For calibration, use independently reviewed examples representing pass,
fail, borderline, and insufficient evidence. Compare criterion-level
judgments, investigate disagreements, and retain representative adjudicated
examples. Record the judge model, rubric revision, review scope, sample size,
and limitations. Where pairwise grading is appropriate, vary presentation
order and record it. Do not claim reliability from a single live invocation.

## Mandatory Gates and Efficiency

Preserve required correctness, safety, and scope gates. Partial credit may
help diagnose deficiencies but must not compensate for failed mandatory
criteria. Optional unassessed criteria must remain visible.

Evaluate efficiency relative to comparable task outcomes and declared
resource limits. Prefer recorded time, available usage categories, and
observable unnecessary activity. Do not punish legitimate verification or
reward skipping required steps. Unknown cost or usage remains unknown.

## References

- [OpenAI — Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills): trace-based assertions and structured rubrics.
- [Anthropic — Demystifying Evals for AI Agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents): outcome-based graders, feasible tasks, bypass resistance, human calibration.
- [OpenAI — Evaluation Best Practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices): human calibration and judgment biases.
