# Formal Verification Skill

## Installation

Copy `skills/formal-verification/` into a skill discovery directory supported
by the target agent. In the existing engineering-standards repository, keep
it under `skills/` as a sibling of the general, TypeScript, and Python skills.
Only this directory is installed. The maintainer documents under `docs/`
are not agent-facing runtime instructions.

This skill has no dependency on another skill or on a particular toolchain.
A formal check requires a suitable verification tool, selected and pinned
for the specific project. The skill neither installs a default solver nor
assumes the availability of TLA+, Lean, or an external execution service.

## Design

The skill provides a reusable assurance workflow, not another software
architecture policy. It applies to new specifications, verification of
existing implementations, counterexample analysis, proof review, and
maintenance of established verification artifacts. It does not activate
for ordinary code review, routine linting, or conventional test changes
without a formal correctness objective.

The entry point routes to method-specific guidance. Fifteen FV rules
establish the common assurance requirements. The report and coverage
record templates are optional formats; a project format with equivalent
information takes precedence. The two configurations of the acquisition
example demonstrate why model atomicity and verification sensitivity matter.

The design follows the existing rule-authoring convention: BCP 14
terminology, stable rule identifiers, explicit applicability, selective
examples and verification sections, and ASD-STE100-inspired technical
English. It uses NASA and ECSS requirements and verification principles
without importing their full lifecycle or documentation processes.

## Sources and adoption

- [Agent Skills specification](https://agentskills.io/specification) — packaging, frontmatter, and progressive disclosure.
- [OpenAI, Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills) — evaluation of observable execution and artifacts.
- [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174) — normative terminology (BCP 14).
- [NASA Systems Engineering Handbook, Appendices C and D](https://www.nasa.gov/reference/system-engineering-handbook-appendix/) — requirement quality and verification traceability, informative.
- [ECSS-E-ST-10-06C](https://ecss.nl/standard/ecss-e-st-10-06c-technical-requirements-specification/) and [ECSS-E-ST-10-02C Rev.1](https://ecss.nl/standard/ecss-e-st-10-02c-rev-1-verification-1-february-2018/) — adapted requirements and verification principles, informative.
- ASD-STE100 — selected technical writing principles, not formal controlled-language compliance.
- [Lauren Tan, PStack](https://github.com/cursor/plugins/tree/main/pstack) — informative inspiration, especially `create-formal-verification-skill`, `maintain-formal-verification-skill`, and `statechart`. The strongest practices adapted here are property-driven verification, implementation correspondence, negative controls, transparent counterexamples, and drift prevention. The skill's text and example are newly authored; no PStack scripts or substantial instruction text are incorporated.
- Tool documentation is referenced at the relevant method rules. Use the documentation for the version selected by a project rather than assuming that a current reference applies unchanged to an older toolchain.

No existing GE, TS, or PY requirement is modified by this package.
No external certification or formal compliance with NASA, ECSS, or ASD-STE100
is claimed.

See [evaluation plan](evaluation-plan.md) and [validation record](validation.md).
