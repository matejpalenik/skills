# Engineering Rule Authoring Standard

Apply this maintainer convention to GE, TS, and PY requirements. The general skill's Requirements Specification is the agent-facing interpretation. Use BCP 14 terminology, NASA Systems Engineering Handbook Appendix C and ECSS technical-requirements principles, and ASD-STE100-inspired technical English. This is a tailored authoring convention, not a claim of formal external-standard compliance.

## Requirements

- Preserve stable rule identifiers, existing engineering decisions, and the normative strength of requirements. Review material changes to policy explicitly before adoption.
- Give each rule a descriptive H2 heading and a Requirements section. Use an optional Applicability statement before the Requirements section. Use H3 for other elements and H4 only for subdivisions that improve comprehension.
- Use complete sentences with identifiable subjects and independently understandable, verifiable obligations. Use MUST, MUST NOT, SHOULD, SHOULD NOT, and MAY according to BCP 14. Imperative instructions can express required behavior; do not make a recommendation mandatory solely to regularize its wording.
- Distinguish applicability, requirements, exceptions, and verification. Include rationale only when it informs a decision. Do not add empty or repeated sections.
- Use concise American technical English unless established terminology requires otherwise. Preserve code syntax, identifiers, and contract vocabulary. Define each term once where practical.
- Use references to adopted, accessible external specifications where they materially improve implementation correctness. State the scope of adoption and applicable clauses or revision where known. Preserve selected libraries, language and runtime compatibility, and project-specific decisions.
- Use focused code snippets, schema examples, commands, or diagrams when they resolve implementation ambiguity. Label partial examples and their prerequisites. Examples illustrate requirements; they do not establish additional obligations.
- Keep authoring documentation outside the installable skill directories. Do not introduce a custom rule language, mandatory formal documents, or compliance reporting solely to satisfy this convention.

## Verification

Check unique stable IDs, heading structure, reference integrity, preserved examples, semantic compatibility with the accepted policy, and relevant evaluation coverage. Structural checks are necessary but do not establish semantic equivalence or agent effectiveness. Test representative applicable, inapplicable, and exception scenarios when evaluating changed requirements.

Use [the engineering rule template](templates/engineering-rule-template.md) as a starting point, omitting unused sections.
