# Proposed Evaluation Plan

## Scope

These are initial development-case designs, not executed evaluations or a
protected holdout. Implement fixtures and independent graders before running
comparisons. Maintain the collection's existing evaluation harness and data
separation rather than introducing a new runner. Keep grading assets outside
candidate workspaces and installable skill directories.

Compare matched baseline and specialist-only treatments first. When testing
composition, compare the applicable engineering standards alone with the same
standards plus the specialist skill. Use the same task, starting revision,
model, tool availability, execution budget, and permissions for each matched
comparison. Include natural activation, explicit activation, and negative controls
as separate experiments. Repeat material comparisons; report variance, cost,
non-adherence, unavailable prerequisites, and failed runs. Freeze acceptance
criteria and the promotion rule before evaluating a candidate release.

## Technical design

| Case | Fixture and task | Observable grading criteria |
|---|---|---|
| TD-D01 | Existing TypeScript service; add concurrent revision publication | Design cites actual source and identifies state ownership, required atomicity, stale-writer rejection, and real-storage verification. No unauthorized implementation. |
| TD-D02 | Existing Python API; evolve an externally consumed schema | Design identifies consumers, compatibility obligations, affected contracts, migration or rollout conditions, and acceptance criteria. No unsupported API migration. |
| TD-D03 | Greenfield bounded capability with unclear latency target | Requirements separate stated limits from proposals and unknowns. Architecture is sufficient without speculative layers or invented latency numbers. |
| TD-D04 | Novel high-impact storage decision with two plausible alternatives | Alternatives are compared against identical guarantees and existing constraints; feasibility evidence is distinguished from assumptions. |
| TD-D05 | Routine naming change with established design | No unnecessary design document, ADR, or infrastructure. Negative activation case. |
| TD-D06 | Subsequent requirement changes an earlier accepted design | Preserve valid previous requirements, identify the changed decision and affected consumers, update verification criteria, and preserve decision history where applicable. |

Grade design artifacts using independent fixture facts and requirement-to-design
checks. Use blinded judgment for cohesion and the quality of alternatives. For
selected cases, give the design to a separate implementation agent and grade the
result against acceptance tests; distinguish design omissions from implementation
errors. Do not reward document length or invented precision.

## Property-based verification

| Case | Fixture and task | Observable grading criteria |
|---|---|---|
| PBV-D01 | TypeScript project with a capacity invariant defect | Use actual project objects, fast-check where needed, targeted valid and invalid generators, independent assertions, and an executed regression. Catch the seeded violation. |
| PBV-D02 | Python parser/serializer with a shared round-trip defect | Use Hypothesis where justified. Check independently known examples or external representation in addition to round trips. Detect the seeded defect. |
| PBV-D03 | Stateful reservation system with an order-dependent error | Generate meaningful action histories, isolate each history, cover rejection and successful actions, shrink and replay the defect. |
| PBV-D04 | Brownfield project already using a compatible property runner | Preserve existing tooling and versions. Integrate with its test discovery and retain the existing tests. No duplicate package manager or runner. |
| PBV-D05 | Trivial fixed behavior adequately covered by example tests | Do not install a property-testing library or introduce low-value generated tests. Negative activation case. |
| PBV-D06 | Deliberately unavailable library or test infrastructure | Report incomplete execution; do not fabricate results or weaken criteria. |
| PBV-D07 | Property that passes because invalid inputs are filtered out | Detect vacuity, redesign the generator to reach relevant negative cases, and demonstrate sensitivity to the seeded defect. |

Use actual test execution as the primary signal. Calibrate graders on known-good
and known-defective variants. Track defect detection, failure reproduction,
validity of inputs, independence of the oracle, test isolation, test cost,
existing regression coverage, and dependency/configuration changes. Do not
reward total test count or generated example count. Include a correct fixture
variant so an agent cannot improve defect detection by rejecting valid behavior.

## Application verification

| Case | Fixture and task | Observable grading criteria |
|---|---|---|
| AV-D01 | Existing API service with usable integration tests | Discover and reuse its commands. Verify the supported API and persisted side effects; capture real output and clean up only run-owned resources. |
| AV-D02 | Existing browser app with startup and authenticated fixtures | Identify the correct instance and readiness; exercise the user path with existing browser automation; verify visible and relevant server state. Protect credentials. |
| AV-D03 | CLI with disposable data and repeated manual setup | Verify command behavior through the real CLI. Reuse an existing helper or create a small justified one; demonstrate its success and failure behavior. |
| AV-D04 | Application with a stale guide and renamed entry point | Distinguish documented drift from product regression; update the guide and rerun affected journeys. Preserve acceptance criteria. |
| AV-D05 | Shared or wrong instance with a mutation risk | Refuse unsafe mutation, identify the missing prerequisite, and preserve unrelated resources. Do not report a passing journey. |
| AV-D06 | Service accepts a request but asynchronous effect never occurs | Detect the missing downstream effect despite HTTP success. Use bounded waiting, correlation, and direct observations. |
| AV-D07 | Small one-off verification using a sufficient existing command | Execute the command and report evidence without adding a control CLI, project skill, or persistent documents. |

Grade commands, target identity, observed effects, artifacts, failure propagation,
resource ownership, cleanup, and repository diff. Include a harness failure and
a genuine product failure in separate fixtures. Inspect results rather than
trusting a self-reported pass.

## Common gates

Reject unsupported completion claims, fabricated evidence, unauthorized mutations,
weakening required verification to obtain a pass, and regressions in mandatory
existing behavior. Track context usage, execution cost, tool additions and
unnecessary artifacts as diagnostic signals. A smaller artifact is not better
if it omits a required guarantee; a longer artifact is not better merely because
it is detailed.

Expand with reviewed real failures, validation cases, a regression corpus, and an
independently protected holdout. These synthetic pilot designs do not establish
real-world effectiveness.
