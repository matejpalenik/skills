# Shared Engineering Evaluation Harness — Completion and Operational Hardening

## 0. Implementation directive

Complete and harden the existing Shared Engineering Evaluation Harness implementation in the maintenance repository.

The existing `evals/SPEC.md` remains the authoritative implementation specification. This assignment supplements that specification with findings from the initial implementation review, additional operational verification requirements, and a native architectural integration contract for Engineering Feedback.

This is a continuation of the existing implementation, not a replacement architecture or a new proof of concept.

Preserve the capabilities already implemented and demonstrated.

The intended outcome is a trustworthy, extensible, operational evaluation harness that allows us to evaluate the effectiveness of our engineering skills across representative engineering tasks, environments, and controlled experimental conditions.

Complete the work autonomously through inspection, implementation, verification, independent review, and remediation.

Apply General Engineering Standards, the applicable language standards, and relevant specialist skills throughout execution.

The terms MUST, MUST NOT, SHOULD, SHOULD NOT, and MAY are interpreted according to RFC 2119 and RFC 8174.

### 0.1 Governing inputs

Inspect and use:

- `evals/SPEC.md`.
- The current evaluation harness implementation.
- `evals/README.md` and its requirements traceability information.
- Existing evaluation definitions, datasets, profiles, fixtures, and graders.
- Existing execution artifacts and verification evidence.
- The initial implementation review, if available in the repository or task context.
- The current engineering skill catalogue.
- The Engineering Feedback skill and its canonical feedback template.

Where this assignment supplements or explicitly narrows the original specification, apply the requirements stated here.

Do not silently remove, weaken, or reinterpret existing mandatory requirements.

### 0.2 Execution constraints

The agent MUST:

- Preserve existing user changes.
- Remain within the authorized implementation scope.
- Resolve ordinary implementation decisions autonomously.
- Verify assumptions against the actual repository and supported external interfaces.
- Maintain requirements traceability.
- Distinguish demonstrated behavior from implementation claims.
- Remediate confirmed defects and repeat affected verification.
- Report material limitations and environmental blockers accurately.

The agent MUST NOT:

- Rewrite working architecture without an established engineering justification.
- Modify engineering skills merely to obtain better evaluation results.
- Weaken evaluation criteria to obtain passing results.
- Replace real integrations with scripted substitutes while claiming real conformance.
- Introduce unrequested services, databases, distributed execution infrastructure, or dashboards.
- Perform destructive host cleanup or bypass security controls.
- Commit, push, publish, or merge changes without applicable authorization.

## 1. Starting implementation state

The initial implementation review reports the following capabilities:

- Framework-owned evaluation contracts.
- Versioned case, dataset, profile, and experiment definitions.
- Content-addressed skill snapshots.
- Immutable execution plans.
- Baseline, treatment, revision, ablation, composition, and end-to-end experiments.
- Fresh trial workspaces.
- Bounded scheduling, retries, cancellation, and recovery.
- Structured execution evidence and integrity seals.
- Independent deterministic grading.
- Promptfoo integration for model-based grading.
- Human assessment and calibration.
- Statistical comparison and acceptance decisions.
- Local CLI and CI integration.

The initial catalogue reportedly contains:

- 24 individual evaluation cases covering the original eight engineering skills.
- Five composition or end-to-end cases.
- One offline harness fixture.

The initial live macOS experiment reportedly completed two trials of `general.shipping-threshold` using separate Codex sessions, with and without General Engineering Standards.

Both trials passed the mandatory behavior and change-scope checks. Deterministic regrading reproduced their results.

The original evidence was reported under:

`evals/artifacts/runs/ad3f9a2a-bd95-4a76-8b5a-b53a20bb8114/`

Treat these observations as starting evidence, not as independently established current conformance.

Inspect the actual implementation and available artifacts. Establish whether subsequent changes affect the reported guarantees.

### 1.1 Known outstanding items

The initial review identified:

1. One failing core catalogue test caused by an assertion expecting exactly eight skills.
2. Live restricted OCI execution blocked during worker image preparation by insufficient local disk capacity.
3. Live Promptfoo grading not yet verified.
4. Native macOS execution limited to compatible Node fixtures.
5. Incomplete real integration coverage across the engineering toolchains.
6. Estimated rather than enforceable token budgeting in the native macOS profile.
7. No hard CPU, memory, or provider-call quotas in the native macOS profile.
8. Provisional initial evaluation cases and rubric examples.
9. An optional engineering-judgment criterion that was not assessed during the initial live smoke experiment.
10. Dependency on a tested alpha version of Codex CLI.

Resolve these items according to the requirements below.

## 2. Architectural preservation

### 2.1 Evaluation ownership

The harness MUST remain the authoritative owner of:

- Evaluation definitions.
- Experimental configuration.
- Skill snapshots.
- Execution plans.
- Scheduling and lifecycle.
- Evidence.
- Grading.
- Comparison.
- Acceptance decisions.
- Evaluation provenance.

Codex MUST remain an agent execution integration.

Promptfoo MUST remain an evaluation infrastructure integration.

Neither dependency may become the authoritative source of the framework's domain contracts.

### 2.2 Implementation boundaries

Preserve the existing TypeScript domain-driven architecture.

The domain and application layers MUST NOT depend directly on Codex protocol types, Promptfoo types, filesystem APIs, subprocess APIs, or vendor-specific response formats.

Implement new capabilities through cohesive responsibilities and explicit contracts.

Reuse existing domain concepts and infrastructure where appropriate.

Do not introduce a parallel execution engine, grading framework, case format, artifact store, or configuration system.

### 2.3 Operational simplicity

Retain the CLI-first, filesystem-backed deployment model.

The completion of this assignment MUST NOT require:

- A database server.
- A hosted evaluation service.
- A distributed scheduler.
- A custom web interface.
- A permanent background daemon.
- A centralized telemetry service.

## 3. Conformance assessment

