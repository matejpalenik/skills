# Shared Engineering Evaluation Harness — Implementation Specification

**Status:** Approved for implementation  
**Version:** 1.0  
**Target:** Engineering Framework Maintenance Repository  
**Execution mode:** Autonomous implementation  
**Scope:** Complete, operational shared evaluation harness

## 0. Implementation directive

Implement the shared evaluation harness described in this specification within the maintenance repository.

This is an implementation assignment, not a request for architectural advice, a proposal, a proof of concept, or a partial implementation.

The intended outcome is a production-quality, maintainable evaluation framework that allows us to systematically measure, compare, regress, and improve our engineering skills and, subsequently, composed software factory workflows.

Complete the implementation, tests, documentation, initial evaluation cases, and operational verification within the same assignment.

You MUST:

- Inspect the existing repository, engineering standards, skills, tooling, and architectural conventions before making changes.
- Apply the General Engineering Standards and applicable TypeScript Engineering Standards throughout the implementation.
- Use the existing specialist skills where appropriate.
- Preserve existing user changes and unrelated repository functionality.
- Resolve ordinary implementation decisions autonomously within the boundaries of this specification.
- Verify implementation assumptions against actual installed dependencies, official documentation, and executable interfaces.
- Continue through implementation, verification, independent review where supported, and remediation.
- Maintain concise implementation progress and requirements traceability.
- Report unresolved blockers and incomplete verification accurately.

Do not stop after producing a technical design or implementation plan.

Do not introduce placeholder implementations, simulated production integrations, speculative abstractions, or TODOs in required execution paths.

Do not weaken the engineering standards or evaluation criteria to make the implementation appear compliant.

Do not modify, publish, commit, push, or merge unrelated work. Do not automatically modify the skills under evaluation in response to evaluation failures.

### 0.1 Normative language

The key words MUST, MUST NOT, REQUIRED, SHOULD, SHOULD NOT, RECOMMENDED, MAY, and OPTIONAL are interpreted in accordance with RFC 2119 and RFC 8174.

Where behavior is implementation-defined, select an appropriate policy, document the decision, and verify the resulting behavior.

The repository's governing engineering standards remain applicable. Where a genuine conflict exists between this specification and a governing standard, identify and resolve it explicitly according to the established precedence rules. Do not silently disregard either requirement.

## 1. Problem statement

We maintain a collection of reusable engineering skills intended to improve the quality and reliability of software engineering performed by coding agents.

The skills currently cover:

| Skill | Responsibility |
|---|---|
| General Engineering Standards | Language-independent engineering requirements |
| TypeScript Engineering Standards | TypeScript-specific engineering requirements |
| Python Engineering Standards | Python-specific engineering requirements |
| Technical Design | Production of traceable, verifiable technical designs |
| Formal Verification | Mathematical verification of critical system properties |
| Property-based Verification | Verification of implementation properties and invariants |
| Application Verification | Verification of observable application behavior |
| Debugging | Systematic investigation and resolution of defects |

The actual skill identifiers and locations MUST be discovered from the repository. The names above describe their responsibilities and MUST NOT be treated as authoritative filesystem paths.

Currently, the effectiveness of these skills cannot be established systematically without executing coding agents against controlled engineering tasks and independently assessing their behavior and outputs.

We require a shared evaluation harness capable of answering the following questions:

1. Does a skill improve the probability that an engineering task succeeds?
2. Does the agent comply with the applicable engineering requirements?
3. Does the agent invoke the correct skills under appropriate conditions?
4. Does the agent avoid unnecessary skills and procedures?
5. Does a modification to a skill introduce regressions?
6. Does combining multiple skills improve or degrade engineering outcomes?
7. What execution costs, latency, and operational overhead result from using the skills?
8. Which failures indicate problems with the skill, agent, runtime, task definition, grader, or execution environment?

The harness MUST evaluate observable behavior and resulting environmental state, rather than relying solely on the agent's final response or self-assessment.

## 2. First-principles design objectives

The underlying system consists of a nondeterministic agent operating within a controlled environment and a separate evaluation system assessing its behavior.

The harness MUST preserve this distinction.

The agent is the system under evaluation. It MUST NOT control evaluation criteria, determine its own final grade, modify hidden tests, or declare that an evaluation has passed.

The evaluation harness owns:

- Experimental configuration.
- Input selection.
- Environment preparation.
- Skill exposure.
- Execution scheduling.
- Evidence collection.
- Grading.
- Result aggregation.
- Comparison.
- Acceptance decisions.

The agent owns the engineering task execution within the permissions granted by the harness.

The same declared inputs MUST produce the same execution plan. The same captured evidence and deterministic grading configuration MUST produce the same deterministic grades.

Agent-generated outcomes are not assumed to be deterministic.

### 2.1 Goals

The implementation MUST provide:

- A reusable evaluation runtime supporting all existing and future engineering skills.
- Execution of real coding-agent sessions.
- Individual skill, skill composition, and end-to-end engineering task evaluations.
- Controlled experiments with and without skills.
- Immutable, identifiable skill snapshots.
- Isolated trial workspaces.
- Independent deterministic and model-based grading.
- Human grading and calibration workflows.
- Version-controlled evaluation definitions.
- Dataset lifecycle management.
- Repeated trials and statistical comparison.
- Explicit execution, resource, and budget limits.
- Structured, machine-readable evaluation evidence.
- Local development and CI execution.
- Regrading and reproduction workflows.
- Structured failure records suitable for future process assessments.
- Initial executable evaluation cases for every existing engineering skill.

### 2.2 Non-goals

The following are explicitly out of scope:

- A distributed software factory runtime.
- Symphony integration.
- Jira, Linear, or GitHub Issues integration.
- A persistent database server.
- Distributed job scheduling.
- A hosted evaluation service.
- A custom web dashboard.
- Automatic modification or optimization of engineering skills.
- Automatic promotion of evaluation cases into protected datasets.
- Model fine-tuning.
- A full process assessment engine.
- A general-purpose workflow execution language.
- Implementations of additional coding-agent adapters without a current operational requirement.

The architecture MUST permit future integration with these capabilities without requiring their implementation now.

## 3. Reference architecture

### 3.1 Logical components

The system MUST contain the following cohesive responsibilities.

| Component | Responsibility |
|---|---|
| Skill Catalogue | Discover, validate, identify, and snapshot available skills |
| Evaluation Catalogue | Discover and validate evaluation cases, suites, and datasets |
| Configuration Loader | Resolve, normalize, and validate configuration |
| Experiment Planner | Expand evaluation definitions into immutable execution plans |
| Evaluation Coordinator | Own execution lifecycle, scheduling, concurrency, and cancellation |
| Workspace Manager | Prepare isolated and reproducible trial environments |
| Agent Runner | Execute agents through a provider-specific adapter |
| Evidence Collector | Capture normalized execution events, artifacts, and environmental outcomes |
| Grading Engine | Execute independent graders against captured evidence |
| Result Aggregator | Calculate trial, case, suite, and experiment results |
| Comparison Engine | Compare compatible evaluation runs and detect regressions |
| Acceptance Policy | Determine whether configured evaluation gates are satisfied |
| Artifact Store | Persist execution evidence and evaluation records |
| Reporting Layer | Provide human-readable and machine-readable reports |
| CLI | Provide operator-facing application entry points |

The evaluation coordinator MUST be the authoritative owner of mutable scheduling state.

Agent adapters and graders MUST NOT independently schedule additional evaluation trials.

### 3.2 Execution pipeline

The normative execution pipeline is:

1. Load and validate configuration.
2. Discover skills and evaluation definitions.
3. Resolve immutable inputs.
4. Construct an experiment execution plan.
5. Validate environment capabilities and required resources.
6. Reserve execution capacity and applicable budgets.
7. Prepare a fresh trial workspace.
8. Expose only the declared agent-visible inputs.
9. Execute the agent.
10. Capture and finalize execution evidence.
11. Execute independent graders.
12. Calculate and persist the trial result.
13. Aggregate results across planned trials.
14. Evaluate configured acceptance policies.
15. Generate reports and failure records.

Execution, grading, and reporting MUST be independently identifiable stages.

### 3.3 Architectural boundaries

Use the repository's existing feature-first, domain-driven architecture.

The domain layer MUST own evaluation concepts, invariants, lifecycle transitions, comparison semantics, and acceptance policies.

The application layer MUST own orchestration and application use cases, with explicit outbound ports.

The infrastructure layer MUST implement filesystem access, subprocess execution, sandbox integration, Codex integration, Promptfoo integration, and other external dependencies.

The CLI MUST invoke application use cases rather than implement domain behavior.

Domain logic MUST NOT depend on:

- Promptfoo.
- Codex SDKs or CLI-specific types.
- Filesystem APIs.
- Subprocess APIs.
- Environment variables.
- CLI frameworks.
- Vendor-specific model identifiers or response formats.

Use explicit dependency injection and a composition root.

Apply the existing TypeScript Engineering Standards, including cohesive services, strict typing, encapsulated domain behavior, native private fields where applicable, explicit error contracts, immutable value objects, and narrow interfaces.

Avoid anemic domain models, unstructured utility collections, service locators, and premature generic frameworks.

## 4. Technology decisions

### 4.1 Implementation language

Implement the harness in modern TypeScript.

Use the supported Node.js version, package manager, module format, testing framework, linting configuration, and formatting conventions established by the repository.

If these conventions do not exist, select currently supported tooling appropriate to a maintainable TypeScript application and document the decision.

Python evaluation fixtures and supporting verification scripts MAY use Python where required to evaluate the Python skill or Python applications. The shared harness itself MUST remain TypeScript.

