# Agent Skills

Engineering standards and specialist methods for AI coding agents.

A collection of reusable [Agent Skills](https://agentskills.io/specification) for designing, implementing, reviewing, debugging and verifying software. The skills emphasize correctness, maintainability, architectural judgment and simplicity.

The collection separates engineering standards, which define the required properties of software and its artifacts, from specialist skills, which provide methods for solving specific engineering problems. Each specialist skill can be used independently or combined with the applicable standards.

The goal is to improve engineering outcomes without imposing unnecessary architecture, process or agent context. Skills are developed using a shared evaluation methodology.

## Skills

| Skill | Purpose |
| --- | --- |
| `general-engineering-standards` | Language-independent standards for architecture, implementation, security, reliability, testing, documentation and verification. |
| `typescript-engineering-standards` | TypeScript standards for object-oriented design, type safety, contracts, immutability, modules, asynchronous execution and tooling. |
| `python-engineering-standards` | Python standards for object-oriented design, static typing, Pydantic, immutability, resource management and tooling. |
| `technical-design` | Develop evidence-based technical designs, resolve consequential decisions and define verifiable implementation increments. |
| `formal-verification` | Establish formal correctness properties through model checking, theorem proving or implementation-level verification. |
| `property-based-verification` | Verify implementation properties across generated inputs and operation sequences using tools such as fast-check and Hypothesis. |
| `application-verification` | Verify actual software behavior through supported interfaces and establish reusable, project-specific verification procedures. |
| `debugging` | Investigate defects through causal hypotheses and controlled experiments, verify corrections and identify opportunities for recurrence prevention. |

## How the skills work

### Engineering standards

The general skill provides the common engineering foundation. Language-specific skills extend it with native language mechanisms and explicit exceptions, without duplicating shared guidance.

Apply the general skill alongside every applicable language-specific skill. Mixed-language projects should apply both overlays to their respective languages.

```mermaid
flowchart TD
    A[Authorized task and project requirements] --> B[General engineering standards]
    B --> C{Applicable languages}
    C -->|TypeScript| D[TypeScript engineering standards]
    C -->|Python| E[Python engineering standards]
    C -->|Other| F[General standards only]
    D --> G[Apply relevant rules to the work]
    E --> G
    F --> G
    G --> H[Verify applicable completion criteria]
    H --> I[Report results and limitations]
```

The standards describe how to apply architectural and implementation patterns correctly, not which patterns every project must adopt. A small utility does not need Domain-Driven Design, CQRS, a Unit of Work or an event bus simply because those patterns are covered.

### Technical design

Develop a design from established requirements, codebase evidence and project constraints. Separate existing behavior from proposed changes, compare consequential alternatives and define the interfaces, responsibilities, invariants and verification criteria needed for implementation.

```mermaid
flowchart TD
    A[Requirements and constraints] --> B[Research existing system]
    B --> C[Evaluate alternatives and resolve decisions]
    C --> D[Define system and program design]
    D --> E[Structure verifiable implementation increments]
    E --> F[Review requirements and design consistency]
    F -->|Material gap| C
    F -->|Sufficient| G[Technical design and acceptance criteria]
```

The default deliverable is a coherent technical design. Produce separate decision records or implementation plans only where justified. Design effort is proportional to uncertainty, risk and the cost of rework. Routine changes do not require a separate design document.

### Formal verification

Establish whether a specified property holds within defined assumptions and a stated verification scope. Select the method according to the required guarantee, rather than translating all production code into a formal language.

```mermaid
flowchart TD
    A[Required correctness property] --> B[Specify property, assumptions and bounds]
    B --> C{Select verification method}
    C -->|State transitions and interleavings| D[Model checking]
    C -->|Mathematical properties| E[Theorem proving]
    C -->|Constraints or supported code| F[Constraint or program verification]
    D --> G[Execute verifier]
    E --> G
    F --> G
    G --> H[Check validity, sensitivity and correspondence]
    H --> I{Evidence sufficient?}
    I -->|No| J[Investigate counterexample or limitation]
    J --> K[Refine artifact or report unresolved result]
    I -->|Yes| L[Report result and precise assurance scope]
```

TLA+ and TLC, Lean 4 and SMT solvers are candidate tools, not mandatory dependencies. The skill distinguishes verified models and mathematical proofs from claims about production implementations. A passing model does not establish implementation correctness without evidence of correspondence.

Maintained verification artifacts record their covered implementation, assumptions, revision and reproducible commands. Passing property-based tests do not constitute a formal proof.

### Property-based verification

Verify important invariants, transformations and state transitions by executing actual implementation code with generated inputs. Prefer fast-check for TypeScript and Hypothesis for Python when generated testing is justified, integrated into the existing test runner.

```mermaid
flowchart TD
    A[High-value invariant or contract] --> B[Define property and independent oracle]
    B --> C[Generate relevant inputs or operation sequences]
    C --> D[Execute actual implementation]
    D --> E{Property holds for this execution?}
    E -->|Yes| F[Continue within exploration budget]
    F -->|More cases| C
    F -->|Run complete| G[Report observed results and limits]
    E -->|No| H[Shrink and reproduce counterexample]
    H --> I[Investigate failure and retain regression]
```

Generated tests complement conventional unit, integration and end-to-end tests. Target properties where input or state-space complexity makes example-only testing insufficient. Preserve meaningful negative cases, independent assertions, shrinking and reproducibility. Do not introduce a property-testing dependency or excessive test volume without an identified benefit.

### Application verification

Verify the actual application through its supported user or consumer interfaces, including web applications, APIs, CLIs, libraries and distributed workflows. Discover and reuse existing startup commands, tests, fixtures and automation before introducing new infrastructure.

```mermaid
flowchart TD
    A[Required application behavior] --> B[Discover repository and existing verification]
    B --> C[Select relevant journeys]
    C --> D[Prepare isolated environment and check readiness]
    D --> E[Exercise supported interface]
    E --> F[Verify observable outcomes and side effects]
    F --> G[Capture evidence and clean up owned resources]
    G --> H[Report results and limitations]
    H -->|Repeated verification warrants it| I[Maintain reusable guide and journeys]
    I -->|Existing commands insufficient| J[Add minimal control CLI]
    I --> C
    J --> D
```

For recurring verification, maintain a project-specific verification guide and selected journeys. These teach future agents how to launch, operate, verify and clean up the application. A small control CLI or project-local skill is optional when existing tools cannot provide a repeatable procedure.

The skill supports both greenfield and existing projects. It does not require a new test framework, control CLI or persistent documentation for a one-off check.

### Debugging

Investigate uncertain or non-obvious defects using scientific troubleshooting: characterize the failure, form testable causal hypotheses, conduct discriminating experiments and verify the resulting correction.

```mermaid
flowchart TD
    A[Observed failure] --> B[Characterize and reproduce]
    B --> C[Form hypothesis and predict observation]
    C --> D[Conduct controlled investigation]
    D --> E{Sufficient causal evidence?}
    E -->|No| F[Reassess assumptions]
    F --> C
    E -->|Yes| G[Recommend or implement authorized correction]
    G --> H[Repeat failure and regression checks]
    H -->|Failure persists| F
    H -->|Correction verified| I[Record disposition and evidence]
    D -->|Investigation blocked or no longer justified| J[Report uncertainty and remaining work]
```

Investigations are proportional to risk. A defect does not require exhaustive causal analysis once sufficient evidence exists for effective correction and verification. Routine compiler diagnostics and obvious local corrections do not require activation of this skill.

The debugging record captures the problem, affected revision, investigation evidence, recommended action, implemented modifications, repeated checks and final disposition. For serious or recurring problems, a separate process-assessment referral records potential weaknesses in the engineering process. Both formats can be incorporated into an existing issue or completion report.

### Process feedback

Technical closure and process improvement are distinct. A corrected defect may expose a weakness in requirements, engineering standards, tooling, agent execution or verification gates. The debugging skill provides a structured handoff to a future process-assessment capability.

```mermaid
flowchart TD
    subgraph TC[Technical correction]
        A[Observed defect] --> B[Scientific debugging]
        B --> C[Correction and verification]
        C --> D[Debugging record]
    end
    D --> E{Assessment warranted?}
    E -->|No| F[Technical disposition recorded]
    E -->|Yes| G[Process assessment referral]
    subgraph PI[Process improvement - future capability]
        G --> H[Assess contributing engineering processes]
        H --> I[Propose preventive action]
        I --> J[Evaluate effectiveness against baseline]
        J -->|Effective and approved| K[Adopt and monitor improvement]
        J -->|Ineffective| I
    end
    K -.-> L[Engineering standards, tools and factory workflows]
```

A referral may also be made before technical closure when evidence or severity warrants it. The feedback loop is a target design, not an implemented factory runtime or process-assessment skill. Technical verification does not establish that a process improvement is effective.

## Composition

Engineering standards govern applicable artifacts throughout the work. Specialist skills are selected according to the task, not imposed as sequential lifecycle stages.

| Task | Applicable skills |
| --- | --- |
| Routine TypeScript change | General + TypeScript |
| Design a new Python subsystem | General + Python + Technical Design |
| Verify complex domain invariants | General + language overlay + Property-Based Verification |
| Analyze a distributed protocol | Formal Verification; Technical Design where relevant |
| Verify a new web application workflow | General + TypeScript + Application Verification |
| Investigate an intermittent regression | Debugging; Application or Property-Based Verification where relevant |

For example, formal verification may inform a design before implementation, and application verification may reproduce a defect before debugging. Load only the specialist methods that provide additional value.

## Installation

The skills follow the open Agent Skills specification and are intended for distribution through [skills.sh](https://skills.sh).

Once the repository is published, run the following command from your project, replacing `OWNER/REPOSITORY` with the GitHub repository name:

```sh
npx skills add OWNER/REPOSITORY
```

To install only the skills relevant to your project:

**TypeScript**

```sh
npx skills add OWNER/REPOSITORY --skill general-engineering-standards
npx skills add OWNER/REPOSITORY --skill typescript-engineering-standards
```

**Python**

```sh
npx skills add OWNER/REPOSITORY --skill general-engineering-standards
npx skills add OWNER/REPOSITORY --skill python-engineering-standards
```

**Specialist skills**

```sh
npx skills add OWNER/REPOSITORY --skill technical-design
npx skills add OWNER/REPOSITORY --skill property-based-verification
npx skills add OWNER/REPOSITORY --skill application-verification
npx skills add OWNER/REPOSITORY --skill formal-verification
npx skills add OWNER/REPOSITORY --skill debugging
```

Install companion standards explicitly. Specialist skills do not require another skill, but apply the relevant engineering standards when available. For supported agents, installation options and updates, see the [Skills CLI documentation](https://github.com/vercel-labs/skills).

## Usage

Compatible coding agents can discover skills automatically. For projects that require consistent adherence to the standards, configure mandatory loading of the applicable engineering standards where supported and add the following instructions to the project's `AGENTS.md` or equivalent agent configuration:

```markdown
## Engineering standards

When designing, implementing, refactoring, reviewing, debugging or verifying software:

- Apply general-engineering-standards.
- For TypeScript and TSX, also apply typescript-engineering-standards.
- For Python, also apply python-engineering-standards.
- For mixed-language work, apply the relevant standards to each language.
- Select specialist skills according to the task and their applicability.
- Load only the references relevant to the task.
- Follow the skills' applicability, precedence, scope and verification rules.
```

Installation alone does not guarantee skill activation. The skills use progressive disclosure: each `SKILL.md` provides core instructions and routes the agent to detailed references when needed. Templates are optional where equivalent project artifacts exist.

## Engineering foundations

The collection uses BCP 14 normative terminology ([RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174)), adapted requirements and verification principles from the NASA Systems Engineering Handbook and ECSS, and technical writing principles from ASD-STE100. Applicable technical specifications inform individual engineering rules.

Specialist methods also draw on established formal verification and property-testing methodologies, Google SRE scientific troubleshooting, Lauren Tan's [PStack](https://github.com/cursor/plugins/tree/main/pstack) and HumanLayer's [design and implementation workflows](https://docs.humanlayer.com/explanation/workflow-phases).

These are tailored engineering practices, not a claim of full aerospace standards compliance or adoption of another project's entire development process.

## Evaluations

Engineering skills should improve the software an agent produces, not merely make its instructions more detailed.

The evaluation approach follows OpenAI's [Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills). Each experiment uses a representative engineering task, a controlled starting repository and independent grading of the resulting implementation or artifact.

A shared TypeScript evaluation harness runs the Codex CLI, manages isolated workspaces, records execution traces and grades results. Its initial implementation evaluates the three engineering standards; the target architecture supports independent specialist evaluations and their composition without separate runners.

```mermaid
flowchart TD
    A[Versioned case and selected skills] --> B[Isolated workspace]
    B --> C[Coding agent]
    C --> D[Produced artifacts and execution trace]
    D --> E[Independent grading]
    E --> F[Evaluation report]
    F --> G[Compare against baseline and regressions]
```

### What is measured?

| Dimension | Evidence |
| --- | --- |
| Correctness | Compilation, existing tests, hidden acceptance tests, static checks and scope constraints. |
| Engineering quality | Applicable engineering rules, architectural decisions, artifact quality and maintainability. |
| Verification quality | Actual observations, reproducibility, independent checks and accurate reporting of limits. |
| Agent behavior | Skill selection, observed reference reads, commands and verification steps. |
| Efficiency | Token consumption where available, execution time, command counts and scope of changes. |

Functional correctness is a mandatory gate for implementation tasks. An implementation that fails its acceptance tests cannot pass on style alone. Specialist tasks also require valid evidence appropriate to their outcome; a proof, design or debugging report must not imply guarantees that were not established.

Hidden acceptance tests, calibration solutions and protected holdout cases remain outside the candidate workspace. Qualitative review can supplement deterministic grading, but it does not replace it where independent executable evidence is available.

### Datasets

| Dataset | Purpose |
| --- | --- |
| Development | Identify weaknesses and improve skill instructions. |
| Validation | Compare candidate skill versions on distinct tasks not used for development. |
| Regression | Detect the recurrence of known or representative failure modes. |
| Protected holdout | Independently assess a frozen release candidate before release. |

The protected holdout is maintained separately from public datasets and must not be used to develop or tune the skills.

Experiments compare agents with and without the relevant skills, keeping the task, starting repository, model, reasoning effort, permissions and budget consistent. Repeated runs help account for variability in agent behavior. Explicit invocation and automatic skill selection are evaluated separately.

Specialist evaluations should include independent and combined treatments, negative activation cases, and brownfield repositories. Longitudinal evaluations across successive changes can assess maintainability beyond isolated tasks. These are evaluation objectives, not claims that the additional suites have already been implemented or executed.

### Running evaluations

The initial evaluation harness requires Node.js 22.13 or newer, Git and pnpm. Live experiments additionally require the documented Docker environment and Codex API credentials.

See [evals/README.md](evals/README.md) for environment setup, fixture tooling and the full CLI reference.

Install dependencies and verify the harness without making model calls:

```sh
pnpm install
pnpm eval:list
pnpm eval:typecheck
pnpm eval:unit
pnpm eval:self-test
```

The self-test checks the graders against known passing and failing implementations. It does not measure agent performance.

After configuring the evaluation environment and setting `MODEL` to the Codex-compatible model identifier:

```sh
# Preview a controlled experiment without model calls.
pnpm eval --dataset development --routing natural --repeat 3 --dry-run

# Run a small baseline-versus-full-skills experiment.
pnpm eval:smoke --model "$MODEL" --routing natural

# Evaluate the development dataset.
pnpm eval:development --model "$MODEL" --routing natural --repeat 3

# Evaluate independent validation and regression cases.
pnpm eval:validation --model "$MODEL" --routing natural
pnpm eval:regression --model "$MODEL" --routing natural
```

The initial harness supports `baseline` (no collection skills), `general` (general skill only) and `full` (all three original engineering skills available). Use `--case` and `--variants` to narrow an experiment, and `pnpm eval:compare <previous-run> <candidate-run>` to compare recorded results. Per-skill selection and specialist suite integration remain planned work; do not assume `full` already includes the expanded collection.

## Repository structure

The intended maintenance repository layout separates installable skills from evaluation infrastructure:

```text
skills/
├── general-engineering-standards/
├── typescript-engineering-standards/
├── python-engineering-standards/
├── technical-design/
├── formal-verification/
├── property-based-verification/
├── application-verification/
└── debugging/
evals/
├── suites/                 # Skill-specific and integration datasets
├── src/                    # Shared evaluation engine and CLI
├── graders/                # Reusable grading capabilities
├── tests/                  # Evaluation-engine tests
├── validation/             # Grader calibration evidence
└── README.md
docs/                       # Engineering decisions and methodology
```

Each skill contains a `SKILL.md` entry point and any supporting references, assets or scripts. Evaluation cases, grader implementations and maintainer documentation remain outside installable skill directories.

The initial bundle uses root-level skill directories and `evals/datasets/`. The layout above is the target for the maintenance repository; suite-specific discovery and selection are not yet implemented in the initial harness.

## Contributing

Changes to skills should be driven by evidence from agent behavior and engineering outcomes.

1. Identify a concrete engineering or skill-selection failure.
2. Add or refine a representative evaluation case.
3. Review the case and calibrate its graders against passing and failing artifacts.
4. Make the smallest effective change to the relevant skill or enforcement mechanism.
5. Run the affected evaluations and compare results against the previous version.
6. Document improvements, regressions and remaining limitations.

Prefer prevention through architecture, types and deterministic checks where feasible. Introduce a new skill only when it has a distinct responsibility, clear activation conditions, independent evaluation coverage and sufficient benefit to justify its context and maintenance costs. Shared engineering requirements belong in the general skill; language-specific rules belong in the relevant language skill.

## Project status

The collection comprises eight authored skills: three engineering standards and five specialist methods. The specialist skills are development candidates with proposed independent evaluation cases. Their comparative effectiveness and combined behavior remain unverified.

The initial Engineering Standards v2.0 bundle includes a pilot evaluation dataset of 16 synthetic cases: 12 public cases and four separately packaged holdout cases. All 16 passing/failing calibration pairs and seven harness tests were verified locally for that initial bundle. Live Codex execution, Docker image compatibility, native skill activation telemetry and model-assisted review remain unverified.

These results establish initial grader and harness correctness, **not a demonstrated improvement in coding-agent performance**. The protected holdout also requires independent review and expansion before it can support strong generalization claims.

Outstanding work includes the maintenance repository migration, specialist fixture and grader implementation, per-skill evaluation selection, comparative evaluation runs, release workflows and public publishing. Process assessment and factory-level feedback automation remain future capabilities.

See [evals/VALIDATION.md](evals/VALIDATION.md) for the initial validation evidence and the specialist maintainer documentation for their individual checks and limitations.