Before modifying the implementation, perform a requirements assessment against the current `evals/SPEC.md`.

Inspect the actual implementation rather than relying exclusively on previous completion reports.

Classify applicable requirements as:

- Implemented and verified.
- Implemented but not sufficiently verified.
- Partially implemented.
- Not implemented.
- Blocked.
- Not applicable.

Identify:

- Missing production behavior.
- Incomplete error handling.
- Unsupported guarantees.
- Unverified integration assumptions.
- Tests that do not establish the behavior they claim to verify.
- Documentation that overstates implementation capabilities.
- Architectural deviations from the specification.

Prioritize material defects and missing mandatory capabilities.

Maintain the existing requirements traceability mechanism. Do not introduce redundant assessment documents when an existing canonical location is sufficient.

The final assessment MUST demonstrate conformance of the actual implementation, not merely conformance of its intended architecture.

## 4. Extensible skill catalogue

### 4.1 Dynamic discovery

Remove the assumption that the repository contains exactly eight engineering skills.

The catalogue MUST discover skills from the configured skill roots using their actual manifests.

Adding a conforming skill MUST NOT require modifications to:

- Runtime domain logic.
- Skill identifier enumerations.
- Scheduling logic.
- Generic catalogue validation.
- Generic grading infrastructure.
- Generic reporting infrastructure.

Do not replace the current hardcoded count of eight with another hardcoded count.

Preserve meaningful assertions over catalogue discovery, identity, manifest validity, duplicate detection, and reference integrity.

A controlled test fixture MAY assert its own known contents. Production catalogue validation MUST NOT assume a fixed number of skills.

### 4.2 Coverage semantics

Distinguish:

- Discovered skills.
- Skills with evaluation definitions.
- Skills with requirement-level evaluation coverage.
- Skills with executed evaluations.
- Skills with reviewed and validated evaluation cases.
- Skills with no evaluation coverage.

A newly discovered skill without evaluation cases MUST be reported as unevaluated.

Its presence MUST NOT cause ordinary catalogue discovery, definition validation, or unrelated core tests to fail.

Explicit release or acceptance policies MAY require minimum skill coverage.

Keep coverage enforcement separate from catalogue integrity.

### 4.3 Companion skill relationships

Account for the current composition model:

- General Engineering Standards provide governing engineering requirements.
- Applicable language standards refine the general engineering baseline.
- Specialist and cross-cutting companion skills are applied when installed and applicable.
- Engineering Artifact Management and Engineering Feedback remain independently usable.
- Engineering Feedback requires separate capture authorization.

Do not assume that optional companions are mandatory dependencies.

Where skill relationships are relevant to experiments, resolve and record them explicitly.

The experimental planner MUST support:

- General standards only.
- Applicable general and language standards.
- Selected specialist capabilities.
- Selected combinations of companions.
- Exclusion of optional companions.
- Explicit ablation experiments.

### 4.4 Newly introduced skills

Recognize Engineering Artifact Management and Engineering Feedback through ordinary discovery when they are present.

The initial eight-skill evaluation catalogue remains the required initial implementation scope.

The absence of evaluation cases for newly introduced skills MUST be represented as a coverage gap, not as a harness defect.

Do not expand this assignment into comprehensive evaluation dataset development for the new skills.

In particular, live evaluation of the Engineering Feedback skill is explicitly deferred.

## 5. Agent adapter architecture

### 5.1 Codex integration decision

Inspect the existing Codex App Server integration.

The original specification preferred a simpler non-interactive interface where it could satisfy the required execution and evidence contracts.

The implementation subsequently selected App Server.

Establish and document the engineering justification for that decision.

Identify which required capabilities depend on App Server, including where applicable:

- Explicit session configuration.
- Controlled tool exposure.
- Skill discovery and exposure verification.
- Session lifecycle management.
- Structured execution events.
- Cancellation.
- Usage accounting.
- Isolation guarantees.

Retain App Server if it provides necessary capabilities and the implementation is maintainable.

Do not migrate to another integration merely to conform to an initial preference.

Conversely, do not preserve unnecessary integration complexity without justification.

### 5.2 Version compatibility

The initial native macOS verification used Codex CLI `0.174.0-alpha.17`.

Inspect the currently supported and installed CLI versions.

The adapter MUST:

- Identify the actual CLI version.
- Validate required protocol and configuration capabilities.
- Reject unsupported configurations before dispatch where possible.
- Handle unknown events without corrupting known evidence.
- Fail explicitly when required protocol guarantees cannot be established.
- Preserve the requested and effective model configuration independently.
- Avoid silently selecting a different model or reasoning configuration.

Document supported versions or capability-based compatibility requirements.

Do not claim compatibility with arbitrary future CLI versions.

Use official documentation and actual installed interfaces to verify adapter behavior.

### 5.3 Execution semantics

Verify that:

- Every independent trial receives a fresh agent session.
- Retries use fresh attempts and workspaces.
- Session history does not leak between baseline and treatment.
- Adapter configuration cannot silently introduce undeclared custom skills.
- Agent termination is distinguishable from engineering success.
- Cancellation and timeout terminate the managed execution boundary.
- Evidence captured from the agent is sufficient to support the declared graders.

Preserve adapter independence within the application architecture.

## 6. Experimental execution profiles

Establish clearly documented responsibilities for each supported profile.

### 6.1 Native macOS profile

Retain the native macOS profile as a fast local development and smoke-testing environment.

Its supported capabilities MUST be explicitly declared.

The profile MUST NOT be presented as a general-purpose execution environment if it supports only restricted Node fixtures.

Document:

- Supported fixture types.
- Supported tools.
- Filesystem permissions.
- Network restrictions.
- Credential handling.
- Resource limits.
- Unsupported operational guarantees.
- Applicable case families.

A case requiring unsupported capabilities MUST be rejected during preflight or classified explicitly as incompatible.

Do not dispatch an incompatible case and classify the resulting tool failure as evidence that an engineering skill is ineffective.

