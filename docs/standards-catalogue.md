# Standards Catalogue

## Purpose

This catalogue records the external foundations used by the Engineering Standards skills. It is maintainer documentation, not a required input to routine agent execution. The applicable requirements in `skills/` are authoritative. External sources apply only within the adoption and applicability defined by their owning rules.

## Adoption

- **Normative:** applicable provisions govern an adopted technology, interface, or contract. The original normative strength, exceptions, and supported revision remain applicable.
- **Preferred:** select the standard when it satisfies the stated applicability criteria, unless a justified alternative is selected. If adopted, its applicable provisions govern conformance.
- **Informative:** selected principles guide engineering decisions. No independent certification or process obligation follows.

## Authoring and verification

| Source | Revision | Adoption | Rules or scope |
|---|---|---|---|
| [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174) | BCP 14 | Normative terminology | All three skills |
| [NASA Systems Engineering Handbook](https://www.nasa.gov/reference/system-engineering-handbook-appendix/) | SP-2016-6105 Rev. 2, Appendices C and D | Informative | Authoring, GE-105, GE-117, GE-119 |
| [ECSS-E-ST-10-06C](https://ecss.nl/standard/ecss-e-st-10-06c-technical-requirements-specification/) | Technical requirements specification | Informative | Authoring principles |
| [ECSS-E-ST-10-02C Rev.1](https://ecss.nl/standard/ecss-e-st-10-02c-rev-1-verification-1-february-2018/) | 2018, verification methods | Informative | GE-105 |
| [ASD-STE100](https://www.asd-ste100.org/) | Issue 9, 2025 | Preferred writing principles | GE-084, GE-119 |

## Interoperability and security

| Source | Revision or scope | Adoption | Owning rules |
|---|---|---|---|
| [RFC 9562](https://www.rfc-editor.org/rfc/rfc9562) | UUIDs, including §§5.7, 6.2, 8 | Normative | GE-058, TS-030, TS-058, PY-09 |
| [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259) | JSON | Normative | GE-076, TS-076, PY-35 |
| [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339) | Internet timestamp profile | Preferred | GE-076, GE-056, PY-36 |
| [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986) | Applicable URI references | Normative | GE-076, GE-056 |
| [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110) | HTTP semantics | Normative | GE-079, GE-118, TS-079 |
| [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111) | HTTP caching | Normative when applicable | GE-079, GE-118 |
| [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) | Problem Details, §§3–5 | Preferred for new structured HTTP error contracts; normative when adopted | GE-037, GE-076, GE-079 |
| [JSON Schema](https://json-schema.org/specification) | Adopted dialect | Preferred for required portable schemas | GE-075, TS-075, TS-076, PY-47 |
| [OpenAPI](https://spec.openapis.org/) | Supported revision | Preferred for required HTTP API descriptions | GE-075, TS-079 |
| [CloudEvents](https://github.com/cloudevents/spec/tree/v1.0.2) | 1.0.2 specification and adopted formats; wire `specversion` is `1.0` | Preferred as established by the event policy; normative when adopted | GE-056, GE-064, TS-056 |
| [AsyncAPI](https://www.asyncapi.com/docs/reference/specification/latest) | Supported revision | Preferred when an asynchronous API description is required | GE-064 |
| [Semantic Versioning](https://semver.org/spec/v2.0.0.html) | 2.0.0 | Preferred for public API releases in compatible ecosystems | GE-103 |
| [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749), [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700), [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636) | OAuth 2.0, applicable updates, security BCP, PKCE | Normative for adopted flows and applicable requirements | GE-080, TS-080 |
| [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html) | 1.0 incorporating errata set 2 | Normative for adopted flows | GE-080 |
| [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519), [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725) | JWT and security BCP | Normative for adopted token processing | GE-080, TS-080 |
| [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446), [RFC 9325](https://www.rfc-editor.org/rfc/rfc9325) | TLS 1.3 and applicable TLS/DTLS security recommendations | Normative where adopted; retain provision strength | GE-112 |
| [W3C Trace Context](https://www.w3.org/TR/trace-context-1/) | Level 1 | Preferred for required interoperable propagation; normative when adopted | GE-111, TS-111 |
| [OpenTelemetry](https://opentelemetry.io/docs/specs/) | Supported specification versions | Adopted instrumentation and propagation interfaces | GE-111, TS-111 |
| [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) | Relevant application security controls | Informative unless project adopts controls | GE-112 |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Applicable public web interface guidance | Informative unless a project requires conformance | GE-118 |

## Language and platform authorities

| Source | Adoption | Scope |
|---|---|---|
| [ECMAScript](https://tc39.es/ecma262/) | Normative for supported runtime semantics | TS-005, TS-073, TS-074; TypeScript skill |
| [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html) | Supported compiler behavior | TypeScript skill |
| [Node.js documentation](https://nodejs.org/docs/latest/api/) | Supported runtime behavior | TypeScript skill |
| [WHATWG URL](https://url.spec.whatwg.org/), [Fetch](https://fetch.spec.whatwg.org/), [Streams](https://streams.spec.whatwg.org/), [DOM](https://dom.spec.whatwg.org/) | Applicable adopted web-platform APIs | TS-073, TS-074, TS-076, TS-079; TypeScript skill |
| [Python Language Reference](https://docs.python.org/3/reference/) and [library documentation](https://docs.python.org/3/library/) | Supported Python version | Python skill |
| [Python typing specification](https://typing.python.org/en/latest/spec/index.html) | Supported typing semantics | PY-07, PY-12, PY-48, PY-50; Python skill |
| [PEP 8](https://peps.python.org/pep-0008/), [PEP 257](https://peps.python.org/pep-0257/) | Informative, subject to chosen tooling and documentation conventions | PY-26, PY-28; Python skill |
| [Python Packaging Specifications](https://packaging.python.org/en/latest/specifications/) | Adopted interoperable metadata and build interfaces | PY-31; Python skill |
| [Version specifiers](https://packaging.python.org/en/latest/specifications/version-specifiers/) (PEP 440) | Normative for applicable Python package metadata | PY-31 |

## Maintenance

Use the supported project revision rather than automatically adopting the most recent revision of a living specification. Inspect relevant normative provisions, updates, errata, security recommendations, and supported profiles before modifying the corresponding rule. Update the owning rule and this catalogue together when an adoption decision changes. Do not equate references to selected provisions with full formal conformance.

No paid ISO publication, aerospace development lifecycle, mandatory certification, or additional compliance management process is adopted by this catalogue. Record verification in existing task evidence and reports under GE-105 and GE-117.
