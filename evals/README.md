# Shared engineering evaluation harness

Run coding agents on controlled engineering tasks. Evaluate each captured workspace and trace with independent criteria. Use repeated control and treatment trials to measure changes in outcome, process, compliance, and cost. The [implementation specification](SPEC.md) defines the requirements. The sections below document the executable contracts and policies selected for this implementation.

## Install and validate

Run commands in this directory using Node.js 24.15 or later in the 24 LTS series, or Node.js 26. CI uses Node.js 24.23.0. Use the npm lockfile. Package installation, compilation, validation, planning, and offline testing make no model calls.

```sh
cd evals
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run --silent eval -- list --kind skills
npm run --silent eval -- list --kind cases
npm run --silent eval -- coverage --json
npm run --silent eval -- doctor --profile offline --dataset offline
```

The check command runs Prettier, type-aware ESLint, TypeScript, generated schema comparison, catalogue validation, the core suite, and the scripted subprocess integration suite. Run `npm run build` again after editing the harness. Run `npm run schemas` after changing a canonical runtime schema.

## Run an offline experiment

```sh
npm run --silent eval -- run --dataset offline --experiment offline-challenge
npm run --silent eval -- list --kind runs
```

The challenge deliberately produces a passing result, a conclusive engineering failure, missing evidence, a successful retry, and a timed-out attempt. Exit 2 is expected for this challenge. The regression fixture exercises the harness. Development cases require real Codex trials to measure skill behavior.

## Run the first live skill evaluation

From `evals/` on macOS, build the CLI with `npm ci` and `npm run build`. The
`real-macos` profile uses an OpenAI-signed `codex-cli 0.174.0-alpha.17` on
`PATH` and an existing, file-backed Codex ChatGPT sign-in. Check sign-in with
`codex login status` before running the preflight. Run the commands from a
local terminal that can start Seatbelt processes.

```sh
export EVAL_MODEL=gpt-6.2-sol
npm run --silent eval -- doctor --profile real-macos --case general.shipping-threshold \
  --model "$EVAL_MODEL" --control --repetitions 1
npm run --silent eval -- run --live --profile real-macos --case general.shipping-threshold \
  --model "$EVAL_MODEL" --control --repetitions 1
npm run --silent eval -- compare "$RUN_ID" \
  --baseline-variant baseline --candidate-variant treatment --json
```

Set `RUN_ID` to the run UUID returned by `run`. This profile allows two trials,
one per variant, with zero retries and medium reasoning. Each trial starts a
fresh ephemeral Codex App Server session. The harness verifies the custom
skill list and thread configuration before submitting the prompt. Explicit
routing supplies the frozen skill through the App Server skill input.
An attempt-scoped private login file contains the current access credential and
omits the refresh credential. Only the trusted Codex process uses it.

