# Debugging Skill

Version: 0.1.0 — development candidate.

## Installation

Merge `skills/debugging/` into the existing skill collection and install it
using the agent's supported Agent Skills mechanism. Only that directory is
installable. Keep `docs/debugging/` with maintainer documentation. No runtime,
script, mandatory tool, or other skill is required. Existing skills are unchanged.

## Design

The skill encodes a scientific investigation and correction method rather than
an extensive debugging tutorial. Invoke it for uncertain, intermittent, or
cross-component defects; an obvious local correction does not require the skill.
Record only material evidence. Reuse an issue tracker or existing report; do not
create a Markdown file per experiment. A process-assessment referral is a handoff,
not an assessment of the factory. An unresolved defect can still yield useful
feedback. Technical completion, technical disposition, and process-action closure
are distinct.

## Standards adoption

These are tailored, informative foundations. The package does not claim that
adopting the skill satisfies an entire external assurance standard.

| Source | Adapted practice |
|---|---|
| [ECSS-Q-ST-80C Rev.2, 30 April 2025, §5.2.5.2, ECSS-Q-ST-80_0720026](https://ecss.nl/standard/ecss-q-st-80c-rev-2-software-product-assurance-30-april-2025/) | Problem identity, description, recommendation, disposition, modifications and repeated tests. |
| [NASA SWE-201](https://swehb.nasa.gov/spaces/SWEHBVD/pages/102695535/SWE-201%2B-%2BSoftware%2BNon-Conformances) and [SWE-202](https://swehb.nasa.gov/spaces/SWEHBVD/pages/102695536/SWE-202%2B-%2BSoftware%2BSeverity%2BLevels) | Defect tracking and severity; reuse project criteria. SWE-201 supersedes SWE-069. |
| [NASA SWE-204, §5.5.4 and §7.1](https://swehb.nasa.gov/spaces/SWEHBVD/pages/102695538/SWE-204%2B-%2BProcess%2BAssessments) | High-severity referral, evidence of contributing processes, preventive actions and effectiveness verification. Actual process assessment and action tracking remain outside the debugging skill. |
| [NASA SWE-191](https://swehb.nasa.gov/spaces/SWEHBVD/pages/102695526/SWE-191%2B-%2BSoftware%2BRegression%2BTesting) | Regression evidence. |
| [NASA-HDBK-8739.18, Appendix B.2–B.3](https://standards.nasa.gov/standard/NASA/NASA-HDBK-873918) | Investigation depth and stopping criteria. |
| [Google SRE, Effective Troubleshooting](https://sre.google/sre-book/effective-troubleshooting/) | Iterative hypothesis testing. |
| [Zeller and Hildebrandt (2002)](https://www.st.cs.uni-saarland.de/publications/details/zeller-tse-2002/) | Failure-inducing input reduction and differential isolation. |
| PStack, Attack the Premise | Reassess common assumptions after failed attempts; original wording, not imported instructions. |

## Report field traceability

| ECSS §5.2.5.2 information | Debugging record field |
|---|---|
| 1 — Software item identification | Item and revision |
| 2 — Problem description | Problem; discovery and impact |
| 3 — Recommended solution | Recommended action |
| 4 — Final disposition | Disposition; remaining items |
| 5 — Implemented modifications | Implemented modifications |
| 6 — Repeated tests | Repeated checks; actual test results and evidence |

The extra investigation fields support diagnosis and later assessment. The
referral links back to this canonical record instead of copying it. Future
assessment can use the referral to identify the process under review, evaluate
alternative preventive controls, establish an owner and success criterion,
measure effectiveness, and track action closure. It must not infer that a
process failure occurred merely because a product defect occurred.

## Feedback loop (proposed)

Example: a stale extraction job publishes over a newer revision. A technical
correction and deterministic concurrent regression may resolve the defect. If
trace evidence shows the earlier verification omitted concurrent publication,
refer the missing coverage as a possible process weakness. The future assessment
could evaluate a new regression case or a mandatory verification gate against an
independent known-good and known-bad fixture. Adoption depends on measured benefit,
not on a single debugging record. This example is illustrative, not an observed
Narys incident or a finding about its factory.

Use [the evaluation plan](evaluation-plan.md) and [validation record](validation.md)
before promotion to a validated release.