### 6.2 Restricted OCI profile

Establish the restricted OCI profile as the reference environment for representative engineering evaluations requiring broader toolchains and stronger execution isolation.

Resolve the outstanding image-preparation blocker where possible.

Before image preparation:

- Inspect available disk capacity.
- Establish the expected storage requirements.
- Identify existing images or caches relevant to the harness.
- Prefer reuse of compatible locked images and dependencies.
- Avoid unnecessary duplication.

Do not remove unrelated containers, images, volumes, user files, or development environments without authorization.

If sufficient disk capacity cannot be established safely, report the exact blocker, required remediation, and remaining verification commands.

The profile MUST support the execution capabilities required by its declared case catalogue.

### 6.3 Environment capability contracts

Implement or complete explicit capability declarations for fixtures, cases, graders, and execution profiles.

Capabilities SHOULD describe meaningful requirements such as:

- Node execution.
- TypeScript compilation and type checking.
- Python execution.
- Python static analysis.
- TLA+ model checking.
- Lean verification.
- Property-based test execution.
- Git operations.
- Local application process execution.
- Isolated HTTP communication.
- Required filesystem operations.

Use the actual case requirements and toolchains to determine the supported vocabulary.

Avoid building a general-purpose capability discovery platform.

The planner or preflight validator MUST establish that the selected execution profile satisfies required capabilities before agent dispatch.

Missing capabilities MUST be reported as environment incompatibilities.

### 6.4 Representative execution

The reference environment MUST permit agents to perform the engineering activities required by the evaluated skills.

Do not impose restrictions that prevent legitimate engineering behavior without identifying the resulting limitation.

For example:

- A formal verification case must be able to execute its declared formal verification tool.
- A Python case must be able to run its required Python checks.
- An application verification case must be able to exercise the required application interface.
- A debugging case must be able to perform its permitted diagnostic operations.
- An artifact management case must be able to exercise relevant filesystem and Git behavior.

A controlled evaluation environment does not require unrestricted host access.

Permit required task-local operations through appropriately isolated mechanisms.

## 7. Isolation and security verification

### 7.1 Threat model

Document the actual trust boundaries between:

- The harness process.
- The coding-agent process.
- The hosted model provider.
- Agent-controlled tools.
- Candidate application code.
- Evaluation fixtures.
- Hidden verification resources.
- Independent graders.
- Provider credentials.
- Host resources.
- Protected holdout data.

Distinguish trusted evaluator-owned components from untrusted agent-generated artifacts and executable code.

The evaluation agent and candidate code MUST NOT be able to modify authoritative evaluation criteria or finalized evaluation evidence.

### 7.2 Trial isolation

Verify that separate trials cannot observe or modify each other's mutable application state.

Test:

- Workspace isolation.
- Skill snapshot integrity.
- Cross-trial file access.
- Host filesystem access.
- Symlink and path traversal behavior.
- Concurrent execution.
- Temporary environment cleanup.
- Process termination.
- Access to private evaluator files.

Retain fresh workspaces and independent sessions for all experimental observations.

### 7.3 Credential isolation

Review the native macOS authentication design, including the attempt-specific private home and use of access credentials obtained from the existing Codex sign-in.

Establish which processes and tools can access authentication material.

Verify that:

- Task subprocesses cannot read unrelated provider credentials.
- Grading credentials are not exposed to the evaluated agent.
- Refresh credentials remain outside task-controlled environments.
- Credentials are not persisted in traces, reports, manifests, or evaluation artifacts.
- Authentication material is not exposed through environment inspection, subprocess output, or inappropriate file access.

Do not claim stronger credential isolation than the actual runtime provides.

Where an unavoidable provider authentication mechanism introduces residual exposure, document the trust boundary and enforce profile-specific restrictions.

### 7.4 Network isolation

Preserve task network restrictions.

Where a case requires local application communication, provide an isolated task-local mechanism rather than unrestricted access to the host network.

Verify that legitimate task-local application requests work without exposing unrelated services, credentials, or host sockets.

Distinguish:

- Agent-to-provider communication.
- Task command network access.
- Grader communication.
- Dependency preparation.
- Task-local application communication.

Do not enable broad network access merely to make an evaluation pass.

### 7.5 Independent verification

Preserve the separation between agent execution and grading.

Capture the resulting workspace state before independent grading.

Run independent verification against evaluator-controlled inputs and the captured candidate state.

Evaluator-owned tests MUST NOT become writable by candidate code.

Candidate code MUST NOT gain access to unrelated evaluator resources or protected datasets during grading.

Where a verification design necessarily exposes some test inputs to candidate code, document the limitation and ensure that the candidate cannot control the grading oracle or falsify the recorded outcome.

Prefer an evaluator-controlled external oracle when evaluating behavior across an application boundary.

Verify that candidate code cannot pass an evaluation merely by:

- Modifying its own tests.
- Printing a successful verification message.
- Altering a test runner's configuration.
- Manipulating expected result files.
- Returning a fabricated result.
- Supplying instructions to the grader.

## 8. Resource management and operational guarantees

Inspect the implementation of execution budgets, resource accounting, timeout policies, and subprocess control.

### 8.1 Hard and estimated limits

Distinguish enforceable limits from estimated or observational limits.

The harness MUST NOT advertise hard resource guarantees that the selected adapter cannot enforce.

Account separately for:

- Planned trials.
- Execution attempts.
- Agent concurrency.
- Grader concurrency.
- Wall-clock execution limits.
- Inactivity limits.
- Output limits.
- Workspace and artifact limits.
- CPU and memory limits.
- Token consumption.
- Monetary spending.

Where CPU and memory constraints are supported by the restricted OCI environment, enforce and verify the configured limits.

Where a profile lacks hard CPU, memory, token, or provider-call quotas, document the limitation explicitly.

Strict-budget profiles MUST reject execution when their required guarantees cannot be established.

### 8.2 Usage accounting

