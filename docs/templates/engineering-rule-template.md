# Engineering Rule Template

Copy the following structure into the appropriate reference. Use GE-NNN, TS-NNN, or PY-NN with an assigned identifier. Only the rule heading and Requirements section are mandatory; omit unused sections.

````markdown
## GE-NNN — Descriptive Rule Title

**Applicability:** [Conditions under which the rule applies.]

### Requirements

- [Subject] MUST [required behavior].
- [Subject] SHOULD [recommended behavior].
- [Subject] MAY [permitted behavior].

### Exceptions

[Permitted departures and their conditions.]

### Rationale

[Engineering purpose, only if useful to the decision.]

### Verification

[Observable evidence of compliance.]

### Examples

[Explain what the example demonstrates, including assumptions or partial scope.]

```typescript
// Focused illustrative code, where necessary.
```

### Related Rules

- GE-NNN — [Complementary requirement.]

### References

- [Authoritative source](https://example.com/) — [revision, clause where applicable, and adoption scope].
````

Use the language of the actual example (`python`, `typescript`, `json`, `bash`, `text`, etc.). Examples are optional and do not establish additional requirements. Do not include placeholders in published rules.
