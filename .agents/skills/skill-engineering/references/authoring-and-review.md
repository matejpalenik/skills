# Skill Authoring and Review

Apply SE-001 through SE-005. Respect the current General Engineering
Standards authoring and precedence conventions. Use existing requirements
and resources as the canonical source of their responsibilities.

## Establish the Engineering Need

Start with the intended engineering outcome, the relevant risk, and the
specific deficiency in current behavior. A skill is warranted when there
is a cohesive reusable capability requiring agent judgment or a repeatable
procedure. A new skill is not warranted merely because an existing skill
can be subdivided into more documents.

| Observation | Consider first |
| --- | --- |
| Existing requirement is unclear | Clarify it without changing unrelated obligations. |
| Requirement is absent | Establish and verify the missing requirement. |
| Incorrect or excessive triggering | Adjust scope, description, or applicability guidance. |
| Instruction conflict | Resolve ownership and precedence at the canonical source. |
| Context pressure | Remove duplication or improve progressive disclosure. |
| Mechanically enforceable rule | Use an existing deterministic check where appropriate. |
| Unsupported runtime or model capability | Correct the relevant runtime or execution policy. |
| Evaluation ambiguity | Refer to Evaluation Engineering. |

Do not claim causal attribution without evidence. Alternative explanations
may require a controlled comparison rather than another instruction.

## Research and Adopt Standards

Inspect primary specifications and authoritative engineering guidance when
material facts are uncertain. Confirm the exact applicability and version.
Prefer established, openly accessible sources. Distinguish:

- A formally adopted project requirement.
- A selected principle used to inform a local engineering requirement.
- An illustrative implementation or example.

Record material adoption decisions in an existing reference, ADR, or review
when needed. Do not reproduce an entire external lifecycle or imply formal
compliance. If an authoritative reference cannot be accessed, identify the
limitation instead of inventing its requirements.

## Requirement Authoring

Use a stable heading such as `## <PREFIX>-NNN — Descriptive Title` and a
Requirements section. Include Applicability, Exceptions, Rationale,
Verification, Examples, Related Rules, or References only when they help
understand or assess the requirement. Preserve existing skill conventions
where they differ. Assign identifiers after checking the actual catalogue;
never reuse a retired identifier for a different obligation.

Each requirement should identify the actor or subject, obligation, relevant
condition, and observable result. Separate mandatory guarantees from
recommended approaches. Keep normative strength deliberate. A SHOULD
requirement is not equivalent to a MUST requirement. Document material
reasons for departures where applicable.

| Avoid | Prefer |
| --- | --- |
| Ensure the implementation is robust. | Identify the required failure guarantee and its observable evidence. |
| Always implement a design before coding. | State the complexity, risk, or contract conditions under which a design is required. |
| Verify quality with comprehensive tests. | Identify the affected behavior, required verification, and failure conditions. |
| Use a particular pattern everywhere. | Define the conditions and guarantees that justify the pattern. |

These examples illustrate writing quality, not new engineering requirements.
Use direct, consistent terminology and the applicable technical writing
principles in GE. Do not change normative force during an editorial pass.

## Composition Review

For each new rule or resource, determine whether the responsibility belongs
to the skill under change, GE, a language overlay, another companion, or
project-specific configuration. Do not copy entire standards into a
specialist skill. Reference companion skills by name where relevant and
preserve standalone operation. Optional companion selection must not be
confused with authorization to collect data or perform other side effects.

GE owns the governing baseline and public companion catalogue. The root
AGENTS.md owns repository-local maintenance selection. The harness must
explicitly control which skills are exposed in a trial. Do not place
maintenance or evaluator resources inside distributable skills or fixtures.

## Package Review

- Validate YAML front matter, directory/name agreement, required fields,
  supported metadata types, and description applicability.
- Check stable requirement IDs, relative reference targets, and bundled
  asset validity. Remove obsolete and duplicate resources only within scope.
- Keep SKILL.md self-contained for core behavior; move optional detail into
  directly linked references and reusable templates.
- Do not require additional artifacts solely to demonstrate skill use.
- For internal skills, verify `metadata.internal: "true"` and the actual
  installer and release configuration. Do not rely on metadata to protect
  private material in a public repository.
- Verify bundled executable code using applicable language and engineering
  standards. Do not add a script when ordinary agent operations suffice.

Aim for a compact core skill. The Agent Skills specification recommends
keeping SKILL.md below 500 lines and detailed resources separate. Treat
that as a design guide, not proof of adequate context discipline. Measure
actual loaded context and execution overhead where material.

## References

- [Agent Skills specification](https://agentskills.io/specification): package structure and progressive disclosure.
- [Skills CLI — Creating Skills](https://github.com/vercel-labs/skills/blob/main/docs/creating-skills.md): internal metadata convention.
- [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174): normative terminology.
- [NASA Systems Engineering Handbook, Appendix C](https://www.nasa.gov/reference/system-engineering-handbook-appendix/) and [ECSS-E-ST-10-06C](https://ecss.nl/standard/ecss-e-st-10-06c-technical-requirements-specification/): requirement-authoring principles.