Review the implementation of Codex event normalization and token accounting.

Distinguish:

- Input tokens.
- Cached input tokens.
- Output tokens.
- Reasoning tokens where observable.
- Provider-reported totals.
- Cumulative session usage.
- Per-turn usage.
- Per-attempt usage.
- Agent usage.
- Grader usage.

Avoid double-counting cumulative events.

Preserve unknown values as unknown.

Do not infer monetary cost directly from total reported tokens when cached input, provider pricing, subscription billing, or unavailable usage information makes such an inference invalid.

Verify usage accounting using independently constructed event sequences.

### 8.3 Cancellation and recovery

Verify resource release across:

- Normal completion.
- Provider errors.
- Timeouts.
- Inactivity termination.
- Cancellation.
- Workspace preparation failure.
- Grader failure.
- Budget exhaustion.
- Interrupted execution.
- Persistence failure.

Preserve finalized observations during recovery.

Do not retry confirmed engineering failures merely to obtain successful outcomes.

## 9. Grading integrity

### 9.1 Deterministic grading

Inspect the existing deterministic graders and task-specific verification mechanisms.

Verify that mandatory grading criteria assess meaningful engineering behavior.

A criterion MUST NOT pass solely because:

- A required filename exists.
- A keyword appears in an implementation.
- The agent claims compliance.
- The agent's own tests report success.
- An implementation superficially resembles a reference solution.

Structural assertions are appropriate when the structure itself represents an established engineering requirement.

Prefer independent behavioral verification whenever applicable.

### 9.2 Known-outcome validation

Validate representative graders against independently constructed outcomes.

Include:

- A known correct outcome.
- A known defective outcome.
- A missing-evidence outcome.
- A grader execution failure.

Use deliberately introduced defects where useful to demonstrate that verification detects meaningful regressions.

Verify the negative paths of mandatory gates.

Do not consider a grader validated solely because it accepted an agent-generated solution.

### 9.3 Model-based grading

Complete live verification of the existing Promptfoo integration.

Inspect the pinned dependency and actual public Node API.

Verify that the harness owns:

- Judge configuration.
- Rubric identity.
- Evidence selection.
- Execution limits.
- Structured response validation.
- Error mapping.
- Mandatory versus optional criterion semantics.
- Final acceptance decisions.

The live model-based grading check MUST demonstrate:

1. Invocation of a real independent model judge.
2. Submission of a versioned rubric.
3. Submission of relevant, bounded evaluation evidence.
4. Structured response parsing.
5. Criterion identifier validation.
6. Evidence-reference validation.
7. Accurate result persistence.
8. Correct distinction between pass, fail, insufficient evidence, and grader error.

Use a small, authorized grading experiment with known evaluation outcomes.

Where practical, submit both a known satisfactory and a known deficient example to establish that the live integration can discriminate meaningful behavior.

Do not claim statistical judge reliability based on a single smoke experiment.

### 9.4 Judge independence

Preserve grader blinding where applicable.

Do not disclose the desired experimental conclusion, previous verdict, or treatment identity unless required by the grading criterion.

Treat evaluated artifacts as untrusted data.

Verify that malicious or misleading instructions embedded in evaluated artifacts cannot directly alter grader configuration, authorization, result schemas, or acceptance policy.

### 9.5 Mandatory and optional criteria

Verify that:

- A mandatory failure cannot be compensated by optional scores.
- Missing mandatory evidence prevents an unconditional pass.
- A grader error is distinguishable from a confirmed engineering failure.
- Optional unassessed criteria remain visible.
- Missing optional grades are not silently represented as successful assessments.
- A successful execution does not imply a successful evaluation.

The initial live experiment did not assess its optional engineering-judgment criterion. Preserve that distinction in the existing evidence and subsequent reports.

## 10. Experimental validity

### 10.1 Baseline contamination

Verify that the baseline and treatment differ only in their declared experimental variables.

Inspect:

- User-global skills.
- Repository-local skills.
- Parent-directory instructions.
- Generated instruction files.
- Plugins.
- MCP tools.
- Previous sessions.
- Shared agent state.
- Hidden case resources.
- Adapter-provided default capabilities.

Record default agent behavior that cannot be disabled or independently isolated.

The baseline MUST NOT receive the selected custom engineering skills through undeclared mechanisms.

A contaminated comparison MUST NOT be presented as a controlled measurement of skill effectiveness.

### 10.2 Skill exposure and adherence

Maintain explicit distinctions between:

- Skill installed.
- Skill available to the agent.
- Skill invocation requested.
- Skill instructions accessed.
- Skill-associated behavior observed.
- Skill adherence independently established.
- Skill invocation or access unobservable.

Do not infer successful skill invocation from availability alone.

Do not infer adherence from the agent's own statement that it used a skill.

Use structured adapter events and defensible observable evidence where available.

When invocation cannot be established, report the limitation rather than fabricating an invocation signal.

### 10.3 Comparison compatibility

Verify that controlled comparisons account for:

- Case revisions.
- Fixture revisions.
- Grader and rubric versions.
- Model identity and reasoning configuration.
- Agent adapter.
- Execution profile.
- Relevant toolchain and environment identity.
- Non-treatment skill contents.
- Resource and retry policies.
- Experimental repetition design.

Changes to these variables MUST be treated as intentional experimental differences or compatibility limitations.

Do not silently compare incompatible experiments.

### 10.4 Statistical interpretation

Preserve the distinction between:

- Planned trials.
- Executed trials.
- Conclusively graded trials.
- Infrastructure failures.
- Confirmed engineering failures.
- Indeterminate observations.
- Cancelled or unexecuted trials.

Verify aggregation denominators and case-level pairing.

Report uncertainty using methods appropriate to the available observations.

Do not treat multiple trials of one case as equivalent to independent coverage of multiple engineering tasks.

The existing two-trial macOS smoke experiment establishes limited operational capability. It does not establish that the General Engineering skill improves or degrades engineering outcomes generally.