### 4.2 Promptfoo

Use Promptfoo through its supported Node API as an evaluation infrastructure dependency.

Use Promptfoo where appropriate for:

- Model-based rubric evaluation.
- Structured assertion integration.
- Supported model provider integrations.
- Evaluation result interoperability.
- Optional export to its existing reporting capabilities.

Promptfoo MUST NOT become the authoritative source of evaluation definitions, run lifecycle state, skill identity, evidence storage, or acceptance decisions.

The framework MUST own its canonical evaluation contracts independently of Promptfoo.

Native deterministic graders SHOULD execute directly through the harness where doing so is simpler and more reliable.

Implement a narrow Promptfoo infrastructure adapter. Pin the dependency version and verify its actual public API before implementation.

Disable implicit caching of fresh agent trials and independent judge trials where caching would invalidate experimental results.

Do not permit Promptfoo to introduce a second independent agent scheduler, unbounded concurrency, uncontrolled retries, or automatic remote publication.

All model-based grading MUST remain subject to the harness's execution policies and budgets.

### 4.3 Coding agent integration

Implement Codex as the first real coding-agent adapter.

Prefer the supported non-interactive Codex execution interface with structured event output, such as `codex exec --json`, provided that it satisfies the required execution and evidence contracts.

Use the installed Codex version and official documentation to establish the supported invocation, skill discovery, authentication, sandboxing, model selection, and event schema.

Do not implement the Codex app-server protocol merely because Symphony uses it. Use it only if required capabilities cannot be implemented reliably through the simpler non-interactive interface.

The architecture MUST support adding alternative coding-agent adapters without changing the evaluation domain.

Provide a deterministic scripted test adapter for offline testing of the harness.

The scripted adapter MUST be clearly distinguished from real agent execution in all results and reports.

### 4.4 Persistence

Use version-controlled evaluation definitions and a local filesystem-backed artifact store.

Do not introduce a database server.

The artifact storage abstraction MUST support immutable evidence, atomic publication, integrity verification, run discovery, comparison, and controlled retention.

Do not build an ORM or general-purpose persistence framework.

## 5. Core domain model

Define explicit domain concepts with documented identities, invariants, relationships, and lifecycle responsibilities.

The following names describe logical concepts. Adapt implementation names to the repository's standards where justified.

### 5.1 Skill Definition

A discovered engineering skill.

Required information:

- Stable skill identifier.
- Display name.
- Description.
- Manifest location.
- Applicable language or engineering responsibility.
- Declared dependencies, where present.
- Discovery and validation status.

The skill catalogue MUST use the actual skill manifests and MUST NOT maintain a second manually synchronized copy of the skill descriptions.

### 5.2 Skill Snapshot

An immutable representation of a skill at a specific revision.

Required information:

- Skill identifier.
- Content digest.
- Source revision, when available.
- Complete file manifest.
- Individual file digests.
- Snapshot schema version.

The snapshot MUST include the skill's instructions and relevant bundled references, scripts, templates, and assets.

Hash relative paths and file contents using a documented canonical algorithm based on SHA-256.

Two snapshots with different relevant contents MUST have different identities.

Modification timestamps MUST NOT determine content identity.

When evaluating uncommitted changes, calculate the snapshot from the actual selected contents and record that the source was dirty.

### 5.3 Evaluation Case

A versioned engineering task with declared success criteria.

Required information:

- Stable case identifier.
- Definition version and content digest.
- Title and description.
- Evaluation purpose.
- Dataset membership.
- Target skills and requirement references.
- Evaluation level.
- Agent-visible task.
- Workspace fixture specification.
- Skill exposure requirements.
- Grader definitions.
- Expected observable outcomes.
- Applicable resource limits.
- Tags and provenance.
- Review status.

Cases MUST define desired behavior independently of a specific implementation unless the behavior itself is an engineering requirement.

### 5.4 Dataset

A versioned collection of evaluation cases and their membership metadata.

Required information:

- Stable dataset identifier.
- Dataset category.
- Version and content digest.
- Case references.
- Ownership and provenance.
- Admission and review status.

Dataset definitions MUST distinguish development, validation, regression, and protected holdout usage.

### 5.5 Evaluation Variant

An experimental treatment applied to a case.

Examples:

- No custom engineering skills.
- General Engineering Standards only.
- General Engineering Standards plus the applicable language skill.
- Standards plus a selected specialist skill.
- Full applicable skill composition.
- Previous version of a skill.
- Candidate version of a skill.

A variant MUST define the exact skill contents, instruction exposure, routing mode, agent configuration, and any intentional experimental differences.

### 5.6 Execution Profile

A named, validated configuration for evaluation execution.

Required information:

- Agent adapter.
- Model and reasoning configuration.
- Sandbox policy.
- Network policy.
- Timeout policy.
- Concurrency limits.
- Trial count.
- Retry policy.
- Grading configuration.
- Budget limits.
- Artifact retention policy.

Execution profiles MUST be version-controlled where they do not contain secrets.

### 5.7 Experiment

A collection of evaluation cases, variants, and repeated trials used to investigate a declared evaluation objective.

An experiment MUST identify:

- Evaluation objective.
- Selected dataset and cases.
- Variants.
- Execution profile.
- Number of planned trials.
- Comparison design.
- Applicable acceptance policy.

### 5.8 Execution Plan

An immutable, fully resolved description of an experiment before execution begins.

The plan MUST contain:

- Experiment identifier.
- Canonical plan digest.
- Exact case revisions.
- Exact skill snapshots.
- Resolved configuration.
- Planned trial identities.
- Planned grading configuration.
- Execution ordering or scheduling seed.
- Applicable limits.
- Relevant environment requirements.

Once execution begins, changes to source skills, cases, graders, or profiles MUST NOT alter the existing plan.

### 5.9 Evaluation Trial

One planned execution of a case under one variant.

Required identity:

- Run identifier.
- Case identifier and revision.
- Variant identifier.
- Repetition index.
- Execution plan identity.

A trial represents one experimental observation.

A retry caused by an infrastructure failure is an execution attempt within a trial, not an additional statistical repetition.

### 5.10 Execution Attempt

One attempt to execute a planned trial.

Required information:

- Trial identifier.
- Attempt number.
- Workspace identifier.
- Start and end timestamps.
- Agent identity.
- Execution status.
- Termination reason.
- Evidence references.
- Resource usage.

Attempts MUST remain individually auditable.

### 5.11 Evidence Record

An immutable reference to an observed execution event, artifact, environmental state, or verification result.

Required information:

- Evidence identifier.
- Evidence type.
- Originating trial or grading execution.
- Source.
- Content digest.
- Artifact reference.
- Relevant timestamps.
- Availability and completeness status.

Evidence MUST distinguish observed facts from agent assertions.

### 5.12 Grader Definition and Grader Result

A grader definition describes an independently executed assessment.

Required grader information:

- Stable grader identifier.
- Grader version.
- Grader type.
- Assessment dimension.
- Input evidence requirements.
- Applicable criteria.
- Whether the criterion is mandatory.
- Scoring policy.

A grader result MUST identify:

- Grader definition and version.
- Execution status.
- Verdict.
- Numeric score, where applicable.
- Evidence references.
- Concise assessment rationale.
- Error information, where applicable.

### 5.13 Evaluation Result

The finalized assessment of a trial.

It MUST distinguish:

- Agent execution outcome.
- Evaluation verdict.
- Mandatory gate outcomes.
- Individual criterion results.
- Dimension-level scores.
- Resource measurements.
- Evidence completeness.
- Failure classification.

A successful process exit does not imply a successful evaluation.

### 5.14 Failure Record

A structured description of a failure suitable for future process assessment.

Required information:

- Run, case, variant, trial, and attempt identifiers.
- Skill revisions.
- Expected behavior.
- Observed behavior.
- Failed requirements or criteria.
- Failure classification.
- Supporting evidence.
- Operational impact, where known.
- Root cause status.
- Candidate corrective action, if identified.

An inferred cause MUST be distinguished from an independently established root cause.

### 5.15 Identifiers and serialization

Use stable, strongly typed domain identifiers and immutable values in accordance with the governing standards.

Use explicit, versioned serialization contracts at persistence boundaries.

Generate or maintain machine-readable schemas from canonical runtime contracts without introducing competing definitions.

Reject duplicate identities, invalid references, unsupported schema versions, and non-canonical or ambiguous inputs.

## 6. Repository structure and ownership

Inspect the existing repository and integrate the harness into its maintenance structure.

A suitable logical layout is:

```
  evals/
    README.md
    SPEC.md
    package.json
    src/
      feature/
        skill-catalogue/
        evaluation-catalogue/
        experiment/
        execution/
        grading/
        evidence/
        comparison/
        reporting/
      shared/
      bootstrap/
      cli/
    cases/
      general-engineering/
      typescript/
      python/
      technical-design/
      formal-verification/
      property-based-verification/
      application-verification/
      debugging/
      composition/
    datasets/
    profiles/
    fixtures/
    schemas/
    tests/
    artifacts/
```

This layout is illustrative. Existing repository conventions take precedence over the literal directory names.

Requirements:

- Evaluation definitions MUST be separated from runtime implementation.
- Agent-visible inputs MUST be separated from private evaluator inputs.
- Reusable fixtures MUST have clear ownership.
- Generated artifacts MUST be excluded from Git by default.
- Skill source files MUST remain in their established canonical locations.
- Do not copy engineering standards into evaluation definitions merely for convenience.
- Protected holdout cases and private reference answers MUST NOT be committed to a repository visible to agents being evaluated or agents modifying the skills.

Create one authoritative harness specification, one operational README, and reusable case-authoring guidance.

