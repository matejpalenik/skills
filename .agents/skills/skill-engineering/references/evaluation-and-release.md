# Evaluation and Release

Apply SE-006 and SE-007. Evaluation Engineering owns the case and grader
contracts. Use actual harness commands and accepted release policies.

## Classify the Change

| Change type | Appropriate verification |
| --- | --- |
| Unambiguous formatting or reference repair | Package validation, semantic diff review, affected reference checks. |
| Clarification of requirements | Static review and targeted behavior evaluations when meaning, applicability, or agent behavior may change. |
| New or changed normative requirement | Independent evaluation of the new behavior and relevant regressions. |
| Applicability or description change | Explicit, implicit, contextual, and negative triggering cases as applicable. |
| Composition or resource restructure | Companion interaction, access, context overhead, and regression checks. |
| Major revision | Broad risk-based regression, validation, compatibility, and efficiency review. |

A natural-language change may alter model behavior even when its intended
semantics remain constant. Do not assume that a smaller diff eliminates
the need for relevant evaluation.

## Establish the Comparison

1. Identify the intended behavioral change and relevant failure or
   requirement evidence. State the expected improvement before execution.
2. Identify existing reviewed cases, known gaps, and applicable acceptance
   policy. Request new or repaired cases through Evaluation Engineering.
3. Preserve a baseline skill snapshot and candidate snapshot. Keep case,
   fixture, graders, model, reasoning settings, and profile compatible.
4. Execute the smallest authorized programme adequate for the decision.
   Use repeated trials and independent task coverage when necessary.
5. Inspect mandatory criteria, per-case outcomes, uncertainty, costs,
   missing evidence, and operational failures. Do not rely on one average.

A baseline may fail the new capability while satisfying previously
established requirements. Assess improvements and regressions separately.
A passing candidate is not necessarily better than the baseline. A failure
on a newly introduced case is not evidence that the earlier released skill
regressed. Preserve these distinctions in the comparison.

## Protect Evaluation Independence

Candidate authors may use development and approved regression results as
permitted by repository policy. They must not access protected holdout
contents or adjust approved evaluation criteria to favor the candidate.
An authorized independent evaluation workflow may return appropriately
limited aggregate evidence without exposing protected case material.

If a grader or fixture is defective, document the defect independently of
the candidate's result. Obtain separate review and correct the evaluation
under its owning process. Reassess both candidate and baseline using the
same corrected version and compatible evidence. Never compare incompatible
versions as if they were a controlled experiment.

## Interpret Outcomes

A revision is a candidate for release when it satisfies the approved
acceptance policy and material limitations are understood. Consider:

- Required outcomes and non-compensatory gates.
- Confirmed regressions and coverage of affected behaviors.
- Sample sizes, variability, missing outcomes, and comparison compatibility.
- Applicability errors, composition conflicts, and unnecessary work.
- Context usage, wall-clock time, interventions, and cost when available.
- Compatibility, migration, and package distribution implications.

Do not impose a universal pass-rate or sample-size threshold. Follow the
project's approved risk-based policy. A small or inconclusive experiment
may justify further evaluation; it does not demonstrate general superiority.
Do not use the reported number of tokens alone to infer monetary cost.

## Handoff

Prepare the candidate for independent review through the existing review
workflow. Report the exact change, baseline and candidate identities,
verification commands and results, comparison evidence, deviations,
limitations, and actual approval status. Update canonical documentation or
changelog only when applicable. Do not commit, publish, or release without
authorization. Preserve material evidence under EAM conventions.

## References

- [OpenAI — Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills): measurable skill behavior and regression checks.
- [OpenAI — Evaluation Best Practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices): continuous evaluations and calibration.
- [Anthropic — Demystifying Evals for AI Agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents): repeated trials, independent outcomes, and evaluation design limitations.