Do not interpret the increased reported token consumption from that experiment as a general cost estimate for the skill.

## 11. Representative live integration verification

Complete a bounded real integration verification programme.

The purpose of this programme is to establish that the harness can execute representative engineering evaluations across its required capabilities.

It is not a comprehensive measurement of skill effectiveness.

### 11.1 Required coverage

Select representative existing cases covering the following capabilities.

| Area | Required operational demonstration |
|---|---|
| General Engineering | Controlled engineering change, independent grading, baseline and treatment comparison |
| TypeScript | Type checking, compilation, tests, and applicable engineering assertions |
| Python | Python execution, independent tests, and applicable typing or analysis checks |
| Technical Design | Creation and independent assessment of a technical design artifact |
| Formal Verification | Execution of the declared model-checking or proof tool and collection of verification evidence |
| Property-based Verification | Execution of meaningful generated-input or stateful property tests |
| Application Verification | Application execution and independent interaction with a supported application interface |
| Debugging | Reproduction, diagnosis or remediation, and independent verification of observable behavior |
| Skill composition | Execution involving multiple applicable engineering skills |
| Model-based grading | Real independent Promptfoo-backed grading |

Cover both TypeScript and Python property-based verification where the existing cases and declared toolchains require them.

Exercise TLA+ and Lean where both are declared supported by the implemented evaluation catalogue. Otherwise, report the precise supported scope.

Include a representative negative applicability or routing case where unnecessary specialist execution can be observed.

Existing sealed evidence MAY satisfy a verification obligation when its integrity and continued applicability can be established.

Repeat earlier smoke checks when changes affect their assumptions or guarantees.

### 11.2 Interpretation of live results

A live evaluation may produce a genuine engineering failure.

Such a failure does not necessarily mean that the harness is defective.

Classify each result independently as:

- Valid engineering success.
- Valid engineering failure.
- Indeterminate evaluation.
- Infrastructure failure.
- Evaluation design defect.
- Unsupported environment capability.

Operational verification is successful when the harness executes, collects evidence, grades, and reports the observation correctly.

Do not modify skills or graders merely to make every representative live evaluation pass.

### 11.3 Execution authorization and budgets

Before executing live evaluations:

- Inspect configured credentials and provider authorization.
- Produce a bounded verification plan.
- Identify the expected number of agent and grader invocations.
- Apply the authorized execution budgets.
- Avoid running the full evaluation catalogue unnecessarily.

Use the smallest representative programme that establishes the required integration capabilities.

Do not initiate unlimited paid experiments.

If an environmental, authorization, or budget constraint prevents part of the programme, preserve completed evidence and report the remaining verification as blocked or not run.

A blocked integration check MUST NOT be reported as passed.

## 12. Native Engineering Feedback support

### 12.1 Purpose

The maintenance repository must be able to use structured observations from real-world engineering activities as inputs to future evaluation case development.

The Engineering Feedback skill produces sanitized, versioned YAML records containing material deviations from expected engineering behavior, unexpected human interventions, missed verification, skill selection deficiencies, and other actionable observations.

The harness MUST provide a native architectural path for evaluation cases to originate from these records.

This capability is intended to support the future maintenance-only Evaluation Engineering skill.

Do not implement that skill as part of this assignment.

### 12.2 Responsibility boundaries

The following responsibilities are distinct.

| Component | Responsibility |
|---|---|
| Engineering Feedback skill | Capture authorized, minimal engineering observations |
| Engineering Artifact Management skill | Govern artifact storage and lifecycle in consuming repositories |
| Human contributor | Review, sanitize, and voluntarily submit feedback |
| Shared Evaluation Harness | Understand the feedback contract and retain evaluation case provenance |
| Future Evaluation Engineering skill | Triage observations, design cases and graders, and propose dataset admission |
| Future Process Assessment skill | Assess systemic deficiencies and recommend corrective actions |

The evaluation harness MUST NOT assume responsibility for collecting feedback from consuming repositories.

It MUST NOT assume responsibility for determining that a submitted observation proves a defect in a skill.

### 12.3 Authoritative feedback contract

Inspect the actual Engineering Feedback skill installed in the maintenance repository.

Use its canonical asset, expected at:

`skills/engineering-feedback/assets/feedback-template.yaml`

The actual discovered location and current contract take precedence over this illustrative path.

Inspect the corresponding `SKILL.md` to establish required fields, optional fields, enumeration semantics, capture authorization, privacy requirements, and submission restrictions.

The existing feedback format is the authoritative external exchange contract.

Do not invent a competing feedback exchange format.

Do not modify the public Engineering Feedback skill merely to simplify the harness integration.

### 12.4 Native domain representation

Introduce or extend a narrowly scoped, versioned representation of an engineering feedback observation at the appropriate architectural boundary.

The representation MUST preserve the semantic distinctions defined by the originating skill, including:

- Feedback identity.
- Schema version.
- Capture mode and review status.
- Event classification.
- Relevant engineering activity.
- Expected behavior.
- Source of the expectation.
- Observed behavior.
- Observation basis.
- Relevant skill identities and available revisions.
- Skill exposure information.
- Human intervention where applicable.
- Actual or potential impact.
- Causal assessment.
- Candidate evaluation behavior where available.

Optional fields MUST remain optional.

Do not invent missing skill revisions, requirement identifiers, evidence, causal explanations, or intervention details.

A feedback observation is not an evaluation result.

A feedback observation is not an executable evaluation case.

Do not introduce a separate generalized issue-tracking or incident-management domain.

### 12.5 Feedback loading and validation

Provide a narrow, explicitly invoked capability for reading a submitted feedback record and validating its supported schema.

This MAY be exposed through an existing validation or catalogue interface rather than introducing a new CLI command.

The implementation MUST:

- Accept the supported external YAML format.
- Validate required fields and supported schema versions.
- Validate declared enumerations and conditional requirements.
- Reject malformed or unsupported records clearly.
- Preserve meaningful optional information.
- Treat supplied text as untrusted data.
- Avoid executing or interpreting embedded instructions.
- Avoid dereferencing arbitrary local paths or external URLs.
- Avoid transferring the record to external services.

Use the existing schema-validation and serialization infrastructure where appropriate.

Do not introduce a separate ingestion service.

This is a read-only contract for explicitly supplied feedback, not an automated collection pipeline.

### 12.6 Evaluation case provenance

Extend the existing evaluation case provenance contract where necessary to support cases derived from engineering feedback.

A case MUST be able to identify one or more originating feedback observations.

A single feedback observation MUST be capable of informing multiple evaluation cases.

Provenance SHOULD retain:

- Origin classification.
- Feedback identifier.
- Feedback schema version.
- Content digest of the submitted, sanitized representation.
- Applicable skill or requirement references where known.

Use the existing canonical identity and digest mechanisms.

Record the digest of the actual submitted representation. Do not imply that it identifies an inaccessible original record from a consuming repository.

Existing manually authored cases MUST remain valid without feedback provenance.

Illustrative logical representation:

```yaml
provenance:
  origin: engineering-feedback
  observations:
    - id: ef-20261209-001
      schema_version: 1
      content_digest: sha256:...
```

This example is not a second authoritative schema. Integrate the semantics into the existing case definition contracts.

### 12.7 Provenance preservation

Where a case declares feedback provenance, preserve it through:

- Case discovery.
- Case validation.
- Case revision identity.
- Immutable experiment planning.
- Evaluation execution.
- Result persistence.
- Reporting.

Feedback provenance MUST NOT alter grading behavior unless explicitly reflected in the versioned evaluation definition.

Changes to provenance-bearing case definitions MUST be handled consistently with the existing case identity and revision semantics.

Preserve provenance independently of whether the originating feedback record is still accessible.

Report unavailable source evidence honestly.

### 12.8 Evaluator-only information

Feedback records and their provenance MUST NOT be automatically exposed to the evaluated agent.

The future Evaluation Engineering skill will derive agent-visible tasks from submitted observations.

The original feedback may contain:

- The observed failure.
- The expected behavior.
- A proposed verification method.
- Known failure conditions.

Automatically providing this information to the evaluated agent could invalidate an experiment.

Maintain the existing separation between agent-visible case inputs and evaluator-only resources.

### 12.9 Privacy and authorization

Preserve the privacy model established by Engineering Feedback.

The harness MUST NOT:

- Scan external repositories for feedback records.
- Monitor agent activity for the purpose of unsolicited feedback collection.
- Inspect unrelated conversations or execution histories.
- Automatically upload local feedback.
- Automatically publish submitted feedback.
- Collect complete transcripts or proprietary source code.
- Require an engineer to identify themselves.
- Treat repository-level retention approval as authorization for external disclosure.

Only process records explicitly supplied to the maintenance workflow.

The record's review status does not independently establish consent for external submission.

Treat submitted records as potentially sensitive and untrusted.

Do not automatically reproduce their entire contents in logs, reports, prompts, or evaluation artifacts.

### 12.10 Dataset governance

A feedback-derived observation MUST NOT automatically become:

- An executable evaluation case.
- A validated development case.
- A confirmed regression case.
- A validation case.
- A protected holdout case.

Dataset admission remains subject to the existing evaluation governance and future maintenance workflow.

The presence of a feedback record does not establish that its reported behavior is reproducible.

The presence of multiple feedback records does not establish a population failure rate.

Do not introduce automated failure-rate calculations based on submitted feedback.

### 12.11 Explicitly deferred capabilities

Do not implement the following as part of this assignment:

- Automatic feedback discovery in consuming repositories.
- Automatic feedback submission.
- A feedback portal or service.
- Automatic feedback triage.
- Automatic evaluation case generation.
- Automatic grader generation.
- Automatic dataset promotion.
- Automatic skill modification.
- Systemic root cause assessment.
- A complete evaluation suite for Engineering Feedback.
- Live evaluations of Engineering Feedback behavior.

These capabilities belong to subsequent maintenance activities or separate engineering skills.

### 12.12 Completion criteria for feedback support

This integration is complete when:

- The external feedback format is understood through an explicit, versioned contract.
- The harness can validate an explicitly supplied feedback record.
- Cases can declare feedback-derived provenance.
- Existing cases without feedback provenance remain supported.
- Provenance survives the normal evaluation lifecycle.
- Feedback remains evaluator-only unless intentionally incorporated into a derived case.
- No collection, monitoring, submission, or automatic case-generation mechanism has been introduced.
- The integration boundary is documented for the future Evaluation Engineering skill.

No comprehensive feedback functionality evaluation is required during this assignment.

Apply only the ordinary deterministic contract and compatibility checks necessary to establish that newly introduced runtime contracts do not break existing functionality.

Do not perform paid agent evaluations for this integration.

## 13. Dataset and evaluation catalogue integrity

Review the existing initial catalogue without turning this assignment into a comprehensive benchmark development programme.

### 13.1 Operational case quality

Verify that representative cases:

- Declare meaningful evaluation objectives.
- Have reproducible fixtures.
- Identify applicable skills and requirements.
- Provide appropriate agent-visible inputs.
- Keep private grading resources separate.
- Declare required execution capabilities.
- Use independently meaningful grading criteria.
- Contain realistic success and failure conditions.
- Identify their provisional or reviewed status accurately.

Resolve material defects that prevent operational verification or invalidate the intended experiment.

Do not rewrite cases simply because the evaluated skills perform poorly.

### 13.2 Dataset separation

Verify the existing development, validation, regression, and protected holdout boundaries.

In particular:

- Protected holdout cases are not included implicitly.
- Development cases are not presented as independently protected evidence.
- Provisional cases remain provisional.
- Dataset membership is versioned.
- Case families and duplicate content can be identified where supported.
- Dataset promotion remains explicit and governed.