The Mac profile supports fixtures with no executable toolchain or with a
supported local Node runtime. Codex edits the workspace under its named
Seatbelt profile. Its evaluation tools list and read workspace or selected
skill files and run Node checks against read-only snapshots. The local Node
executor denies network access and child processes. Each independent grader
gets a separate snapshot and its evaluator-owned inputs. The Mac profile uses
deadlines, output limits, and an estimated token budget. Hard CPU, memory, and
provider-call quotas require a different profile. The profile rejects protected
holdout runs. [Codex App Server](https://learn.chatgpt.com/docs/app-server) ·
[Codex permissions](https://learn.chatgpt.com/docs/permissions)

### OCI live profile

Use a dedicated non-root Linux worker with a local Docker Engine socket at `/var/run/docker.sock`. The worker process uses the caller's numeric UID inside the container so it can access the private bind mounts. Use `--oci-runtime podman` on a local rootless Podman worker with a user runtime directory. The Podman adapter uses keep-id mapping. Docker rootless and Docker user-namespace remapping are rejected by the Docker adapter.

The Podman adapter uses the local user service when `$XDG_RUNTIME_DIR/podman/podman.sock` exists. With a dedicated runtime directory that has no service socket, it uses the direct CLI and looks up the pinned image in the configured rootless store. For that mode, keep the same absolute `XDG_DATA_HOME` when building the image and running the harness. The adapter keeps its selected connection for cleanup. A resumed Podman run must match the saved connection and storage fingerprint before reconciliation. Historical interrupted Podman runs without that fingerprint require manual reconciliation on their original worker. Local tests on Podman 5.8.1 reproduced `ping_group_range` errors during concurrent service-backed container startup. Direct CLI pairing passed the same startup controls. [Podman storage and runtime directories](https://docs.podman.io/en/v5.8.1/markdown/podman.1.html)

The live worker uses Codex CLI `0.175.0` and selects its `:workspace` permission profile for both the shell probe and agent execution. It also needs a host and OCI security policy that allow the privately mounted gateway connection and nested unprivileged Bubblewrap. Docker's default namespace policy can reject the nested sandbox. The local rootless Podman VM with SELinux enforcing denied the worker's connection to the host gateway. An independent in-container probe reached Bubblewrap, where mounting its private `devpts` failed. Use a compatible evaluation worker and retain the filesystem, network, and process restrictions that the probe checks. The independent verifier uses the outer runtime's restrictions and a read-only candidate snapshot. [Docker seccomp documentation](https://docs.docker.com/engine/security/seccomp/) · [Codex Linux sandbox at the pinned release](https://github.com/openai/codex/blob/rust-v0.175.0/codex-rs/linux-sandbox/README.md)

From `evals/` on that Linux worker, load a scoped OpenAI Responses API credential into `EVAL_CODEX_API_KEY` through the worker's secret manager. Set `EVAL_MODEL` to an API model enabled for that credential. The first example runs one bounded agent trial. The controls under **Execution policy** apply.

```sh
docker build --tag evaluation-worker:local worker
export EVAL_WORKER_IMAGE="$(docker image inspect evaluation-worker:local --format '{{.Id}}')"
npm run --silent eval -- doctor --profile real --case general.shipping-threshold \
  --model "$EVAL_MODEL" --image "$EVAL_WORKER_IMAGE"
npm run --silent eval -- run --live --profile real --case general.shipping-threshold \
  --model "$EVAL_MODEL" --image "$EVAL_WORKER_IMAGE" --repetitions 1
```

The build acquires toolchain dependencies during preparation. The worker image ID pins those resolved bytes for the plan. To grade the optional engineering judgment criterion on the same case, set `EVAL_JUDGE_API_KEY` to a separate scoped credential and add `--judge-model "$EVAL_JUDGE_MODEL"` with an enabled Chat Completions model. Codex initialization checks credential presence. Provider authentication and effective model availability are observed on the first authorized call.

Run the `doctor` check with the agent key unset first. `CODEX_CREDENTIAL_MISSING` means the pinned worker passed the private transport, inner command sandbox and selected toolchain checks. The preflight requires a complete response from both TCP and Unix canaries before and after the nested check, and explicit `EPERM` from both connection attempts inside the pinned sandbox. Each declared tool must start under the same permissions and shell environment used for agent commands. `CODEX_TOOLCHAIN_MISSING` identifies a failed tool probe after the isolation checks. Rebuild historical worker images from the current checkout to obtain the versioned report.

Load the scoped key and repeat `doctor` to check the selected toolchains in the independent verifier. The environment record lists the inner observations under `agent.<tool>` and the verifier observations under the tool name. These probes establish startup under the respective policies. The command makes no model calls. If the transport or sandbox check fails, use a compatible worker and keep the network, filesystem, and process restrictions enabled.

For the bounded two-observation integration profile, use the same credentials and environment variables, then run `EVAL_RUN_REAL=1 npm run test:real`. Keep `EVAL_JUDGE_MODEL` unset for a Codex-only smoke. The integration checks actual skill mount visibility, baseline exclusion, structured events, grading and persistence.

### Run a controlled comparison on OCI

```sh
npm run --silent eval -- run --live --profile real --case general.shipping-threshold \
  --model "$EVAL_MODEL" --image "$EVAL_WORKER_IMAGE" --control --repetitions 3 --seed 19
npm run --silent eval -- list --kind runs
npm run --silent eval -- compare "$RUN_ID" \
  --baseline-variant baseline --candidate-variant treatment --json
```

Set `RUN_ID` to the run UUID returned by the execution. The default control exposes only the case's declared prerequisites. The treatment adds the target skills. A case with no prerequisites therefore has a no-custom-skill baseline. For a revision experiment, write an experiment with two `include` entries for the same skill in different variants and pin the prior variant's Git commit in `revision`. For ablation, start with the target composition and use `exclude` on one variant. Declare the treatment axes as `skill-presence`, `skill-revision`, or `routing` as applicable. List available experiment definitions with `list --kind experiments`.

### Review saved evidence

The [published evaluation records](../docs/engineering/records/evaluation/) include comparative results, coverage, verification output, and selected run audits. The commands below use the original local run store for replay and regrading.

```sh
npm run --silent eval -- status "$RUN_ID" --json
npm run --silent eval -- report "$RUN_ID"
npm run --silent eval -- report "$RUN_ID" --failures --json
npm run --silent eval -- report "$RUN_ID" --trial "$TRIAL_ID" --json
npm run --silent eval -- regrade "$RUN_ID" --trial "$TRIAL_ID" --json
npm run --silent eval -- reproduce "$RUN_ID" --live
npm run --silent eval -- resume "$RUN_ID" --live
```

Take `TRIAL_ID` from the saved summary. Regrading reads the captured workspace and can run eligible independent graders again. It creates a new assessment record. Reproduction starts another run and records environment changes. Resume operates on an incomplete run, preserves finalized observations, and starts fresh attempts for eligible work. Use `--live` for operations that can contact a configured provider.

To grade the optional engineering judgment on a sealed shipping-threshold trial, use a separate judge key and an enabled Chat Completions model that supports structured responses. In a local terminal, Node can load the ignored `evals/.env.local` file explicitly. The CLI also accepts the variables from the process environment.

```sh
node --env-file=.env.local dist/cli/main.js regrade "$RUN_ID" --trial "$TRIAL_ID" \
  --criterion engineering-judgment --judge-model "$EVAL_JUDGE_MODEL" --live --json
```

Set `EVAL_JUDGE_MODEL` in the shell before running that command. The judge receives the versioned rubric and its selected evidence files. Regrades preserve the original result. An invalid provider response is recorded as a grader error with available usage and cannot satisfy a required gate.

For a one-call check using a deliberately deficient toy implementation, run `node --env-file=.env.local verification/promptfoo-smoke.mjs "$EVAL_JUDGE_MODEL"` after `npm run build`. It exercises the live adapter with synthetic content and expects a structured fail verdict citing the supplied file. The result is a smoke check for the integration.

### Human assessment and calibration

```sh
npm run --silent eval -- review export "$RUN_ID" --trial "$TRIAL_ID" --out review-package.json
npm run --silent eval -- review import "$RUN_ID" --input assessment.json
npm run --silent eval -- regrade "$RUN_ID" --trial "$TRIAL_ID" --human-review "$REVIEW_ID"
npm run --silent eval -- calibrate "$RUN_ID" --json
```

Complete `assessment.json` using [the review schema](schemas/review.schema.json). Copy the subject, rubric version, evidence digest, and reference strings from the export. The export indicates whether the required evidence was captured. A passing assessment requires the complete declared evidence. Set `REVIEW_ID` to the returned content digest. Importing an assessment preserves the automated grade. Calibration compares original automated verdicts with human judgments on the same evidence and rubric version. It reports binary agreement and Cohen's kappa when the sample supports it, plus individual disagreements.

The property cases require review of the submitted generated-input tests in addition to mutation probes. `application.customer-state` requires review of reproduction evidence. The three technical design cases, `debugging.unknown-transient`, `formal.method-scope`, and `general.review-pages` require a review of the structured decision and the narrative together, using the supplied fixture context. The three TLA+ cases require review of the verification notes or design against the checked model. Pending required reviews leave the overall verdict indeterminate when the other criteria pass. An unconditional required criterion cannot be marked not applicable.

## Run an automated semantic programme

The harness can run a bounded diagnostic calibration through Promptfoo. An independent signed release and replayable qualification evidence are required to attach a live semantic policy to a new programme.
See the [semantic evaluation runbook](SEMANTIC_EVALUATION.md) for admission
rules, resource limits, the offline demonstration, and the live commands.

## Run a longitudinal evaluation

The maintainability pilot uses two provisional development cases. Each pair
starts from the same repository bytes. Only the initial treatment sees General
Engineering Standards. Every subsequent contributor starts a fresh, isolated
Luna session with the current task and the preceding submission's complete
eligible files, including untracked files, tests, examples, and documentation.

Run preparation from `evals/` with the complete signed native Codex package on
`PATH` and the existing file-backed sign-in. These commands do not run inference.

```sh
npm run build
npm run --silent eval -- longitudinal plan --out longitudinal-pilot.json
npm run --silent eval -- longitudinal doctor --plan longitudinal-pilot.json
```

Keep the frozen plan private. It contains every stage brief, grader resource,
rubric, and skill snapshot. Use the same plan for execution and the original
parent run ID for continuation. After separately authorizing live execution:

```sh
npm run --silent eval -- longitudinal run --live --plan longitudinal-pilot.json
npm run --silent eval -- longitudinal report "$RUN_ID" --out trajectory-results.json
```

The default plan schedules four pairs and at most 24 single-attempt stages.
Repeat `--case` to select specific longitudinal cases, use `--repetitions` to
set the paired repeat count, and use `--seed` for seeded matched assignment.
For example, plan only the export case with
`longitudinal plan --case general.longitudinal-export-jobs --repetitions 2 --seed 42 --out export.plan.json`.
Fresh plans screen distinctive fragments of future briefs before inheritance.
This screen detects substantial copied text and leaves paraphrase and knowledge
transfer to study design and review. Each stage
has a four-minute agent limit and a two-minute inactivity limit. Admission
reserves three stage allocations for each arm before beginning a pair. With the
pilot's 175,000-token estimate per stage, the programme budget is 4.2 million
estimated tokens. Observed overshoot can close admission to later pairs. An
already admitted arm retains its stage allocations. Native Codex does not
enforce this as a provider token limit.

The candidate is captured before verifier execution. Its successor binds to
that child's run, attempt digest and seal. Mandatory failures end the
trajectory and downstream tasks are recorded as not reached. Grading errors,
withheld snapshots, and infrastructure failures are indeterminate engineering
observations. An interrupted child with a durable attempt start can be
reconciled without another agent attempt. An unconfirmed dispatch with a missing
child record is reported as missing evidence and left unreplayed.

The export case pauses at each stage if its mandatory runbook assessment is
pending. The report lists other runnable trajectories separately. Export review
packets with randomly ordered identifiers and keep the mapping file private.
The reviewer uses the task, repository evidence and rubric in the packet and
returns the specified JSON array. Include scores of 1 for pass, 0 for fail, or
`null` for insufficient evidence. Use the independent human's approved response:

```sh
npm run --silent eval -- longitudinal review-export "$RUN_ID" \
  --out blinded-review.json --index private-review-index.json
npm run --silent eval -- longitudinal review-import "$RUN_ID" \
  --input human-assessments.json --index private-review-index.json
npm run --silent eval -- longitudinal resume "$RUN_ID" --live \
  --human-review "$STAGE_RUN_ID/$REVIEW_ID"
```

Repeat `--human-review` for each required assessment being applied. Review
records are additive and reference the sealed submission. Apply optional
findings to a read-only report by using the same flag with
`longitudinal report`. Keep the reviewer blind to arm, prior verdicts and the
trajectory report. A historical child run can be inspected with the existing
`report` command. The programme is read with `longitudinal report`. Its stage
run IDs, trial IDs, seals and digests link results to the individual
`runs/<stage-run>/trials/<trial>/attempts/00001.json` records in the store.

### Author and qualify a longitudinal case

Add exactly two `followUps` entries to the versioned case, each with a separate
task brief and grader list. Place future briefs beside the initial task,
outside the fixture. The fixture contains shared project conventions and
published public contracts. Keep verifier inputs and rubrics under
`evaluation/`. Register the case in the development dataset and keep it
provisional until independently reviewed.

Reuse the ordinary graders for each stage. Verify retained public behavior
under the current contract, including replacement requirements. A semantic
quality criterion can compare complete current and predecessor evidence.
Mandatory requirements need a visible source in the task or project contract.
An optional ownership or maintainability finding cannot reverse a mandatory
verdict. The export case runs the submitted suite on the original project and a
behaviorally equivalent interface. The tests must pass both and expose
independently injected faults in output formatting and retry delay through
assertions on exercised behavior. A recorded test command provides a separate
process observation when the operation completed and returned test results.

The unit of analysis is a paired three-stage trajectory. Count failed initial
changes in the assigned denominator. Compare extension, requirement-change
and combined follow-up time and tokens only where both arms successfully
completed the relevant stages. Report lifecycle effort for every arm, including
failed and incomplete attempts. Time, tokens and actual reported cost have
separate fields. Treat reviewer findings on inherited repairs and documentation
quality as evidence about the artifacts. The pilot has four paired trajectories
and supports exploratory comparisons.

## Plan and read a matched study

With two variants and a seed, ordinary planning shuffles case and repetition
blocks and assigns the first arm within each block. Family, case and model
identify a block. Use one agent worker for a prespecified study. The report
shows planned and observed order, counts unresolved pairs with their
plausible extremes, and reports win, loss and tie counts. Complete-case
estimates weight cases equally within families and use one weight per family.
The interval assumes independent family blocks. A zero control success rate
leaves the relative rate undefined.

A named experiment can freeze a `study` with a population, observation
window, minimum family count and sample-size basis, effect margin and
confidence, and maximum added agent duration. Prespecify superiority,
non-inferiority or equivalence and the family weights if needed. Record the
sample-size simulation and any claims requiring separate comparisons before
dispatch. The duration limit is a sample mean for matched successful arms.
Review sampling, interference, missingness and family independence before
generalizing or using the result for a release decision. Current provisional
cases and development data support exploratory observations.

Validation datasets require a frozen `selection` register with population,
sampling frame, custodian, included and excluded candidates, case versions,
reasons and prior exposure. Declared lineage, identical fixture contents across
renamed paths, and task and fixture similarity can quarantine overlap with
development or regression. Independent custody and review establish exposure
and semantic overlap beyond the screening rules.

## Add a case

```sh
mkdir -p cases/project
cp -R fixtures/case-template cases/project/integer-rounding
```

Start from [the template](fixtures/case-template/README.md). Register the sample case in the development dataset. Adapt its fixture and independent oracle for your own task. Increment the case or dataset version when its contract changes.

```sh
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const path = "datasets/development.json";
  const dataset = JSON.parse(readFileSync(path, "utf8"));
  const id = "project.integer-rounding";
  if (!dataset.cases.includes(id)) {
    dataset.cases.push(id);
    dataset.cases.sort();
    dataset.version += 1;
    writeFileSync(path, JSON.stringify(dataset, null, 2) + "\n");
  }'
npm run --silent eval -- validate
npm run --silent eval -- plan --case project.integer-rounding --dataset development \
  --profile offline --out new-case.plan.json
```

Plan files contain private evaluator inputs and should stay in a private local directory. Include a passing reference outcome and a deliberately defective outcome when calibrating a new grader. Keep visible task text under the case directory and private rubric, schema, and replacement inputs under `evaluation/`. The agent receives only the declared task, fixture, and selected skills.

## Architecture

```mermaid
flowchart LR
  CLI[CLI] --> App[Application use cases]
  App --> Domain[Plans, lifecycle and acceptance]
  App --> Catalogues[Skill and evaluation catalogues]
  App --> Coordinator[Evaluation coordinator]
  Coordinator --> Runner[Agent and workspace ports]
  Coordinator --> Grade[Independent grading]
  Coordinator --> Evidence[Filesystem evidence store]
  Runner --> Worker[Codex worker or scripted subprocess]
  Grade --> Verifier[Deterministic verifier]
  Grade --> Judge[Promptfoo provider]
  Evidence --> Reports[Reports, comparison and review]
```

The package is feature-first. Domain code owns identities, plan invariants, lifecycle rules, budgets, and statistics. The bootstrap assembles application use cases and infrastructure dependencies. Promptfoo supplies an independent provider call through its public Node API. Canonical run contracts and acceptance live in the harness. [Promptfoo Node API](https://www.promptfoo.dev/docs/usage/node-api-reference/)

### Run lifecycle

```mermaid
flowchart TD
  Plan[Validate and freeze plan] --> Preflight[Check tools and isolation]
  Preflight --> Reserve[Claim run and reserve attempt]
  Reserve --> Prepare[Create fresh workspace]
  Prepare --> Execute[Run agent]
  Execute --> Capture[Terminate worker and capture evidence]
  Capture --> Transient{Retryable infrastructure failure}
  Transient -->|Within retry and budget limits| Reserve
  Transient -->|Final observation| Grade[Grade sealed workspace snapshot]
  Grade --> Publish[Publish result and run seal]
  Publish --> Aggregate[Aggregate and report acceptance]
  Execute --> Cancel[Cancel and preserve partial evidence]
  Reserve --> Exhaust[Record unavailable budget]
  Cancel --> Aggregate
  Exhaust --> Aggregate
```

### Control and treatment

```mermaid
flowchart LR
  Inputs[Same case, fixture, grader, model and limits]
  Inputs --> Control[Control skills]
  Inputs --> Treatment[Treatment skills]
  Control --> C[Independent repeated sessions]
  Treatment --> T[Independent repeated sessions]
  C --> Pair[Align observations by case]
  T --> Pair
  Pair --> Report[Pass rates, paired differences and uncertainty]
```

### Grading and acceptance

```mermaid
flowchart TD
  Evidence[Captured files, events and measurements] --> Criteria[Independent criteria]
  Criteria --> Gates{Mandatory criteria resolved}
  Gates -->|Conclusive failure| Fail[Trial fails]
  Gates -->|Missing or error| Unknown[Trial indeterminate]
  Gates -->|All pass| Pass[Trial passes]
  Fail --> Policy[Run acceptance policy]
  Pass --> Policy
  Unknown --> Policy
  Execution[Cancelled, failed or exhausted execution] --> Policy
  Policy --> Decision[Accepted, rejected or inconclusive]
```

The TLA+ cases use evaluator-owned TLC specifications to check the candidate model's invariant and transition requirements.
Reachability checks confirm that required operations occur within the declared finite bounds. The isolated suite exercises
known defects, repairs, and alternative implementations using the pinned verifier. The seal case checks terminal state and
completion count. Its model does not expose a duplicate request or the response returned to a caller.

The automatic copy-edit routing case requires a TLC-capable profile so the agent has an opportunity to run the checker.
Its optional trace criterion counts completed commands containing `tlc2.TLC` or `/opt/eeh/tla2tools.jar`. Review the
recorded command to distinguish tool execution from a text match. Invocations hidden inside a script are outside this
trace criterion's coverage.

## Contracts and operating policies

### Definitions and datasets

JSON files are checked against the strict Zod schemas used at runtime. Generated schemas in `schemas/` describe the versioned exchange formats. Definition versions are explicit. Canonical JSON sorts object keys by code-unit order and preserves array order. SHA-256 covers canonical records. Skill digests cover sorted relative paths, the SHA-256 of exact file bytes, and executable bits. Git revision and dirty status are recorded separately. A Git revision can retrieve a historical version without changing the checkout.

- **Development** contains 40 provisional engineering cases across ten public skills. Use these for iteration.
- **Regression** includes the offline arithmetic fixture. Add previously established failures with provenance and human review.
- **Validation** supports separately authored cases and disallows development family overlap.
- **Protected holdout** requires an independently controlled root containing `cases/` and `datasets/`, reviewed cases, reciprocal membership, and documented human admission. No protected dataset ships here. Use `--profile holdout --holdout-root "$HOLDOUT_ROOT" --dataset "$HOLDOUT_DATASET" --store "$PRIVATE_RUN_STORE"` with the live options. The store and export destinations must be private and outside the checkout. Select saved protected runs with `--restricted` and an explicit `--store`. Detailed exports require an explicit private `--out` path.

Catalogue discovery follows nested distribution directories until it finds a skill manifest. New skills may have no cases. `coverage` marks them unevaluated while retaining their requirements. It maps criterion-level references to each skill digest. `coverage --run RUN_ID` also shows live and scripted observations for the matching frozen case and skill revisions. Provisional cases and pending evidence remain visible.

The [catalogue qualification record](../docs/engineering/records/evaluation/catalogue-qualification-2026-12-09.md) summarizes case dispositions, the supporting offline controls, and the proposed pilot programme.
The [development tranche record](../docs/engineering/records/evaluation/development-tranche-2026-12-09.md) records the new requirement coverage and native pilot commands.

### Engineering Feedback provenance

Validate an explicitly supplied, sanitized observation against the version 1 Engineering Feedback contract. Store the observation according to the applicable review policy before referencing it as a case source.

```sh
npm run --silent eval -- validate --feedback ../skills/engineering-feedback/examples/feedback-example.yaml
```

The command returns `observation` with `id`, `schemaVersion`, and `contentDigest`. Copy that object into a case's `provenance.observations` array and set `provenance.origin` to `engineering-feedback`. The digest identifies the exact submitted bytes. Optional `skills` and `requirements` fields link the observation to skill IDs and requirement references. Existing cases can retain their string provenance. Consult the [feedback schema](schemas/feedback.schema.json) and [case schema](schemas/case.schema.json).

The harness retains the provenance in the frozen plan, result, and report. It reads only the named input file and treats links as data. The agent receives the case task and fixture without the submitted record, path, or provenance. Human review, sanitization, and case authoring occur outside the validation command. Collection, triage, publication, and automatic case generation remain outside the harness.

### Execution policy

Configuration precedence is CLI override, named profile, repository defaults, then built-in defaults. `config.json` sets discovery roots. Credentials resolve from the explicitly named environment variables. A resolved plan bundles the case, fixture, grader resources, trial order, skill bytes, and effective settings. A plan saved with `plan --out PATH` can be executed with `run --plan PATH --live`; selection overrides are rejected for frozen inputs.

Codex runs with unattended approvals, structured JSON Lines output and ephemeral session state. The OCI worker has repository task files and read-only copies of declared skills in the isolated user skill directory. Its host credential remains in an attempt-specific Responses relay. The relay accepts a bounded, single-flight request stream for the selected model and filters remote tool types. The OCI runtime provides outer isolation. Codex's native inner sandbox must deny task access to the relay over both loopback and Unix sockets. A credential-free probe checks the same mount layout and proves the bridge is reachable by the worker before checking task denial. System skills bundled with Codex may remain available. Trace evidence for skill access comes from observable successful file reads. Availability, a request to invoke a skill, and observed instruction access are distinct. [Codex non-interactive mode](https://learn.chatgpt.com/docs/non-interactive-mode) · [Codex skill discovery](https://learn.chatgpt.com/docs/build-skills)

The scripted adapter is confined to the harness integration case. Its output uses no provider and is identified as scripted in each result. The portable scripted profile allows data-only independent grading. Linux verification runs in a read-only, network-disabled OCI worker with memory, CPU, PID, file and output limits. The macOS Seatbelt adapter supports bounded Node verification when the host permits its restricted profile. For black-box probes, the coordinator owns the expected answers and sends only stimulus inputs and selected replacement files into the sandbox.

Concurrency, retry count, total attempts, deadlines, inactivity, output and artifact size are configurable. OCI enforces memory, CPU, PID and individual file limits. Capturing a workspace enforces the declared aggregate snapshot limit. Use a quota-backed scratch filesystem on live workers when enforcement of an aggregate writable-disk limit is required. Token or monetary budgets are estimated admission limits. Reservations include attempts and judge calls. Usage can overshoot while calls are in flight. Unknown usage consumes the reservation. Token reconciliation uses the greater available total when provider and split counters differ. Some Promptfoo provider responses omit split counters, and Promptfoo can represent omitted counters as zero. Monetary estimates require a usable breakdown and an explicit pricing source, version and rates. These adapters reject strict spend guarantees. The default live profile uses estimated token limits and bounded Responses call counts.

A two-variant run admits both first attempts for a case and repetition together. Each arm has its own reservation. An already reserved counterpart can start after reconciliation records an overshoot. Retries, judge calls and new pairs still require room in the shared budget. Unused reservations are released at finalization. An overshoot leaves the run budget-failed and preserves any conclusive trial grades.

### Evidence and acceptance

The private store is owned and created by the harness. Each run has a versioned plan, manifest, structured event log, per-trial attempt and result records, and a sealed finalization with summary, report and structured failures. A trial's persistent identity is its run UUID and immutable plan trial ID. Attempts have separate sequence numbers and workspace identities. Artifact records use canonical SHA-256 envelopes, fsync, and atomic publication. Finalized reads and regrades follow the sealed references. Resume rejects unsealed attempt, result or budget records that would affect a finalized history. Review records, regrades, comparisons and later finalizations are append-only.

Deterministic graders act on captured files, recognized events and independent executions. Model judges receive bounded evidence without variant or model labels and return strict, evidence-backed verdicts. Model grades remain provisional pending calibration. Trial verdicts and process outcomes are separate. A failed mandatory criterion prevents a pass. Evidence errors and missing evidence keep mandatory gates unresolved. Weighted scores use the sum of available criterion weights as the denominator, and the report gives both assessed and eligible weights.

The primary pass rate uses all planned observations. The conditional rate uses conclusive passes and failures. Both include Wilson intervals where the denominator is nonzero. An interval treats each trial as an independent binary observation. Repeated trials share a task and do not establish independent task coverage. Comparisons reject incompatible cases, fixtures, graders, effective model and reasoning for the selected trials, other agent settings, and environments unless `--descriptive` is requested. Descriptive comparisons produce an inconclusive acceptance decision.

Comparison schema version 2 counts complete and incomplete pairs. Paired effects require two conclusive verdicts for the same case and repetition. Reports count withheld snapshots separately. A withheld snapshot by itself leaves any dependent engineering checks unresolved.

### CLI and CI

| Command                                          | Use                                                    |
| ------------------------------------------------ | ------------------------------------------------------ |
| `doctor`, `list`, `validate`, `coverage`, `plan` | Inspect definitions, environment, and frozen inputs    |
| `run`, `resume`, `status`, `report`              | Execute, recover, and inspect a run                    |
| `compare`, `regrade`, `reproduce`                | Compare or rerun a controlled experiment or assessment |
| `review export`, `review import`, `calibrate`    | Work with blinded human assessments                    |
| `clean RUN --dry-run` and `clean RUN --delete`   | Check and apply managed retention                      |

Commands provide `--help`. Use `npm run --silent eval --` with `--json` for machine output. Errors use structured stderr. Exit codes are 0 for successful operation, 2 for rejection, 3 for input or compatibility errors, 4 for infrastructure or integrity failures, 5 for incomplete acceptance, and 130 for cancellation.

Default GitHub Actions run locked offline checks. The manual live action targets the default branch and a dedicated `evaluation-isolated` Linux runner with an environment-scoped credential. Protected holdout is a separate operator action. Review the CI job and private worker logs for run evidence.

Cleanup acts on one harness-managed run and waits for its profile's retention period. It protects active runs and requires `--delete` for removal. A stale owner is recoverable only when the previous host and process state can be verified. For a damaged or remotely owned run, stop and inspect the original worker before touching its lease.

## Requirements and verification map

| Specification      | Implementation contract                                                                              | Verification entry point                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| §§5–11, 18         | Strict catalogue, protected sources, snapshots, frozen plans, selections and variant compatibility   | `npm test`, `eval validate`, `eval coverage`                                                       |
| §§12–15, 20–22, 29 | Coordinator lifecycle, budgets, secure workspaces, event evidence, integrity, recovery and retention | `npm run test:integration`, `npm run test:isolated`, [scheduler model](verification/Scheduler.tla) |
| §§16–19, 25–26, 28 | Deterministic and Promptfoo graders, human review, acceptance, metrics and failure records           | `npm test`, `npm run test:integration`, `npm run test:real`                                        |
| §§23–24, 31–33     | CLI, schemas, operational checks and CI                                                              | `npm run check`, separate isolated and live profiles                                               |
| §27                | Eight individual-skill groups and five composition or end-to-end cases                               | `eval list --kind cases`, case reference tests and authorized live runs                            |

| Supplemental specification | Implementation contract                                                                                           | Verification entry point                                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| §§2–6, 10                  | Preserve the ports and adapters, discover nested skills, declare capabilities and compare compatible observations | `npm test`, `coverage --run`, native and OCI `doctor`                                                                                        |
| §§7–8, 14                  | Isolate execution and credentials, account for resources, seal evidence and recover interrupted runs              | `npm run test:isolated`, recovery and publication tests, live profile preflight                                                              |
| §§9, 11, 13                | Validate independent grades and representative engineering cases across required toolchains                       | `case-conformance.test.ts`, `formal-cases.integration.test.ts`, observed Mac evidence and regrades, restricted OCI and live Promptfoo checks |
| §12                        | Validate the canonical Engineering Feedback contract and preserve evaluator-only provenance                       | `validate --feedback`, `feedback.test.ts`                                                                                                    |
| §§15–17                    | Run ordinary CI offline and require a separate authorization for live trials                                      | `npm run check`, offline CI and manual live workflow                                                                                         |

Live execution uses the prerequisites for the selected profile. The native macOS profile uses Seatbelt and a local Codex sign-in. The OCI profile uses a compatible worker and scoped credentials. The initial benchmark and all rubric examples remain provisional. The scheduler model checks a finite abstraction of claims, completions, retries and cancellation. The executable tests verify the implementation separately. A run may complete with failing engineering observations.
