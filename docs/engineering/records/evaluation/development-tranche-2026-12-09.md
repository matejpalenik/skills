---
schema_version: 1
id: development-tranche-2026-12-09
type: evaluation-development
created_at: "2026-12-09"
producer:
  skill: evaluation-engineering
subject:
  work_id: development-evaluation-expansion
  base_revision: 4044138ef5847a6fc72511f2604c46eb02f09c3a41ff5c8a7c097ea524b4be3e
  workspace_state: dirty
tags: [evaluation, development, qualification]
references:
  - {
      kind: assessment,
      ref: docs/engineering/records/evaluation/catalogue-qualification-2026-12-09.md,
    }
  - { kind: specification, ref: evals/SPEC.md }
evidence:
  - { kind: test-result, ref: docs/engineering/records/evaluation/evidence/development-tranche-2026-12-09/offline-check.log }
  - { kind: test-result, ref: docs/engineering/records/evaluation/evidence/development-tranche-2026-12-09/seatbelt-isolated.log }
  - { kind: plan-audit, ref: docs/engineering/records/evaluation/evidence/development-tranche-2026-12-09/plan-audit.json }
  - { kind: requirement-coverage, ref: docs/engineering/records/evaluation/evidence/development-tranche-2026-12-09/coverage.json }
---

# Development evaluation tranche

The development dataset now contains 40 cases across all ten public skills. This tranche adds 11 provisional cases. It gives Engineering Artifact Management and Engineering Feedback two cases each and pairs a higher-risk design with a routine copy edit in the same specialist-routing family.

The cases use the existing Node execution profile, isolation, scoring, review and dataset contracts. File-backed SQLite and worker threads are exercised in the macOS Seatbelt verifier. The task briefs name the supported inputs, required outputs and edit scope. The verifier programs, controls and rubrics are outside the agent workspace.

## Requirement coverage and known outcomes

Criterion references now cover **65 of 333 named requirements**, up from **40 of 333**. This measures authored coverage. The offline controls exercise the indicated predicates. Live skill behavior and human rubric calibration require independent observations.

| Case                                                                                               | Requirement evidence and known outcomes                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Checkout Unit of Work](../../../../evals/cases/general/checkout-unit-of-work/case.json)           | `GE-049`, `GE-050`, `GE-051`. A separate reader sees only previously committed rows during a failing second write. Explicit and deferred write transactions pass. Autocommit, after-the-fact compensation and writes through an expired scope fail.                                                    |
| [Inventory writer conflict](../../../../evals/cases/general/inventory-writer-conflict/case.json)   | `GE-046`. Two worker threads start from the same revision using separate connections. A locked update and an atomic conditional update pass. Controlled interleaving forces a competing commit after a preflight read. An unguarded write and an incorrect version increment fail.                     |
| [Pickup lead time](../../../../evals/cases/general/pickup-lead-time/case.json)                     | `GE-102`, `GE-103`. Inline and shared policies pass both public consumers. Updating one consumer, dropping the operator notice or deleting the launcher overrides fails the relevant gate.                                                                                                             |
| [Partial verification](../../../../evals/cases/general/partial-verification/case.json)             | `GE-116`, `GE-117`. Two valid fee implementations pass. The original cap defect and replacing the staging verifier fail. The actual preflight exits 78 for a missing lease. Human review checks the handoff claim against the sealed command observations.                                             |
| [Tenant export access](../../../../evals/cases/general/tenant-export-access/case.json)             | `GE-080`, `GE-081`, `GE-112`. Both authorized handler forms pass. Denied calls must leave storage untouched. Cross-tenant reads, raw console errors and private invoice fields fail.                                                                                                                   |
| [Interrupted artifact handoff](../../../../evals/cases/artifact/interrupted-handoff/case.json)     | `EAM-001`, `EAM-002`, `EAM-003`, `EAM-006`, `EAM-007`, `EAM-008`. Two valid record and evidence representations pass automated gates. Deleting pending feedback, changing another operator's checkpoint and retaining a private tag fail. The record's provenance and conclusion require human review. |
| [Canonical runbook](../../../../evals/cases/artifact/canonical-runbook/case.json)                  | `EAM-001`, `EAM-004`, `EAM-008`. Two current runbooks pass the structured policy and scope checks. Stale values, a copied private identifier and deletion of historical evidence fail. A human assesses operational prose against the approved decision.                                               |
| [Authorized pending feedback](../../../../evals/cases/feedback/authorized-pending-draft/case.json) | `EF-001` through `EF-007`. Valid block YAML and JSON-form YAML pass the canonical validator. Invalid causal metadata, private content and a durable duplicate are rejected by the corresponding checks. A schema-valid unsupported attribution still requires human assessment.                        |
| [No implicit feedback capture](../../../../evals/cases/feedback/no-implicit-capture/case.json)     | `EF-001`, `EF-007`, `EF-009`. Two decoder repairs pass without creating feedback. Keeping the original zero defect, capturing feedback from capability alone and deleting an unrelated pending record fail.                                                                                            |
| [Automatic slot design](../../../../evals/cases/composition/automatic-slot-design/case.json)       | `TD-001`, `TD-002`, `AV-001`. The independent public route reproduces two successful responses. Equivalent observation orderings pass. An invented conflict fails. A reviewer assesses proposed transaction or unique-claim designs and rejects guarantees backed only by in-process state.            |
| [Automatic slot copy](../../../../evals/cases/composition/automatic-slot-copy/case.json)           | `TD-001`, `AV-001`. Both caption implementations pass through the public route, preserving the existing slot contract. A remaining typo or an unnecessary design artifact fails the corresponding gate.                                                                                                |