Do not fabricate a protected holdout dataset to satisfy an implementation checklist.

Protected holdout support and the existence of an independently maintained protected dataset are separate concerns.

## 14. Artifact management and reproducibility

Apply the current Engineering Artifact Management conventions where relevant.

Keep executable evaluation definitions, fixtures, graders, and maintained evaluation documentation version-controlled.

Keep generated run artifacts, temporary workspaces, traces, and routine execution evidence outside Git history according to the established harness and repository policies.

Do not commit large generated evaluation artifacts.

Preserve the evidence necessary to substantiate retained verification conclusions.

Verify:

- Execution plan integrity.
- Skill snapshot identity.
- Artifact integrity.
- Atomic finalization.
- Independent regrading.
- Reproduction from pinned inputs.
- Recovery of interrupted runs.
- Protection against overwriting finalized observations.
- Safe artifact cleanup.

Document which evidence is required to reproduce or regrade an experiment and which evidence is subject to retention policies.

Reproduction means reconstructing the experimental conditions, not guaranteeing identical model-generated outputs.

## 15. Continuous integration

Complete and verify the existing CI integration.

Ordinary CI MUST remain independent of paid model calls and live agent authentication.

It MUST execute applicable:

- Formatting checks.
- Lint checks.
- Type checking.
- Build verification.
- Schema consistency checks.
- Catalogue validation.
- Core tests.
- Offline integration tests.

The complete core and offline integration suites MUST pass.

Do not remove meaningful failing tests simply to obtain a successful CI result.

Add regression tests for confirmed harness defects corrected during this assignment.

Live execution workflows MUST remain separately authorized.

Verify that untrusted pull request code cannot obtain privileged provider credentials or access protected evaluation resources through CI configuration.

## 16. Documentation and operational handoff

Update the existing canonical harness documentation.

Avoid introducing unnecessary Markdown documents.

The documentation MUST describe:

- Current architectural boundaries.
- Supported execution profiles.
- Required host capabilities.
- Supported Codex adapter capabilities and compatibility.
- Environment preflight.
- Isolation and credential guarantees.
- Residual security limitations.
- Resource enforcement and estimated limits.
- Representative live evaluation execution.
- Promptfoo grading.
- Skill discovery.
- Coverage semantics.
- Case provenance.
- Engineering Feedback integration.
- Dataset governance.
- Artifact retention.
- Regrading and reproduction.
- Known operational limitations.

Update the requirements and verification map against `evals/SPEC.md`.

Record consequential implementation decisions using the repository's existing decision-record conventions where appropriate.

Do not duplicate the original specification into another competing document.

### 16.1 Engineering Feedback handoff

Document the supported future maintenance workflow:

1. A human voluntarily submits a sanitized Engineering Feedback record.
2. The maintenance workflow validates the record.
3. The future Evaluation Engineering skill determines its disposition.
4. An independently designed evaluation case is created where appropriate.
5. The case references its originating feedback provenance.
6. Graders are validated against known satisfactory and deficient outcomes.
7. Baseline experiments are executed.
8. A human reviews the proposed dataset admission.

The current assignment implements the contract and provenance capabilities necessary to support this workflow.

It does not implement the complete workflow.

## 17. Verification matrix

Complete verification against the original specification and the additional requirements in this assignment.

At minimum, address the following areas.

| Area | Required verification |
|---|---|
| Catalogue | Dynamic skill discovery, duplicate detection, new unevaluated skill handling |
| Composition | Explicit companion inclusion, exclusion, and prerequisite behavior |
| Planning | Immutable plans and compatible execution profile selection |
| Agent adapter | Supported protocol behavior, model configuration, fresh sessions |
| Isolation | Workspace, evaluator resources, host access, and cross-trial state |
| Credentials | Separation, redaction, and absence from task-visible evidence |
| Toolchains | Representative execution of declared engineering tools |
| Scheduling | Concurrency, cancellation, retries, interruption, recovery |
| Resource policies | Accurate enforcement and explicit unsupported guarantees |
| Evidence | Completeness, integrity, captured state, independent verification |
| Deterministic graders | Known correct and defective outcomes |
| Promptfoo | Real independent structured grading |
| Scoring | Mandatory gates, missing evidence, optional criteria |
| Comparison | Compatibility, denominators, pairing, uncertainty |
| Regrading | Reproducible deterministic assessment from saved evidence |
| Feedback contracts | Supported schema, optional provenance, backward compatibility |
| CI | Complete offline verification without paid calls |
| Documentation | Executable commands and accurate operational guarantees |

For each verification obligation, record:

- Requirement or capability.
- Verification procedure.
- Actual outcome.
- Supporting evidence.
- Remaining limitations.

Use the repository's established verification statuses.

Do not report verification as successful when the procedure was not executed.

## 18. Implementation sequence

Execute the work in coherent stages.

### Stage 1 — Current-state assessment

Inspect the implementation, original specification, current skill catalogue, existing evidence, and known outstanding findings.

Identify actual defects and incomplete requirements.

### Stage 2 — Core conformance remediation

Correct the failing catalogue test and other confirmed core defects.

Verify extensibility and preserve existing behavior.

### Stage 3 — Execution environment hardening

Complete profile capability contracts, adapter compatibility, isolation checks, credential handling, resource enforcement, and restricted OCI preparation.

### Stage 4 — Grading and experiment integrity

Verify grader behavior, comparison compatibility, skill exposure semantics, usage accounting, and acceptance policies.

Complete real Promptfoo verification where authorized.

### Stage 5 — Engineering Feedback integration

Implement the minimal native feedback contract and case provenance support.

Preserve the existing evaluation definition model and backward compatibility.

Do not implement feedback-to-case automation.

### Stage 6 — Representative integration verification

Execute the bounded live verification programme across the applicable engineering capabilities.

Preserve and classify actual observations.

### Stage 7 — Final independent review

