# Standards Integration — Revision Report

## Scope

Baseline: the supplied `skills.zip`. This revision contains the general, TypeScript, and Python engineering skills, with maintainer documentation outside the installable skill directories. The supplied archive did not include evaluation suites or a separate accepted-decision register. macOS archive metadata was excluded from the delivery.

## Compatibility and adoption decisions

| Existing policy | Disposition |
|---|---|
| UUIDv7 preference for newly generated internal identities (GE-058, TS-058, PY-09) | Retained. Apply RFC 9562 to generation and representation; preserve legacy and external identifiers. UUIDs are not authorization capabilities. The RFC's UUIDv4 recommendation for security operations does not change ordinary domain identity defaults. |
| Typed semantic exceptions and stable internal error codes | Retained. Prefer RFC 9457 for new structured HTTP error contracts; translate at the transport boundary. Preserve published contracts. |
| Strict owned schemas and unknown-field rejection | Retained. Existing approved external interoperability exception applies to mandatory protocol extension tolerance, including RFC 9457 clients and generic CloudEvents receivers. Do not loosen owned payload schemas. |
| CloudEvents 1.0 application profile and immutable versioned event schemas | Retained. Reference the published 1.0.2 specification; the wire `specversion` remains `1.0`. Keep event type and payload schema versions independent of envelope versions. |
| Zod, Pydantic, native domain classes, explicit DI, typed contracts | Retained. OpenAPI, JSON Schema and AsyncAPI govern applicable external interoperability contracts, not internal domain models or library selection. Do not introduce redundant contract authorities. |
| Python typing, frozen dataclasses, restricted dynamic programming and TypedDict, uv, Ruff, 88-column preference, Google-style docstrings | Retained. PEP 8/257 are informative; Python typing and packaging specifications apply according to the supported runtime and checker. Python package version syntax remains governed by packaging specifications, not a forced SemVer migration. |
| TypeScript object-oriented design, native private elements, immutable owned contracts, supported toolchain | Retained. Reference ECMAScript, TypeScript, and WHATWG semantics when applicable. |
| Feature-first architecture, conditional DDD, CQRS, transaction and event delivery guarantees | Retained. External standards do not mandate adoption of these patterns or a different architecture. |
| Project-specific authentication, authorization, security and deployment choices | Retained. OAuth/JWT/OIDC/TLS provisions apply only when the corresponding technologies are used. |
| Lean task execution, proportional verification, ADRs and reporting | Retained. Adapt NASA/ECSS requirement-writing and verification principles only. No required certification, formal lifecycle gate, compliance matrix, or extra process document. |

No existing chosen policy is intentionally reversed. Scope conditions resolve the identified interoperability overlaps. New default recommendations (e.g. Problem Details, RFC 3339 profiles, OpenAPI/JSON Schema, AsyncAPI, SemVer for compatible public APIs) apply only where the corresponding requirement exists; existing supported contracts and tooling take precedence subject to binding external obligations. The preferred standards are not migration mandates.

## Structure and traceability

- Retain all 260 original numbered rules: 110 GE, 100 TS, 50 PY.
- Assign GE-118 to the existing external-standards placeholder and GE-119 to the existing technical-writing placeholder. Do not renumber other rules or reuse gaps.
- Standardize all 262 numbered headings and Requirements sections. Use optional applicability, exceptions, rationale, verification, examples, related rules and external references where they contribute information.
- Retain all original skill paths, three skill entry points, 25 references and four templates. All 92 original fenced examples are preserved byte-for-byte; one illustrative Problem Details JSON example is added.
- Add maintainer-only authoring guidance, a reusable rule template and the standards catalogue. These files are not required agent inputs.

## Structural verification

A local Python validation compared the rewritten Markdown against the supplied archive. It checked file-path retention, numbered rule identifiers, unique rule headings, Requirements sections, absence of unassigned rule headings, original fenced example preservation, fenced-block balance, YAML metadata (name and description), relative Markdown links, cross-rule references and table column consistency. All these checks passed. The archive was checked for ZIP integrity after packaging.

## Remaining verification

This is an editorial and standards-integration revision, not a formal conformance assessment. Structural checks establish retention of identifiers and fenced examples, not exhaustive semantic equivalence of every natural-language requirement. Existing policy and all original snippets should be reviewed in the diff; snippets were not compiled or executed. External links point to authoritative publications; no claim is made that every provision of every listed publication was audited or that every URL was tested automatically. No live agent evaluations were run because the supplied archive did not include the evaluation harness or cases.

Before release, run the existing skill regression and validation suites, and add targeted applicable, inapplicable and interoperability-exception cases. Evaluate activation, correctness, unnecessary pattern adoption, standards conformance, and context consumption. Record any semantic regression and revise the owning rule before publication.