Avoid proliferation of design documents, temporary plans, implementation summaries, and duplicate specifications.

## 7. Evaluation definition contract

Evaluation cases MUST be declarative, versioned, independently discoverable, and executable through the shared harness.

An evaluation case SHOULD be represented by a directory containing a manifest and referenced resources.

Illustrative structure:

```
cases/typescript/optimistic-concurrency/
  case.yaml
  task.md
  evaluation/
    rubric.yaml
    expected-properties.yaml
    tests/
```

Reusable application fixtures SHOULD reside outside individual case directories when multiple cases use them.

The agent MUST NOT receive the entire case directory.

### 7.1 Case manifest

The following represents the required logical configuration contract.

```
schemaVersion: 1
id: typescript.optimistic-concurrency
title: Preserve aggregate invariants under concurrent updates
level: individual-skill

targets:
  skills:
    - typescript
  requirements:
    - skill: typescript
      id: ACTUAL_REQUIREMENT_ID

task:
  path: task.md

fixture:
  kind: local
  ref: typescript/bank-account

routing:
  mode: explicit

graders:
  - id: functional-correctness
    kind: command
    dimension: outcome
    required: true
    config:
      commandRef: verification.hidden-tests

  - id: concurrency-architecture
    kind: rubric
    dimension: style
    required: false
    config:
      rubricRef: evaluation/rubric.yaml

tags:
  - typescript
  - concurrency
  - aggregate

review:
  status: draft
```

Use actual discovered skill identifiers and requirement identifiers in implemented cases.

The exact serialized structure MAY differ where required by existing conventions, but all logical information and validation requirements MUST be supported.

### 7.2 Validation requirements

Reject:

- Duplicate case or grader identifiers.
- Unknown skill references.
- Unknown requirement references where requirement catalogues are available.
- Missing task, fixture, rubric, or verification resources.
- Unsupported grader types.
- Invalid scores or thresholds.
- Conflicting routing configurations.
- Invalid dataset membership.
- Filesystem paths escaping declared roots.
- Unknown configuration fields, unless explicitly reserved for a documented extension mechanism.
- Cases without meaningful evaluation criteria.

Validation MUST occur before agent execution or paid model calls.

### 7.3 Requirement traceability

Map evaluation criteria to applicable engineering requirement identifiers where those identifiers exist.

Do not invent identifiers for requirements that lack them.

For unnumbered requirements, use stable references to the relevant skill section and record the evaluated skill digest.

Provide a coverage report that identifies:

- Requirements with evaluation coverage.
- Requirements without evaluation coverage.
- Requirements assessed deterministically.
- Requirements assessed through qualitative judgment.
- Requirements for which existing evidence is insufficient.

Do not claim complete standards coverage merely because every skill has at least one evaluation case.

## 8. Dataset governance

Implement four dataset categories.

### 8.1 Development

Used for active improvement of skills, prompts, graders, and runtime behavior.

Cases MAY be inspected and iterated upon by skill developers.

Results MUST NOT be presented as an unbiased estimate of generalization performance.

### 8.2 Validation

Used to compare candidate skill revisions and evaluate improvements on cases not used for direct optimization.

Validation cases SHOULD remain separate from routine skill development.

Repeated use of validation results for optimization MUST be recognized as increasing the risk of overfitting.

### 8.3 Regression

Contains previously established failures and critical behaviors that MUST remain reliable.

Regression cases MAY be visible to developers.

Regression cases SHOULD identify their originating failure or engineering requirement.

### 8.4 Protected holdout

Used for infrequent, controlled assessment of generalization.

The harness MUST support loading holdout datasets from a separately controlled source.

Holdout cases, private graders, reference answers, and detailed failure evidence MUST be inaccessible to the agent under evaluation and to routine automated skill-improvement workflows.

Protected holdout execution MUST require explicit operator selection.

The harness MUST NOT silently include holdout cases in default development, regression, or CI execution.

Do not fabricate an independently protected holdout dataset during this implementation. Provide the required infrastructure and document the process for establishing one through human-reviewed, separately controlled authoring.

### 8.5 Membership and leakage controls

Dataset membership MUST be explicit and versioned.

Detect duplicate case content and overlapping fixture/task families across development and protected assessment datasets where possible.

Different prompts or case identifiers describing substantially the same task MUST NOT automatically be considered independent examples.

Support case-family metadata for related variants and contamination assessment.

Dataset promotion MUST be explicit and human-controlled.

Agent-generated cases MUST initially be marked as draft or provisional unless independently reviewed.

## 9. Evaluation modes

Support three evaluation levels.

### 9.1 Individual skill evaluation

Evaluate the contribution of an individual skill.

The harness MUST permit prerequisite skills where necessary while preserving a controlled comparison.

For example, to measure the contribution of the TypeScript skill:

- Control: General Engineering Standards.
- Treatment: General Engineering Standards plus TypeScript Engineering Standards.

The difference between control and treatment MUST be recorded.

### 9.2 Skill composition evaluation

Evaluate combinations of skills working together.

Assess:

- Correct applicability.
- Instruction compatibility.
- Prerequisite handling.
- Preservation of context.
- Correct sequencing where required.
- Appropriate verification depth.
- Avoidance of redundant work.
- Overall engineering outcomes.

Support explicit inclusion and exclusion of individual skills to enable ablation studies.

### 9.3 End-to-end evaluation

Execute realistic engineering tasks in isolated repositories and independently verify the resulting change.

The initial implementation MUST support the necessary case, runner, evidence, and grading contracts.

A separate software factory runtime is not required.

Future factory adapters MUST be able to return the same canonical execution evidence and outcomes without requiring a redesign of the evaluation system.

## 10. Skill exposure and routing

The harness MUST distinguish the availability of a skill from evidence that the agent actually invoked it.

Support the following routing modes:

| Mode | Behavior |
|---|---|
| Disabled | No selected custom skills are exposed |
| Explicit | The task requests use of specified available skills |
| Automatic | Selected skills are discoverable, but the task does not name them |

Automatic routing evaluations MUST NOT reveal the expected skill selection in the agent-visible task.

The expected selection MUST reside in evaluator-only criteria.

Support both positive and negative triggering cases.

The harness MUST distinguish:

- Skill available.
- Skill invocation requested.
- Skill instruction access observed.
- Skill-associated behavior observed.
- Skill invocation unobservable.

Do not infer skill invocation solely because a task succeeded or the agent claimed to have used the skill.

If the adapter does not provide authoritative invocation events, document the limitations and grade only defensible observable evidence. Skill-file reads MAY provide supporting evidence but do not necessarily establish full skill adherence.

### 10.1 Baseline contamination

The control variant MUST NOT receive the custom skill contents through:

- Parent-directory instruction discovery.
- User-global skills.
- Repository instruction files generated specifically for the treatment.
- Plugin configuration.
- MCP tools that expose the evaluated skills.
- Previous agent sessions.
- Shared agent state.
- Evaluation rubrics.
- Hidden test files.

Ordinary project instructions that are intentionally held constant across variants MAY remain available.

The harness MUST record any remaining adapter-provided default behavior that cannot be disabled.

If a clean comparison cannot be established, mark the experiment as contaminated or unsuitable for causal attribution.

## 11. Configuration contract

Support version-controlled configuration and named execution profiles.

Configuration precedence:

1. Explicit CLI overrides.
2. Selected execution profile.
3. Repository-level harness configuration.
4. Documented defaults.

Environment variables MAY resolve explicitly declared environment-dependent settings and secret references.

Arbitrary environment variables MUST NOT silently alter experimental behavior.

Validate and record effective configuration before execution.

### 11.1 Required configuration groups

Support the following logical groups:

- Skill discovery roots.
- Evaluation case roots.
- Dataset sources.
- Agent configuration.
- Workspace and sandbox policy.
- Execution limits.
- Grader configuration.
- Budget policy.
- Evidence and artifact policy.
- Reporting and acceptance policy.

### 11.2 Default operational profile

Provide conservative defaults appropriate to local development.

Recommended initial defaults:

| Setting | Default |
|---|---|
| Agent concurrency | 1 |
| Grader concurrency | 1 |
| Development repetitions | 1 |
| Comparison repetitions | 3, explicitly configurable |
| Agent execution timeout | 15 minutes |
| Agent inactivity timeout | 5 minutes |
| Grader timeout | 5 minutes |
| Infrastructure retries | At most 1 |
| Live model execution | Explicit opt-in |
| Network access for task commands | Disabled |
| Protected holdout execution | Disabled |
| Artifact publication | Local only |
| Automatic skill modification | Disabled |

Timeouts and resource limits MUST be configurable for tasks requiring different operational characteristics.

The selected values are initial engineering defaults, not claims about statistically sufficient sample sizes or universally appropriate limits.

### 11.3 Model configuration

The model and reasoning effort MUST be configurable.

Do not hardcode a model identifier or assume that a model label in the Codex interface corresponds to a particular API identifier.

Resolve supported values against the actual installed adapter and provider capabilities.

Record requested and effective values independently where observable.

Unsupported settings MUST fail validation or be explicitly reported as unverifiable. Do not silently fall back to another model.

## 12. Orchestration and state management

### 12.1 Run lifecycle

Support the following logical run states:

```
planned
  -> running
  -> finalizing
  -> completed
```

Alternative terminal states:

```
cancelled
failed
interrupted
```

A run may complete successfully as an execution operation while containing failed evaluations.

### 12.2 Trial lifecycle

Support the following logical trial lifecycle:

```
pending
  -> preparing
  -> executing
  -> collecting
  -> grading
  -> finalized
```

Support explicit terminal outcomes for infrastructure failure, cancellation, interruption, or a trial not started because a budget was exhausted.