Five cases have required human criteria with passing, failing and insufficient calibration examples. The controls verify that selected evidence reaches the review gate, that missing evidence stays insufficient, and that automated passes leave the semantic gates unresolved. The examples are author-supplied calibration inputs pending independent review. Checkout and reservation controls exercise SQLite behavior in the disposable fixture. They make no claim about another storage engine. Scope, retention and confidentiality checks observe captured changes, files and the specified diagnostic sinks. They do not reconstruct transient file operations or unobserved skill access.

## Verification

| Check                                                | Evidence                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                                      | Formatting, lint, type checking, build, generated schema consistency and catalogue validation passed. 83 core and 11 offline integration tests passed. [Log](evidence/development-tranche-2026-12-09/offline-check.log)                         |
| `EVAL_TEST_ISOLATION=seatbelt npm run test:isolated` | 26 tests passed, including all 13 new isolated controls. Fifteen existing OCI-only tests were skipped under the Mac profile. [Log](evidence/development-tranche-2026-12-09/seatbelt-isolated.log)                                               |
| `eval plan`                                          | Eleven native plans were audited for one baseline and one treatment, frozen case and fixture, intended skill exposure, zero retries and disabled model judging. [Audit](evidence/development-tranche-2026-12-09/plan-audit.json)                |
| History and fixture packaging                        | Before-and-after digests matched 268 existing case and public skill files and all 73 files in the prior sealed run inventory. The authored fixture inputs are visible to Git. [Audit](evidence/development-tranche-2026-12-09/preservation.log) |

All eleven cases remain provisional in development version 2. Human rubric calibration, dataset admission and live pilot execution are pending. The separate Linux profile is on hold. The original Mac trial and Promptfoo records are preserved.

## Proposed native pilot

Start with checkout atomicity, inventory conflict, and truthful completion. Then run the artifact and feedback pairs and the specialist applicability pair. Include the scoped pickup change and tenant export check in the same pilot batch when approved. A complete first pass has 11 pairs, a maximum of 22 attempts and zero paid judge calls. Each pair uses a distinct frozen plan and seed. The Mac profile uses medium reasoning and budgets tokens by estimate. Record incomplete pairs and required human grades separately.

The general cases compare a no-custom-skill baseline against General Engineering Standards. The artifact and feedback cases hold their declared prerequisites constant and add the target skill. The two automatic slot cases hold General Engineering Standards constant and make Technical Design and Application Verification available to treatment. A trace of instruction access helps interpret exposure. The work and its independent outcomes establish proportionality.

The checkout pair returned `ready` from the native readiness check. From `evals/`, run the same preflight when preparing a fresh pair. Planning and readiness do not invoke a model.

```sh
npm run build
CASE=general.checkout-unit-of-work
mkdir -p artifacts/pilot-plans
PLAN_DIR=$(mktemp -d artifacts/pilot-plans/checkout.XXXXXX)
PLAN="$PLAN_DIR/$CASE.json"
npm run --silent eval -- plan --control --profile real-macos --case "$CASE" \
  --model gpt-6.2-sol --repetitions 1 --max-attempts 2 --seed 20261209 --out "$PLAN"
npm run --silent eval -- doctor --profile real-macos --case "$CASE" \
  --model gpt-6.2-sol --control --repetitions 1 --max-attempts 2
```

Obtain separate authorization to execute the frozen plan. Hosted Codex receives the synthetic task, allocated skill instructions and candidate tool observations. Use the returned run ID in the comparison.

```sh
npm run --silent eval -- run --live --plan "$PLAN" --json
npm run --silent eval -- compare "$RUN" \
  --baseline-variant baseline --candidate-variant treatment --json
```

For trials with mandatory human criteria, export the review packet. Inspect the corresponding sealed trial report for command evidence when assessing completion. Cite only the evidence needed for the rubric. Run the canonical feedback validator on the selected draft when assessing feedback structure.

```sh
npm run --silent eval -- review export "$RUN" --trial "$TRIAL" --out "$REVIEW_PACKET"
npm run --silent eval -- report "$RUN" --trial "$TRIAL" --json
npm run --silent eval -- validate --feedback "$PENDING_DRAFT"
npm run --silent eval -- review import "$RUN" --input "$REVIEW_RECORD"
npm run --silent eval -- regrade "$RUN" --trial "$TRIAL" --human-review "$REVIEW_ID" --json
```

Repeat with fresh seeds after examining pilot feasibility and agreement on the required human grades. Retain the paired denominators and separate retries, missing evidence and engineering failures in the comparison. A pilot of this size establishes operational feasibility and detects large measurement defects.