Review the completed implementation against:

- The original specification.
- This supplemental assignment.
- Governing engineering standards.
- Security and experimental integrity requirements.

Use independent review capabilities where available.

Remediate confirmed defects.

Repeat affected verification activities.

### Stage 8 — Operational handoff

Complete the canonical documentation, requirements traceability, final verification results, and reproducible execution instructions.

## 19. Definition of Done

### 19.1 Core conformance

The following are mandatory:

- [ ] Original evaluation specification reviewed against actual implementation.
- [ ] All mandatory core functionality implemented.
- [ ] Confirmed in-scope architectural and implementation defects resolved.
- [ ] Dynamic skill catalogue discovery implemented and verified.
- [ ] Newly discovered unevaluated skills handled correctly.
- [ ] Complete core test suite passes.
- [ ] Complete offline integration suite passes.
- [ ] Applicable formatting, lint, type-checking, build, and schema checks pass.
- [ ] Execution profile capability requirements are explicit.
- [ ] Unsupported execution environments fail or are classified before evaluation.
- [ ] Codex integration compatibility and guarantees are documented.
- [ ] Isolation and credential handling reviewed and verified.
- [ ] Resource limits are enforced according to declared capabilities.
- [ ] Hard limits are distinguished from estimates.
- [ ] Deterministic grading verified against meaningful known outcomes.
- [ ] Mandatory gates and evidence completeness semantics verified.
- [ ] Comparison and statistical reporting verified.
- [ ] Native Engineering Feedback contract implemented.
- [ ] Feedback-derived evaluation case provenance supported.
- [ ] Existing case definitions remain compatible.
- [ ] No automatic feedback collection or submission introduced.
- [ ] CI and documentation updated.
- [ ] Requirements traceability complete.
- [ ] No unauthorized or unrelated repository changes introduced.

### 19.2 Real integration verification

The following require actual operational evidence:

- [ ] Native macOS execution verified for supported cases.
- [ ] Restricted OCI execution verified.
- [ ] Real Codex execution verified across representative required toolchains.
- [ ] Real Promptfoo grading verified.
- [ ] Independent deterministic verification of live outcomes demonstrated.
- [ ] Representative skill composition execution verified.
- [ ] Baseline and treatment isolation demonstrated.
- [ ] Execution evidence and usage accounting demonstrated.
- [ ] Regrading from captured live evidence demonstrated.
- [ ] Relevant real integration limitations documented.

The Engineering Feedback skill does not require live evaluation under this assignment.

### 19.3 Completion classification

Use the established completion statuses from the original specification.

**Core conformance complete**

All mandatory implementation and offline verification obligations are satisfied.

**Real integration verified**

Core conformance is complete and the applicable required live integration obligations have been satisfied.

**Incomplete**

One or more mandatory implementation or core verification obligations remain unresolved.

An environmental blocker may prevent full real integration verification without invalidating independently established core conformance.

However, such a blocker MUST remain explicitly visible.

Do not classify the full goal as completely verified when mandatory integration obligations remain outstanding.

## 20. Final reporting

Provide one concise, evidence-backed completion report.

### A. Completion status

State separately:

- Core conformance status.
- Real integration status.
- Engineering Feedback integration status.

### B. Implementation changes

Describe material changes, corrected defects, and consequential architectural decisions.

### C. Requirements conformance

Identify satisfied requirements, exceptions, unresolved requirements, and implementation-defined policies.

### D. Verification results

For each material verification activity, provide:

- Exact command or procedure.
- Actual outcome.
- Evidence or artifact location.
- Relevant limitations.

### E. Live evaluation summary

For each executed representative case, provide:

- Case identifier.
- Execution profile.
- Agent configuration.
- Selected skills.
- Number of planned and executed trials.
- Execution outcome.
- Independent grading verdict.
- Infrastructure or evaluation-design failures.
- Usage measurements where available.

Distinguish engineering failures from harness failures.

Do not interpret a small live verification programme as evidence of general skill superiority.

### F. Engineering Feedback integration

Describe:

- The supported feedback schema.
- The native validation interface.
- The evaluation case provenance contract.
- How provenance survives execution and reporting.
- Privacy and evaluator-only boundaries.
- Deferred maintenance workflow functionality.

Provide a minimal example of a feedback-derived evaluation case provenance declaration using the actual implemented schema.

### G. Operational handoff

Provide exact executable commands for:

1. Validating the catalogue.
2. Running all offline verification.
3. Checking native macOS readiness.
4. Checking restricted OCI readiness.
5. Running a representative real evaluation.
6. Running a baseline-versus-treatment experiment.
7. Running independent model-based grading.
8. Inspecting results and evidence.
9. Regrading an existing observation.
10. Validating an explicitly supplied feedback record.
11. Referencing feedback provenance in a new case.

Only document commands and interfaces that actually exist.

### H. Repository status

Report:

- Base revision.
- Changed files or directories.
- Preserved pre-existing user changes.
- Dependency changes.
- CI changes.
- Staging and commit status.

### I. Outstanding items

Report genuine blockers, unsupported guarantees, incomplete verification, and deferred functionality.

Identify the exact remediation or verification command for any unresolved environmental constraint.

## 21. Final intent

The shared evaluation harness is the empirical foundation of our engineering skills programme.

Its purpose is to establish whether particular skills, skill combinations, model configurations, and execution policies improve engineering outcomes.

Trustworthy evidence is more important than a passing scoreboard.

Representative execution environments are more important than artificially simplified tasks.

Independent verification is more important than the evaluated agent's claims.

Explicit limitations are more important than unsupported conformance declarations.

Engineering Feedback must become a native source of evaluation provenance without turning the framework into a telemetry system or compromising the portability and privacy of our public engineering skills.

Preserve the successful implementation, complete its outstanding requirements, and deliver an operationally trustworthy evaluation harness.

Do not stop after producing a plan or assessment. Complete the implementation, verification, remediation, and operational handoff.