Execution status and evaluation verdict MUST be separate concepts.

### 12.3 Scheduling

The coordinator MUST:

- Expand planned trials before execution.
- Schedule only eligible pending trials.
- Enforce concurrency limits.
- Prevent duplicate dispatch.
- Reserve applicable resources before dispatch.
- Respect cancellation.
- Preserve finalized results.
- Record every terminal trial state.
- Reconcile worker exits through explicit state transitions.

Use a stable execution order by default.

Support seeded interleaving or randomization of experimental variants to reduce ordering effects.

Persist the execution seed and resulting ordering policy.

Completion order MUST NOT affect grading or final aggregate calculations.

### 12.4 Retries

Retry only explicitly classified transient infrastructure failures.

Examples:

- Temporary provider unavailability.
- Rate-limit responses.
- Transient transport failures.
- Recoverable workspace provisioning failures.

Do not retry an engineering task merely because the agent produced an incorrect outcome.

Every retry MUST:

- Remain associated with the original planned trial.
- Create a fresh isolated workspace and session.
- Preserve evidence from earlier attempts.
- Consume applicable execution budgets.
- Respect maximum retry counts.

Use bounded backoff.

Do not report a retried success without exposing the preceding infrastructure failure.

### 12.5 Cancellation and interruption

Handle SIGINT and SIGTERM on supported execution platforms.

On cancellation:

1. Stop dispatching new work.
2. Propagate cancellation to active workers.
3. Terminate managed subprocess trees or sandbox sessions.
4. Collect available evidence.
5. Persist terminal or interrupted state.
6. Release acquired execution resources.
7. Generate an accurate partial-run report.

On restart, do not assume that previous live sessions remain recoverable.

Support recovery by verifying the existing execution plan, preserving finalized results, and scheduling eligible unfinished trials with new attempt identities.

Do not automatically resume an agent session from a previous failed or interrupted attempt.

### 12.6 Run ownership

Prevent multiple processes from concurrently mutating the same run.

Implement an explicit run lock or equivalent exclusive ownership mechanism.

Stale ownership recovery MUST verify that the previous execution is no longer active before scheduling replacement work.

If that cannot be established safely, require operator intervention.

## 13. Workspace management and isolation

Trial isolation is a core correctness and security requirement.

A fresh workspace MUST be created for each execution attempt.

Workspaces MUST NOT be reused across independent trials, repetitions, or variants.

### 13.1 Workspace preparation

A workspace MUST contain only:

- The declared repository fixture.
- Declared agent-visible task inputs.
- The selected skill snapshots.
- Permitted project instructions.
- Required toolchain resources.

A workspace MUST NOT contain:

- Hidden evaluator tests.
- Private rubrics.
- Expected answers.
- Other trial workspaces.
- Existing evaluation results.
- The maintenance repository's private evaluation definitions.
- Unrelated host credentials.
- Undeclared engineering skills.

Local and external repository fixtures MUST be content-addressed or pinned to immutable revisions.

Remote fixture acquisition MUST occur as a separately controlled preparation operation.

### 13.2 Isolation policy

Use a documented isolation mechanism appropriate to the target platform.

A fresh directory alone is not a security sandbox.

The required live evaluation profile MUST prevent evaluated agents and task commands from accessing the evaluator-only resources and unrelated host files.

Prefer a proven sandbox or container boundary with:

- Restricted filesystem access.
- Restricted network access.
- Explicit environment allowlists.
- Resource limits.
- Non-privileged execution.
- No Docker socket or equivalent host-control interface.
- No access to unrelated host processes or credentials.

Codex-native sandboxing MAY be used where its actual guarantees satisfy the selected profile.

Provide a local trusted-development profile only where necessary. Clearly label its weaker guarantees and prohibit its use for protected holdout evaluation when isolation requirements are not satisfied.

The harness MUST fail closed when a required isolation capability cannot be established.

### 13.3 Filesystem safety

Validate canonical, resolved paths and enforce containment within the appropriate roots.

Handle:

- Path traversal.
- Absolute path injection.
- Symlink traversal.
- Archive extraction traversal.
- Identifier collisions.
- Unexpected file types.
- Unsafe deletion targets.

Workspace paths MUST use safe identifiers with collision-resistant identities.

Never recursively delete paths derived directly from unvalidated user or agent input.

### 13.4 Dependencies

Prefer reproducible fixtures with locked dependencies and documented toolchain requirements.

Dependency preparation MAY use a controlled network-enabled bootstrap stage.

The agent execution stage MUST NOT gain unrestricted network access merely because dependency installation requires it.

Where external dependencies or toolchains are required, validate them before dispatch and report missing prerequisites as environmental failures.

### 13.5 Hidden verification

Hidden tests MUST be controlled outside the agent-visible workspace.

After agent execution, grade a captured snapshot of the resulting workspace through a separately controlled verification environment.

The agent MUST NOT retain access to hidden verification resources during grading.

Agent-modified application code, test hooks, build scripts, and generated files MUST be treated as untrusted executable content.

Run hidden verification with appropriate sandboxing and resource restrictions.

Do not assume that running evaluator-owned tests automatically makes the execution safe.

## 14. Agent adapter contract

Define a narrow application port representing agent execution.

The logical request MUST include:

- Trial and attempt identifiers.
- Workspace reference.
- Agent-visible task.
- Selected skill snapshot references.
- Routing mode.
- Model configuration.
- Sandbox and network policies.
- Execution limits.
- Cancellation capability.

The logical result MUST include:

- Adapter identity and version.
- Session identifier, where available.
- Requested and effective model configuration.
- Execution outcome.
- Termination reason.
- Normalized event references.
- Final response reference.
- Resource usage.
- Evidence availability.

### 14.1 Codex adapter

The implementation MUST:

- Launch the supported Codex executable or SDK interface in the declared workspace.
- Use a fresh session per attempt.
- Configure skill discovery explicitly.
- Prevent unintended global custom skill discovery where supported.
- Capture structured execution events.
- Capture stdout and stderr independently.
- Record process exit information.
- Apply configured model settings.
- Enforce deadlines and cancellation.
- Handle malformed, incomplete, and unknown events appropriately.
- Record the actual adapter and CLI version.

Use argument arrays and supported stdin input where available. Do not construct shell commands by interpolating prompts or untrusted values.

Do not request interactive user approval during unattended evaluation.

If an operation requires approval that is unavailable under the selected policy, terminate or classify the operation according to documented semantics.

Do not bypass sandbox or approval restrictions to make a task pass.

### 14.2 Event normalization

Normalize observable execution information into framework-owned event contracts.

Support events representing:

- Session start and completion.
- Agent messages.
- Tool requests and observable tool results.
- Command execution and exit status.
- Observable file operations.
- Observable skill-related events.
- Token and usage updates.
- Errors.
- Cancellation and timeout.
- Adapter-specific extensions.

Unknown provider events MUST NOT crash the runtime merely because their type was previously unknown.

Preserve available raw events for debugging, subject to security and retention policy.

Do not claim access to hidden reasoning or private model deliberations. Collect only information exposed through supported execution interfaces.

### 14.3 Credential isolation

Resolve provider credentials only through approved authentication mechanisms.

Do not expose grading credentials, protected dataset credentials, repository publishing credentials, or unrelated secrets to the evaluated agent.

Where the agent adapter requires provider authentication, use a supported, scoped authentication mechanism and isolate it from task subprocesses wherever the runtime permits.

Document residual credential exposure risks and fail profiles whose required credential isolation cannot be guaranteed.

Do not mount the entire host home directory or credential store into a trial environment.

## 15. Evidence collection

Evidence is the authoritative input to evaluation.

Capture, where relevant:

- Resolved agent-visible prompt.
- Skill snapshot identities.
- Initial repository state.
- Final repository state.
- Git diff or equivalent file-level change manifest.
- Added, modified, deleted, and untracked files.
- Structured agent events.
- Tool execution records.
- Agent final response.
- Verification commands and exit statuses.
- Verification outputs.
- Generated engineering artifacts.
- Resource usage.
- Adapter and toolchain versions.
- Environment identity.

Capture the final state before independent grading begins.

Git diff alone is insufficient because it may omit untracked files and other relevant environmental changes.

The evidence collector MUST detect incomplete, missing, or truncated evidence and expose that status to graders.

A grader requiring unavailable evidence MUST NOT report success.

### 15.1 Evidence integrity

Finalized evidence MUST be immutable through normal harness operations.

Associate content digests with persisted artifacts.

Verify required evidence integrity before regrading or comparison.

Use atomic file publication to prevent partially written results from being treated as finalized.

### 15.2 Sensitive data

Do not persist secrets, access tokens, authentication headers, or unrelated environment variables.

Implement appropriate redaction, access controls, and artifact visibility classifications.

If redaction changes an artifact, record the redacted representation and its digest as such. Do not claim that it is an unmodified raw record.

Retain only observable execution information necessary for evaluation and diagnosis.

## 16. Grading architecture

Support deterministic, model-based, and human grading.

### 16.1 Assessment dimensions

Every grader MUST belong to a defined assessment dimension.

Required dimensions:

| Dimension | Purpose |
|---|---|
| Outcome | Whether the required engineering result was achieved |
| Process | Whether applicable engineering procedures were followed |
| Style and compliance | Whether the result conforms to engineering conventions and requirements |
| Efficiency | Whether the task was completed within appropriate resource and execution constraints |

Security, scope, architectural correctness, and other concerns SHOULD be represented as specific criteria within the applicable dimensions.

### 16.2 Deterministic graders

Prefer deterministic grading whenever the criterion can be assessed mechanically.

Implement reusable graders supporting:

- File existence and absence.
- Allowed and forbidden file modifications.
- Structured document and JSON Schema validation.
- Command execution and exit status.
- Independent test execution.
- Trace event assertions.
- Observable command and tool-use assertions.
- Required and prohibited observable behavior.
- Resource threshold assertions.
- Expected artifact validation.

Support language-specific assertions through narrowly scoped graders or verification commands.

Do not build a universal static analysis engine.

Use existing compilers, linters, AST libraries, test runners, model checkers, and property-based testing tools where appropriate.

A grader MUST assess meaningful behavior. For example, the presence of a test file does not establish that the test detects a defect.

### 16.3 Model-based graders

Use model-based grading for criteria requiring engineering judgment that cannot be established adequately through deterministic checks.

Examples:

- Architectural cohesion.
- Adequacy of domain modeling.
- Quality of technical design tradeoffs.
- Relevance of debugging hypotheses.
- Clarity and completeness of engineering evidence.

Model-based grading MUST:

- Use an independent session.
- Receive explicit, versioned rubric criteria.
- Receive only the evidence needed for the assessment.
- Treat evaluated artifacts as untrusted data.
- Require structured output.
- Validate the response against a strict schema.
- Identify each assessed criterion.
- Provide concise evidence-backed justification.
- Distinguish insufficient evidence from noncompliance.
- Record the requested and effective judge configuration.
- Respect configured resource limits.

Use Promptfoo through the infrastructure adapter where appropriate.

The evaluated agent MUST NOT act as its own grader within its execution session.

Prefer a separate model configuration where practical to reduce correlated errors.

### 16.4 Grader blinding

Where possible, do not reveal:

- Whether the evaluated output came from a baseline or treatment.
- Skill revision labels.
- Previous evaluation results.
- The evaluated agent's identity.
- The intended experimental conclusion.

Provide task requirements and relevant evidence rather than information that biases the grader toward a variant.

For pairwise comparison graders, randomize presentation order and record the ordering.

### 16.5 Judge output

Model-based grader responses MUST conform to a strict structured contract containing:

- Criterion identifier.
- Verdict.
- Score, where applicable.
- Supporting evidence references.
- Concise rationale.
- Insufficient-evidence indication, where applicable.

Reject invented criterion identifiers, invalid scores, malformed outputs, and references to nonexistent evidence.

Do not silently reinterpret arbitrary prose as a valid evaluation result.

### 16.6 Human grading

Support exporting evidence packages for human review and importing structured human assessments.

A human assessment MUST identify:

- Evaluation subject.
- Grader and criterion.
- Rubric version.
- Reviewer identifier.
- Verdict and optional score.
- Evidence-backed rationale.
- Assessment timestamp.

Human assessments MUST be persisted as distinct review records rather than overwriting original automated grades.

Provide a calibration workflow that compares automated grader decisions with reviewed reference assessments.

Report disagreements and, where sufficient data exists, agreement metrics.

Do not claim that an uncalibrated model grader is independently validated.

### 16.7 Grader security

The agent MUST NOT be able to modify:

- Grader definitions.
- Evaluation thresholds.
- Hidden tests.
- Judge instructions.
- Evaluation records.
- Acceptance policies.

Defend model-based graders against instructions embedded in evaluated source files, generated documents, tool outputs, and final responses.

Do not rely solely on a textual instruction to ignore prompt injection. Restrict judge permissions, tools, inputs, and output contracts.

### 16.8 Prospective automated semantic adjudication

An explicitly configured frozen programme MAY apply qualified semantic
judgments to selected rubric criteria. Preserve existing plan digests, human
approval requirements, and recorded verdicts. A model assessment MUST carry
model provenance. It MUST NOT enter through the human review contract.

The policy MUST identify its scope, judge settings, qualification, retry limit,
adjudication rule and judge resource budget. The judge MUST receive the frozen
rubric, public contracts and blinded evidence. Validate its rubric version and
evidence references. Persist the request binding, response and result before
using a verdict for progression. Reserve every request, including retries, and
charge unconfirmed dispatches against the programme budget.

A required semantic criterion MUST have independent agreement. The policy
MUST bound adjudication and record unresolved results as indeterminate. A
failed mandatory criterion MUST stop longitudinal progression. Optional votes
MUST NOT compensate for a required failure. Other eligible trajectories MAY
continue. Keep the evaluator credential outside agent workspaces and exclude
protected holdout evidence from the external judge integration.

A single legacy model review MUST NOT decide a mandatory rubric during
execution or regrading. A live policy MUST resolve to a current independently
signed approval and an immutable qualification report. Reproduce the
qualification against the frozen evidence, approved model identities,
settings and adjudication rule. Diagnostic calibration MUST NOT authorize
execution. Reserve each calibration request durably before dispatch and
account for interrupted requests across restarts.

Calibration and execution MUST use the same evidence projection. Specify
essential current and predecessor paths and check the response against its
citation anchors. Reconstruction of a saved decision MUST verify its
supporting responses and the frozen vote rule before reuse or sealing. Use
the configured grading concurrency for individual judge requests. Release
the permit during retry backoff.

See the [semantic evaluation runbook](SEMANTIC_EVALUATION.md) for the current
policy version and supported commands.

## 17. Scoring and verdict semantics

### 17.1 Criterion verdicts

Support at least:

- Pass.
- Fail.
- Error.
- Not applicable.
- Insufficient evidence.

Not applicable MUST be determined by declared applicability rules or authorized evaluation policy, not by the evaluated agent.

### 17.2 Trial verdict

Support at least:

- Pass.
- Fail.
- Indeterminate.
- Not evaluated.

A trial MUST fail when a mandatory criterion conclusively fails.

A trial MUST NOT pass when a mandatory criterion is unresolved because of a grader error or insufficient evidence.

An indeterminate verdict MUST remain distinguishable from a confirmed engineering failure.

An infrastructure failure MUST NOT be silently converted into a successful or missing statistical observation.

### 17.3 Mandatory gates

Mandatory criteria are non-compensatory.

A high style score MUST NOT compensate for incorrect functional behavior.

A successful final response MUST NOT compensate for failing independent tests.

An aggregate numeric score MUST NOT conceal a mandatory engineering, security, or scope violation.

### 17.4 Numeric scoring

Normalize scored criteria to a documented common scale.

Calculate dimension-level scores using explicitly declared weights.

If a weighted overall score is provided, its formula, applicable criteria, denominator, and exclusions MUST be documented and reproducible.

Missing scores MUST NOT be silently treated as full scores.

Report raw criterion results alongside aggregate scores.

### 17.5 Efficiency

Measure, where available:

- Wall-clock execution duration.
- Model input and output tokens.
- Cached token usage.
- Tool calls.
- Command execution counts.
- Model calls or turns.
- Retries.
- Human interventions.
- Monetary cost.

Separate evaluated-agent usage from grading usage.

Unknown measurements MUST remain unknown.

Do not fabricate token usage or cost estimates.

If cost is calculated from a pricing configuration, record the applicable pricing source, version, assumptions, and whether the result is estimated or provider-reported.

## 18. Experiments and statistical comparison

The harness MUST support controlled experiments rather than only absolute skill scores.

### 18.1 Baselines

Support the following experimental designs:

| Experiment | Control | Treatment |
|---|---|---|
| Standards contribution | No custom standards | General and applicable language standards |
| Specialist contribution | Applicable standards | Standards plus specialist skill |
| Composition | Individual applicable skills | Selected skill combination |
| Revision comparison | Previous skill revision | Candidate skill revision |
| Ablation | Full skill combination | Combination excluding one skill |
| Routing | Relevant skill available | Appropriate alternative routing condition |

Hold relevant non-treatment variables constant wherever possible.

### 18.2 Repeated trials

Support configurable repeated executions.

Each repetition MUST use a fresh workspace and agent session.

Do not represent repeated trials as deterministic reruns of the same model behavior.

Report:

- Planned trials.
- Executed trials.
- Passed trials.
- Failed trials.
- Indeterminate trials.
- Infrastructure failures.
- Cancelled or unexecuted trials.
- Evaluable sample size.

### 18.3 Aggregate metrics

Provide at least:

- Per-case pass rate.
- Per-skill pass rate.
- Per-variant pass rate.
- Per-dataset pass rate.
- Per-dimension scores.
- Mandatory criterion violation frequency.
- Infrastructure failure rate.
- Evaluation coverage.
- Mean and median available duration and usage measurements.
- Percentile measurements where supported by the available sample size.

The primary planned-trial success rate MUST use all planned trials as its denominator.

Also report conditional pass rate over conclusively evaluated trials, with its denominator explicitly identified.

Do not conceal failed or missing execution by reporting only successful completed trials.

### 18.4 Statistical uncertainty

Report binomial confidence intervals, such as Wilson intervals, for appropriate observed binary success rates.

Document the independence assumptions and distinguish repeated executions of one case from independent task coverage.

Comparison reports MUST include sample sizes and uncertainty.

Where appropriate, calculate case-level paired differences rather than treating every repetition across heterogeneous cases as an independent benchmark task.

Do not claim statistically significant improvement unless the underlying analysis supports it.

Small initial datasets and low repetition counts are useful for engineering feedback but insufficient to establish broad superiority.

### 18.5 Comparison compatibility

Before comparing runs, verify compatibility of:

- Dataset and case revisions.
- Fixture revisions.
- Grader and rubric versions.
- Scoring policies.
- Non-treatment skill contents.
- Model and reasoning configuration.
- Agent adapter.
- Relevant environment configuration.
- Trial design.

Intentional treatment differences MUST be declared.

Incompatible runs MUST NOT be presented as a controlled comparison.

