# Specialist Engineering Skills

Version: 0.1.0 — development candidate.

This package contains three independently installable Agent Skills. They are
original implementations of the selected engineering practices and do not
replace the general, TypeScript, Python, or formal-verification skills.

| Skill | Responsibility |
|---|---|
| `technical-design` | Produce an evidence-based, implementable design with verifiable requirements and risk-proportional delivery structure. |
| `property-based-verification` | Establish targeted generated-input and stateful verification of actual implementation code. |
| `application-verification` | Verify real application behavior and establish reusable, repository-specific verification procedures where warranted. |

## Installation and composition

Merge the individual directories under `skills/` into the existing skill
collection. Install the desired directories using the coding agent's supported
Agent Skills mechanism. No runtime, package manager, or agent harness is
required merely to install the Markdown skills.

The specialist skills work independently. When `general-engineering-standards`
and an applicable language skill are installed, load their relevant references
and preserve their requirements. A property or application verification task
may use an existing technical design as its source of acceptance criteria; a
technical design may identify either verification technique without imposing it.
Formal verification remains a separate optional skill. Do not equate passing
property tests or live journeys with a formal proof.

## Design decisions

- Preserve established project tools and decisions, including existing testing
  frameworks, package managers, compatibility obligations, and security controls.
- Prefer fast-check and Hypothesis when generated tests add sufficient evidence;
  use development dependencies in the owning workspace or test dependency group.
- Reuse application test scripts and harnesses before introducing helpers. A
  project-owned guide and selected journeys are the default reusable artifacts.
  A control CLI and project-local skill are optional extensions, not new runtime
  infrastructure or compulsory deliverables.
- Use existing project artifacts and reporting formats when equivalent. A small
  task does not require persistent design, journey, or verification documents.
- Use selected requirements-writing and verification principles from NASA and
  ECSS, not their complete lifecycle or compliance processes.

The source links in the skill references describe the relevant documentation.
HumanLayer's published design workflow and Lauren Tan's PStack verification
practices were informative design inputs. No PStack runtime, scripts, or prose
are bundled. The examples are deliberately small teaching fixtures, not
production application scaffolding.

## Maintenance

Use [the evaluation plan](evaluation-plan.md) to create isolated fixtures and
independent graders. See [validation](validation.md) for checks actually run
on this package. The proposed evaluation cases are not measured results.

Keep this maintainer documentation outside the installed skill directories.