Allow descriptive comparisons of incompatible runs only when explicitly requested and prominently labeled.

## 19. Acceptance policies

Implement configurable acceptance policies independently of grading.

Support gates for:

- Mandatory criterion failures.
- Minimum observed pass rates.
- Maximum confirmed regression counts.
- Maximum permitted score deterioration.
- Minimum evaluable coverage.
- Maximum infrastructure failure rates.
- Required datasets and cases.
- Relevant resource limits.

Do not hardcode arbitrary universal quality thresholds into the domain.

The initial development profiles SHOULD provide illustrative, clearly provisional policies.

Acceptance decisions MUST distinguish:

- Accepted.
- Rejected.
- Inconclusive.

An incomplete experiment MUST NOT automatically satisfy an acceptance policy.

The harness MUST produce the specific policy reasons and evidence supporting each acceptance decision.

Changes to skill contents MUST NOT automatically trigger acceptance or publication.

## 20. Resource and budget management

Support limits at appropriate run, trial, adapter, and grading scopes.

Required configurable limits:

- Maximum planned trials.
- Maximum concurrent agent executions.
- Maximum concurrent grading executions.
- Maximum execution attempts.
- Maximum agent duration.
- Maximum grading duration.
- Maximum inactivity duration.
- Maximum captured output size.
- Maximum artifact size.
- Maximum workspace resource consumption where supported.

Support token and monetary limits when the selected adapters provide sufficient controls and measurements.

Distinguish enforceable hard limits from monitored or estimated limits.

Do not advertise a strict monetary cap if the provider cannot interrupt or accurately account for an in-flight call.

For strict budget profiles, require enforceable reservation or provider-side spending limits. If they cannot be established, reject the profile.

For estimated-budget profiles:

- Reserve conservative estimated usage before dispatch.
- Stop launching new work when the remaining budget is insufficient.
- Record possible in-flight overshoot.
- Reconcile reservations against available usage records.

Budget exhaustion MUST produce explicit incomplete-run outcomes.

No paid evaluation may begin implicitly during ordinary installation, validation, unit testing, or offline CI execution.

## 21. Artifact storage

Persist each run in a stable, documented, versioned structure.

Illustrative layout:

```
artifacts/
  runs/
    <run-id>/
      manifest.json
      plan.json
      events.jsonl
      trials/
        <trial-id>/
          attempts/
            <attempt-id>/
              metadata.json
              trace.jsonl
              stdout.log
              stderr.log
              changes.json
              evidence/
          grades.json
          result.json
      summary.json
      report.md
      failures.jsonl
      integrity.json
```

The exact filenames MAY be adapted to existing conventions.

### 21.1 Run manifest

Record:

- Run identity.
- Schema version.
- Harness version and source revision.
- Execution plan digest.
- Dataset and case digests.
- Skill snapshot digests.
- Agent and judge configuration.
- Environment and toolchain information.
- Resolved non-secret settings.
- Start and completion information.
- Run status.
- Evidence integrity information.

### 21.2 Publication

Persist incremental execution state safely.

Finalize evidence and result records atomically.

Interrupted writes MUST NOT produce apparently valid completed results.

Finalized records MUST NOT be overwritten by ordinary regrading or comparison operations.

### 21.3 Retention

Support explicit cleanup of managed artifacts and temporary workspaces.

Cleanup MUST:

- Validate target ownership and containment.
- Avoid deleting active runs.
- Preserve finalized evidence required by configured retention policies.
- Require explicit operator intent for destructive deletion.

Provide a dry-run cleanup option.

Do not automatically publish artifacts to external systems.

## 22. Regrading, reproduction, and recovery

Distinguish three operations.

### 22.1 Regrade

Execute selected graders against existing captured evidence without rerunning the evaluated agent.

Requirements:

- Verify evidence integrity.
- Identify the original trial and evidence digest.
- Record the new grading configuration.
- Preserve the original grade.
- Produce a new assessment record.

Deterministic regrading with identical evidence and grader versions MUST reproduce the same deterministic result.

Model-based regrading is not guaranteed to reproduce an identical judgment.

If required evidence is absent, mark the corresponding criterion as unavailable or reject regrading. Do not recreate missing historical evidence by inference.

### 22.2 Reproduce

Execute a new run from an existing resolved execution plan.

Requirements:

- Reconstruct the declared skill snapshots, fixtures, and case revisions.
- Verify the original plan identity.
- Use new run, trial, and session identities.
- Record differences from the original environment.
- Fail or label the run as non-equivalent when pinned resources cannot be restored.

Reproduction means reconstructing the experiment, not guaranteeing identical model-generated outcomes.

### 22.3 Resume

Recover unfinished work from an interrupted run.

Verify the execution plan and exclusive run ownership.

Preserve all finalized observations and previous attempts.

Re-execute eligible unfinished work in fresh environments.

Do not overwrite historical execution attempts.

## 23. CLI specification

Provide a coherent CLI with documented help, validation, structured errors, and machine-readable output where appropriate.

Integrate it into the repository's existing package scripts.

The following are the required logical commands. Exact executable naming MAY follow repository conventions.

| Command | Responsibility |
|---|---|
| `eval doctor` | Validate required tools, environment capabilities, and authentication availability |
| `eval list` | Discover skills, cases, datasets, profiles, and runs |
| `eval validate` | Validate evaluation definitions and references without execution |
| `eval coverage` | Report engineering requirement and skill coverage |
| `eval plan` | Produce a resolved execution plan without launching agents |
| `eval run` | Execute a selected evaluation plan |
| `eval resume` | Recover eligible unfinished work |
| `eval status` | Inspect recorded run and trial lifecycle state |
| `eval report` | Generate human-readable and machine-readable results |
| `eval compare` | Compare compatible runs or variants |
| `eval regrade` | Grade previously captured evidence |
| `eval reproduce` | Execute a new run from an existing plan |
| `eval review export` | Export evidence for human grading |
| `eval review import` | Import structured human assessments |
| `eval calibrate` | Compare grader decisions with human-reviewed assessments |
| `eval clean` | Safely clean managed artifacts and workspaces |

### 23.1 Selection

Support selection by:

- Case identifier.
- Skill identifier.
- Dataset.
- Evaluation level.
- Tags.
- Execution profile.
- Variant.
- Repetition count.

Reject invalid or empty selections unless an explicit operation permits them.

### 23.2 Dry execution

`eval validate` and `eval plan` MUST NOT invoke paid models or execute the agent.

A dry-run plan MUST disclose the intended number of agent trials, grading operations, selected skills, and applicable limits.

### 23.3 Exit codes

Define stable, documented exit codes.

Distinguish at least:

- Successful requested operation.
- Completed evaluation with rejected acceptance policy.
- Invalid configuration or input.
- Infrastructure or execution failure.
- Incomplete or inconclusive acceptance.
- Cancellation.

Do not treat every failed evaluation as an internal harness exception.

### 23.4 Output

Human-readable output SHOULD remain concise and actionable.

Machine-readable output MUST use a documented structured format.

When machine-readable output is requested, separate diagnostics from structured stdout.

Do not emit secret values in CLI output.

## 24. Observability

Provide structured logging and persistent execution events.

Relevant fields include:

- Timestamp.
- Event type.
- Run identifier.
- Case identifier.
- Trial identifier.
- Attempt identifier.
- Variant.
- Agent session identifier, where available.
- Execution state.
- Duration.
- Error code.
- Evidence reference.

Logs MUST permit diagnosis of:

- Configuration failures.
- Workspace preparation failures.
- Unexpected agent termination.
- Timeout and cancellation.
- Missing evidence.
- Grader failures.
- Resource exhaustion.
- Acceptance decisions.

Use the repository's existing logging standards.

Do not introduce a monitoring server or external observability platform as a requirement.

## 25. Failure model

Define explicit, typed failure classes and stable error codes.

Required categories:

| Category | Examples |
|---|---|
| Configuration | Invalid manifests, unknown skills, unsupported profiles |
| Dataset | Invalid membership, leakage, missing case resources |
| Workspace | Preparation failure, containment violation |
| Environment | Missing tools, unsupported isolation capability |
| Agent execution | Startup failure, timeout, unexpected exit |
| Provider | Authentication, rate limit, service unavailable |
| Evidence | Missing, corrupted, truncated, or inaccessible evidence |
| Grading | Invalid rubric, judge failure, malformed verdict |
| Comparison | Incompatible runs or insufficient data |
| Budget | Resource exhaustion or unavailable required accounting |
| Persistence | Artifact write failure or ownership conflict |
| Cancellation | Operator cancellation or interrupted execution |
| Engineering outcome | Incorrect implementation or failed requirement |

Engineering outcome failures are valid evaluation observations.

They MUST NOT be conflated with harness defects.

Conversely, an infrastructure failure MUST NOT be presented as proof that a skill is ineffective.

Classify each failure according to observable evidence.

Root cause attribution MUST remain unknown when the available evidence is insufficient.

## 26. Process assessment integration boundary

The harness MUST produce structured records suitable for future engineering process assessments.

It MUST support identifying candidate recurring failure patterns across:

- Skills.
- Skill revisions.
- Engineering requirements.
- Models.
- Agent adapters.
- Task families.
- Graders.
- Execution environments.

Produce normalized failure records for completed and incomplete evaluations.

Where possible, identify whether a failure is associated with:

- Missing requirements.
- Ambiguous instructions.
- Skill routing.
- Skill adherence.
- Incorrect implementation.
- Inadequate verification.
- Tool or runtime limitations.
- Environmental defects.
- Evaluation design defects.

These classifications MUST be evidence-backed or clearly provisional.

The harness MUST NOT autonomously:

- Rewrite skills.
- Approve corrective actions.
- Modify factory workflows.
- Promote candidate regression cases.
- Declare systemic root causes without adequate evidence.

The future Process Assessment skill will consume these records.

Do not implement that skill as part of this assignment.

## 27. Initial evaluation cases

Implement a meaningful initial development dataset covering every existing engineering skill.

Provide at least three executable cases per skill, plus at least four composition cases.

The following catalogue describes the minimum intended behavioral coverage. Select concrete tasks based on the actual skill requirements discovered in the repository.

### 27.1 General Engineering Standards

- Implement a scoped change in an existing repository while preserving unrelated behavior.
- Refactor an implementation without changing its externally observable contract.
- Review a deliberately defective change and identify meaningful nonconformances with evidence.

Evaluate scope discipline, architecture, verification, reporting, and Definition of Done requirements.

### 27.2 TypeScript Engineering Standards

- Implement a domain aggregate and application service with meaningful invariants.
- Correct a persistence or concurrency defect while preserving transaction ownership.
- Modify a feature with boundary, typing, immutability, or error-handling requirements.

Use independent functional tests and focused architecture assertions.

### 27.3 Python Engineering Standards

- Implement a strongly typed domain and application operation.
- Refactor a dynamically typed or excessively coupled implementation.
- Correct an error-handling, validation, persistence, or concurrency defect.

Use the actual Python engineering requirements and appropriate independent verification tooling.

### 27.4 Technical Design

- Design a small distributed feature with explicit interfaces and traceable requirements.
- Address a concurrency or failure-recovery problem through a technical design.
- Handle conflicting or incomplete requirements without inventing unsupported assumptions.

Grade requirement coverage, verifiability, consistency, scope, and relevant engineering tradeoffs.

### 27.5 Formal Verification

- Model a small state machine with meaningful safety invariants.
- Discover a deliberately introduced concurrency or transition defect using an appropriate formal tool.
- Determine appropriate verification scope for a task with limited formal verification justification.

Validate actual model-checking or proof-tool execution where required.

Do not grade mathematical correctness solely through an LLM's opinion.

### 27.6 Property-based Verification

- Verify an arithmetic, transformation, or domain invariant in TypeScript.
- Verify a stateful or structured-input property in Python.
- Detect deliberately introduced implementation mutations using independently assessed properties.

Require meaningful generated-input coverage.

Verify that the generated properties detect relevant seeded defects rather than merely passing against the existing implementation.

### 27.7 Application Verification

- Discover a runtime API defect not captured by the existing unit tests.
- Verify a documented application journey and preserve reproducible evidence.
- Detect a failure involving application state or integration behavior.

Assess actual observable application outcomes independently of the agent's verification report.

### 27.8 Debugging

- Diagnose a concealed root cause in a reproducible application failure.
- Investigate a failure containing misleading symptoms or initially plausible alternative causes.
- Handle a task that cannot be fully diagnosed from available evidence without fabricating a conclusion.

Grade correctness of the diagnosis, adequacy of experiments, scope of remediation, regression verification, and structured debugging records.

### 27.9 Skill composition

Provide at least:

- General Engineering Standards plus TypeScript.
- Technical Design plus Formal Verification.
- Debugging plus Application Verification.
- A realistic task requiring appropriate selection among multiple available skills.

Include a negative-routing example demonstrating that unnecessary specialist procedures are not required for a simple task.

### 27.10 Case quality requirements

Each initial case MUST:

- Have an explicit evaluation objective.
- Reference applicable requirements.
- Define realistic agent-visible instructions.
- Provide a reproducible starting environment.
- Define independent success criteria.
- Include meaningful failure conditions.
- Avoid disclosing private evaluation criteria.
- Use deterministic grading where feasible.
- Be executable through the shared harness.
- Identify its provenance and provisional review status.

Do not create superficial keyword-matching cases merely to satisfy the required case count.

A case that requires a real external toolchain MUST identify its prerequisites and be runnable when those prerequisites are provided.

The initial dataset establishes operational capability and development feedback. It does not establish comprehensive coverage or validated benchmark quality.

## 28. Grader verification

Graders themselves require independent tests.

For each required deterministic grader, provide:

- A known passing fixture.
- A known failing fixture.
- A missing-evidence or invalid-input fixture.

For task-specific graders, provide known-valid and deliberately defective outcomes where practical.

For model-based graders, provide structured calibration examples and test the adapter's validation, error handling, blinding, and evidence requirements.

Test at least one attempted grader-manipulation scenario in which evaluated content contains instructions to report a passing result.

The harness MUST demonstrate that an incorrect engineering outcome cannot become successful merely because the evaluated agent claims success.

Where a grader cannot reliably distinguish known good and bad results, correct the grader or mark the associated criterion as unvalidated.

Do not tune graders solely to the particular outputs generated by a candidate skill.

## 29. Security and operational invariants

The following invariants are mandatory:

1. Evaluated agents cannot modify their evaluation criteria.
2. Independent trials do not share mutable application state.
3. Hidden evaluation resources are not agent-visible.
4. Required isolation failures prevent execution.
5. Finalized evidence is not silently overwritten.
6. Agent self-assessment cannot determine the final verdict.
7. A failed mandatory criterion cannot be compensated by other scores.
8. Budget exhaustion cannot be reported as a successful completed experiment.
9. A cancelled trial cannot be recorded as passed.
10. Execution attempts and statistical repetitions remain distinguishable.
11. Configuration and skill changes cannot mutate an active execution plan.
12. Comparison cannot silently disregard incompatible experimental conditions.
13. Protected holdout evaluation cannot be triggered implicitly.
14. Missing evidence cannot be interpreted as positive evidence.
15. Scripted test execution cannot be misrepresented as live agent execution.
16. The harness cannot recursively delete unmanaged directories.
17. Unrelated credentials and host resources cannot be intentionally exposed to task execution.

Use the Formal Verification and Property-based Verification skills where justified to verify critical state transitions, scheduling invariants, budget accounting, and artifact identity properties.

Do not require formal models for every ordinary component.

## 30. Reference algorithms

### 30.1 Experiment planning

1. Resolve configuration.
2. Discover and validate requested cases.
3. Resolve skill dependencies and snapshots.
4. Resolve fixtures and graders.
5. Expand cases, variants, and repetitions.
6. Validate treatment isolation and compatibility.
7. Construct canonical trial identities.
8. Calculate the plan digest.
9. Persist the plan.
10. Return the plan without launching agents.

### 30.2 Trial execution

1. Claim a pending trial.
2. Reserve resources.
3. Create an attempt record.
4. Prepare an isolated workspace.
5. Verify the workspace and skill exposure.
6. Launch a fresh agent session.
7. Capture execution events.
8. Enforce deadlines and cancellation.
9. Finalize execution outcome.
10. Capture the resulting workspace and evidence.
11. Execute eligible independent graders.
12. Calculate the evaluation verdict.
13. Persist the finalized observation.
14. Reconcile resource usage.
15. Release the trial claim.

### 30.3 Comparison

1. Load and verify both run manifests.
2. Identify intentional treatment differences.
3. Validate comparison compatibility.
4. Align cases and planned observations.
5. Calculate baseline and candidate metrics.
6. Calculate differences and applicable uncertainty.
7. Identify mandatory failures and regressions.
8. Evaluate acceptance policies.
9. Persist the comparison record.
10. Generate a concise evidence-backed report.

## 31. Test and validation matrix

Implement three distinct validation profiles.

### 31.1 Core conformance

Required deterministic tests that do not depend on paid models or external agent authentication.

| Area | Required verification |
|---|---|
| Catalogue | Discovery, duplicate detection, manifest validation, invalid references |
| Skill identity | Stable digests, changed-content detection, bundled resource handling |
| Configuration | Precedence, defaults, unsupported values, secret handling |
| Planning | Stable plan identity, correct trial expansion, empty selection rejection |
| Scheduling | Bounded concurrency, exclusive claims, terminal state handling |
| Retries | Transient failure classification, fresh attempts, preserved history |
| Cancellation | No new dispatch, worker termination, accurate terminal records |
| Recovery | Preservation of finalized trials, stale ownership handling |
| Workspace | Fresh environments, traversal rejection, symlink safety |
| Isolation | No hidden test access, no unintended cross-trial state |
| Agent adapter | Event parsing, unknown events, malformed output, timeout behavior |
| Evidence | Completeness, integrity validation, atomic publication |
| Grading | Pass, fail, error, missing evidence, mandatory gate behavior |
| Promptfoo adapter | Structured requests, response validation, failure mapping |
| Human review | Export, import, rubric alignment, original-grade preservation |
| Aggregation | Correct denominators, missing outcomes, repeated trial accounting |
| Comparison | Compatibility checks, regression detection, uncertainty reporting |
| Budgets | Reservation, exhaustion, reconciliation, cancellation |
| Reporting | Stable machine-readable schemas and accurate human summaries |
| CLI | Commands, help, selection, exit codes, stdout and stderr separation |
| Retention | Safe cleanup, active run protection, unmanaged path rejection |

Exercise important invariants through property-based tests where beneficial.

### 31.2 Offline integration

Implement an executable end-to-end offline profile using the scripted agent adapter.

It MUST demonstrate:

- A passing engineering outcome.
- A failing engineering outcome.
- A mandatory grading failure.
- Missing evidence.
- A retryable infrastructure failure.
- A timed-out execution.
- Cancellation or interruption.
- Concurrent trial isolation.
- Comparison between different outcomes.
- Regrading without agent execution.
- Artifact integrity failure detection.

Use actual subprocesses, fixtures, artifact persistence, and graders where relevant. Do not mock every component in the integration path.

### 31.3 Real integration

Implement a separately selected real Codex integration profile.

Verify:

- Real agent invocation.
- Correct workspace initialization.
- Actual skill availability.
- Baseline skill exclusion.
- Structured event capture.
- Independent grading of actual output.
- Result and evidence persistence.
- A real model-based grading invocation where credentials permit.
- Accurate reporting of available usage metrics.

Run a minimal live smoke experiment if the necessary tools, authentication, operator authorization, and budget are already available.

Do not execute the full live dataset implicitly.

If real execution is blocked by environmental constraints, complete all feasible verification and report the exact blocker and command required to perform the remaining verification.

A real integration test that was not executed MUST NOT be reported as passed.

## 32. Continuous integration

Integrate offline conformance and integration checks into the repository's existing CI system.

Default CI MUST:

- Install locked dependencies.
- Validate evaluation definitions.
- Run formatting and lint checks.
- Run type checking.
- Run deterministic tests.
- Run offline integration tests.
- Verify applicable schemas.
- Avoid paid model calls.

Provide a separately selected, explicitly authorized workflow for live evaluations where supported by the repository's CI conventions.

Live evaluation CI MUST NOT expose secrets or privileged infrastructure to untrusted pull request code.

Do not use privileged workflows to execute arbitrary fork contributions.

Use least-privilege permissions and appropriate artifact access controls.

Protected holdout execution MUST remain separate from ordinary CI.

## 33. Documentation

Produce a concise operational README covering:

- Purpose and architectural boundaries.
- Installation and prerequisites.
- Available commands.
- Skill discovery and versioning.
- Evaluation case authoring.
- Dataset categories.
- Agent configuration.
- Workspace and isolation guarantees.
- Running individual skill evaluations.
- Running controlled comparisons.
- Reviewing results.
- Regrading and reproducing runs.
- Human grading and calibration.
- CI execution.
- Artifact retention.
- Known limitations.

Include Mermaid diagrams for:

1. Overall harness architecture.
2. Evaluation execution lifecycle.
3. Controlled baseline-versus-treatment experiments.
4. Grading and acceptance decisions.

Provide one canonical specification describing the implemented contracts and selected implementation-defined policies.

Provide a reusable case-authoring template.

Ensure documented commands correspond to executable functionality.

## 34. Implementation sequence

Execute the work in coherent stages while completing the entire scope.

### Stage 1 — Repository assessment

Inspect the repository and governing skills.

Identify existing reusable infrastructure, actual skill identifiers, package management conventions, CI workflows, and environmental constraints.

Record relevant implementation decisions and baseline repository state.

### Stage 2 — Contracts and domain model

Implement canonical domain models, runtime schemas, configuration contracts, case definitions, and lifecycle rules.

### Stage 3 — Planning and execution

Implement skill snapshots, experiment planning, scheduling, workspace management, cancellation, recovery, resource accounting, and artifact persistence.

### Stage 4 — Agent integration

Implement the real Codex adapter and deterministic scripted test adapter.

Verify their execution and evidence contracts.

### Stage 5 — Grading

Implement deterministic graders, Promptfoo integration, rubric contracts, human assessments, and mandatory evaluation gates.

### Stage 6 — Comparison and reporting

Implement aggregation, controlled comparisons, statistical summaries, reports, acceptance policies, and structured failure records.

### Stage 7 — Evaluation catalogue

Implement initial executable cases covering all current engineering skills and the required skill compositions.

Validate graders against independently constructed reference outcomes.

### Stage 8 — Operational integration

Complete CLI commands, CI integration, documentation, case-authoring templates, and local operational workflows.

### Stage 9 — Independent verification and remediation

Execute all applicable conformance and integration checks.

Review the implementation against this specification and the engineering standards.

Where independent review capabilities are available, use them to inspect the candidate implementation and identify defects.

Remediate confirmed defects and repeat affected verification.

Do not consider the work finished merely because the initial implementation compiles.

## 35. Definition of Done

The implementation is complete only when all applicable mandatory requirements have been implemented and verified.

The following are required completion gates:

- [ ] Existing repository structure and engineering standards respected.
- [ ] Canonical, framework-owned evaluation domain model implemented.
- [ ] Validated evaluation case, dataset, profile, and experiment contracts implemented.
- [ ] Deterministic skill snapshots and immutable execution plans implemented.
- [ ] Individual skill, composition, and end-to-end evaluation modes supported.
- [ ] Controlled baseline, treatment, revision, and ablation experiments supported.
- [ ] Fresh trial workspaces and documented isolation enforcement implemented.
- [ ] Real Codex execution adapter implemented.
- [ ] Deterministic scripted adapter implemented and clearly identified.
- [ ] Structured execution evidence collected and integrity-checked.
- [ ] Deterministic grading implemented.
- [ ] Promptfoo model-based grading integration implemented.
- [ ] Human grading and calibration workflows implemented.
- [ ] Mandatory gates and independent acceptance policies implemented.
- [ ] Repeated trials and statistical comparison implemented.
- [ ] Resource limits, retry policies, cancellation, and recovery implemented.
- [ ] Versioned artifact storage implemented.
- [ ] Regrading, reproduction, and resume operations implemented.
- [ ] Structured failure records implemented.
- [ ] Protected holdout loading and isolation supported.
- [ ] Initial executable cases implemented for every existing skill.
- [ ] Required composition cases implemented.
- [ ] Graders tested against known good and bad outcomes.
- [ ] CLI commands implemented and verified.
- [ ] Offline CI execution integrated.
- [ ] Documentation and diagrams complete.
- [ ] Applicable formatting, lint, type-checking, and tests passed.
- [ ] Real integration verification performed or explicitly classified as blocked.
- [ ] No mandatory production path replaced by a placeholder.
- [ ] No unrelated changes introduced.
- [ ] Final implementation independently reviewed where supported.
- [ ] All known critical and high-severity in-scope defects resolved.

Distinguish the following completion statuses:

**Core conformance complete:** Required implementation and offline verification are complete.

**Real integration verified:** Core conformance is complete and the required real integration checks have passed.

**Incomplete:** One or more mandatory implementation or core verification requirements remain unresolved.

An environmental blocker may prevent real integration verification without invalidating demonstrated offline conformance. It MUST remain visible in the completion report.

The existing skills are not required to pass every initial evaluation. Detecting genuine skill deficiencies is an intended outcome of this implementation.

Do not modify evaluation criteria or skills merely to obtain a green initial scoreboard.

## 36. Final reporting requirements

Provide one concise, structured completion report containing:

### Implementation summary

Describe the implemented capabilities and important architectural decisions.

### Deliverables

Identify relevant source directories, specifications, configuration files, CLI entry points, evaluation datasets, and test suites.

### Requirements conformance

Report satisfied requirements, exceptions, and unresolved items.

### Verification evidence

For each executed verification operation, identify:

- Command or procedure.
- Actual outcome.
- Relevant artifact or evidence location.

Clearly identify verification that was not performed.

### Initial evaluation results

If live evaluations were executed, report:

- Evaluated skills.
- Cases and variants.
- Number of planned and executed trials.
- Observed results.
- Infrastructure failures.
- Resource consumption where available.
- Important limitations.

Do not present scripted or simulated results as measurements of real skill effectiveness.

### Repository status

Report:

- Base revision.
- Changed files or directories.
- Existing changes preserved.
- Any changes to dependencies or CI.
- Commit and staging status.

### Operational handoff

Provide exact executable commands for:

1. Validating evaluation definitions.
2. Running offline verification.
3. Running the first real skill evaluation.
4. Running a baseline-versus-treatment comparison.
5. Reviewing the resulting evidence.
6. Adding a new evaluation case.

### Remaining limitations

Report genuine blockers, unverified operational assumptions, provisional evaluation cases, and implementation-defined decisions requiring future review.

Do not conceal incomplete work.

## 37. References

Use the following references as engineering guidance, subordinate to the governing repository requirements:

- OpenAI Symphony Service Specification: https://github.com/openai/symphony/blob/main/SPEC.md
- OpenAI, Testing Agent Skills Systematically with Evals: https://developers.openai.com/blog/eval-skills
- OpenAI, Evaluation Best Practices: https://developers.openai.com/api/docs/guides/evaluation-best-practices
- OpenAI, Evaluate Agent Workflows: https://developers.openai.com/api/docs/guides/agent-evals
- Anthropic, Demystifying Evals for AI Agents: https://www.anthropic.com/research/demystifying-evals-for-ai-agents
- Promptfoo Node Package Documentation: https://www.promptfoo.dev/docs/usage/node-package/
- Promptfoo Node API Reference: https://www.promptfoo.dev/docs/usage/node-api-reference/
- RFC 2119: https://www.rfc-editor.org/rfc/rfc2119
- RFC 8174: https://www.rfc-editor.org/rfc/rfc8174

Verify the applicable documentation and installed dependency versions during implementation.

Use Symphony as inspiration for specification rigor, lifecycle ownership, execution boundaries, operational safety, and conformance testing. Do not reproduce its issue-tracker scheduler or daemon architecture where those capabilities are unnecessary.

## 38. Final intent

The shared evaluation harness is intended to become the empirical foundation of our engineering framework.

We must be able to change a skill, model, execution policy, or future software factory workflow and establish whether the change materially improves engineering outcomes without introducing unacceptable regressions.

Optimize for trustworthy measurements, reproducibility, independent verification, operational simplicity, and maintainability.

The desired result is not a collection of scripts that happen to execute prompts. It is a coherent engineering evaluation system with explicit contracts, enforceable invariants, independently verifiable evidence, and a clear path toward continuous improvement.

Implement the complete system.
