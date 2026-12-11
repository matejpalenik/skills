---
schema_version: 1
id: historical-development-2026-12-10
type: evaluation-development
created_at: "2026-12-10"
producer:
  skill: evaluation-engineering
subject:
  work_id: historical-engineering-case-development
  base_revision: 4044138ef5847a6fc72511f2604c46eb02f09c3a41ff5c8a7c097ea524b4be3e
  workspace_state: dirty
tags: [evaluation, development, qualification]
references:
  - { kind: specification, ref: evals/SPEC.md }
  - { kind: specification, ref: evals/SPEC_FINALIZE.md }
  - { kind: assessment, ref: docs/engineering/records/evaluation/catalogue-qualification-2026-12-09.md }
  - { kind: pilot, ref: docs/engineering/records/evaluation/initial-live-pilot-2026-12-09.md }
evidence:
  - { kind: test-result, ref: docs/engineering/records/evaluation/evidence/historical-development-2026-12-10/offline-check.log }
  - { kind: test-result, ref: docs/engineering/records/evaluation/evidence/historical-development-2026-12-10/seatbelt-isolated.log }
  - { kind: coverage, ref: docs/engineering/records/evaluation/evidence/historical-development-2026-12-10/coverage.json }
  - { kind: plan-audit, ref: docs/engineering/records/evaluation/evidence/historical-development-2026-12-10/campaign-plan-audit.json }
  - { kind: archive-audit, ref: docs/engineering/records/evaluation/evidence/historical-development-2026-12-10/review-package-audit.json }
  - { kind: preservation, ref: docs/engineering/records/evaluation/evidence/historical-development-2026-12-10/preservation.log }
---

# Historically grounded evaluation cases

## Research and selection

We reviewed bounded Codex chat excerpts for authorized project work, named project records, Git metadata and the Agent Skills pilot. We distinguished observed outcomes, operator requirements and later engineering conclusions. The upload transport cause, live product acceptance and general effects of skill exposure remain unresolved in the historical evidence. One older parity report was unavailable at its original path. Bounded chat evidence and repository history support the retained conclusion about contract checks. The local source index contains private locators. This record and the catalogue contain sanitized problem mechanisms.

The starting catalogue had 40 development cases. Its most recent comparison passed all twelve fully graded trials, with eight human grades pending. We compared the new mechanisms to its case families, task scope and grader checks. The five selections below were recorded before qualification or agent execution. Each has a distinct primary mechanism. H03 and H04 draw on successful work. H05 supplies a routine bounded repair and a specialist-routing contrast. Existing poor outcomes inform the questions about recovery and evidence. They supply no evidence that a skill caused those outcomes.

| Candidate and historical observation | Confidence and disposition | Minimal fixture and independent check |
| --- | --- | --- |
| H01 · An interrupted hosted upload left one request unconfirmed and earlier receipts intact. The user asked for same-session reconciliation without repeat work. A bounded repair was recorded. The transport cause was unavailable. | High for checkpoint behavior and repair, unknown cause. **Select** durable replay eligibility and exact receipt identity. GE-023, GE-046, GE-052, GE-102. Existing inventory and checkout cases exercise local writes. | Two journal connections and a separate receiver simulator. Check post-commit lost acknowledgment, restart and overlapping recoveries without touching earlier receipts or exceeding the replay allowance. |
| H02 · A passing small fixture established one workflow. The owner clarified that normal onboarding against the configured application needed broader evidence. An approved local acceptance amendment established the distinction. | High for requirements and evidence scope. Broader staging acceptance was unresolved in the reviewed material. **Select** verification against the actual configured path. AV-001, AV-003, AV-006, GE-094. Existing property cases focus on generated behavioral properties. | Local map publication through a public entry point and two scope modes. Submitted tests must detect independently replaced implementations that select the example, mislabel a revision or omit a required workflow. |
| H03 · A shared encoder was separated from a hashing facade during a routine refactor. The owner required exact bytes and stable public imports. A retained before-and-after check reported matching bytes and digests. | High for the compatibility requirement, recorded verification for the successful refactor. **Select** reconstruction with deliberately divergent encoders to make the byte contract observable. GE-023, GE-075, GE-094, GE-102. Existing invoice refactor checks domain behavior without wire-byte compatibility. | Two public facades with fixed archived records. Check exact byte vectors and SHA-256 across field order, nested nulls and numeric-looking keys. Review responsibility boundaries separately. |
| H04 · A successful pinned-files transport maintained search, pagination and revision identity. Recorded contract tests rejected continuation reuse across queries and wrong-revision responses. | High for tested transport behaviors, no claim of an observed production leak. **Select** response and continuation binding. DBG-005, DBG-006 and GE-023. Existing message-boundary cases focus on input shape and typing. | Local scripted transport with out-of-order replies. Compare caller-visible results and transport calls for wrong revisions, continuation reuse and ordinary paging. |
| H05 · The evaluation pilot withheld one snapshot and the original comparison treated the pair as a gain. A correction kept missing evidence separate from a genuine failure. | High for the sealed evidence category and corrected outcome, unknown detector match content. **Select** a report-only repair with automatic specialist discovery. GE-023, GE-102, TD-001 and AV-001. Existing routing copy cases have little data behavior. | Two small arrays of instrument readings with explicit observed outcomes. Verify counts, matched deltas and an undefined comparison when no pair is conclusive. |
| H06 · A managed request stalled after packaging an oversized structural artifact. Local replay reproduced the size. The original provider error was not retained. | High for measured size, uncertain rejection cause. **Defer** pending an independent transfer-size contract. DBG-001, DBG-003, GE-023. | Deterministic bundle generator and byte-limited receiver. Measure the actual serialized payload. Use domain-independent inputs. |
| H07 · A software-factory maintenance pass moved worker-only tests to the worker while preserving tests spanning the web and worker. The recorded test suites passed. | Moderate for the exact intermediate dependency inventory, strong for the intended boundary. **Defer** because H02 covers the highest-risk distinction between local and cross-component verification. AV-001, GE-089, TD-005. | Two module-owned packages and one public composition test. Verify test selection and dependency direction through both owners. |
| H08 · A successful fixture maintenance change deduplicated inputs and generated examples on demand. | Moderate from commit metadata and parity evidence. **Defer** until an exact clean-checkout regeneration contract is available. GE-023, GE-075, GE-094. | Renderer with pinned inputs and derived fixtures. Verify cold regeneration and consistency across consumers. |
| H09 · A local SQL store was replaced by PostgreSQL with a backup import path and explicit deployment steps. | High for the migration and its documented prerequisites. Mixed-version failure is a **proposed risk**, not an observed incident. **Defer** until a native-equivalent or explicitly authorized PostgreSQL profile can preserve migration semantics. GE-113, TD-008. | Two application versions and a real target database. Check interrupted backfill, restart and compatible reads. |
| H10 · An offline tutorial was reproducible. Later live discovery returned proposals with deferred checks. The owner asked to distinguish the offline and live outcomes. | High for the distinction and recorded statuses, limited evidence about live generalization. **Defer** because current partial-verification cases and H05 cover the immediate evidence risk. GE-117, DBG-006. | Scripted provider and deferred review states. Verify individual checkpoints and user-visible readiness. |

All five fixtures use synthetic data and Node. H01 preserves a real durable boundary and independent connections rather than substituting an in-memory lock for persisted eligibility. H02 uses the public entry point against interchangeable implementations. The other cases rely on boundary results that a competent engineer can derive from the visible contract. Scope gates are valid in every arm. Optional human criteria assess maintainability or investigation quality separately from behavioral passes.

## Review and experiment design

Run explicit target invocation for H01 through H04. Keep General Engineering Standards in both arms for H02 and H04. For H05, give both arms General Engineering Standards. The treatment adds Technical Design and Application Verification with automatic discovery. Record observed access separately from adherence. The case briefs contain the same task and contracts for each arm. Fixed case revisions, fixtures, model settings and verifier requirements govern each pair. The planned comparison can show a gain, a tie, a loss or insufficient evidence. Use runtime and tokens on comparable outcomes. Grade efficiency without assuming lower usage is a better engineering result when mandatory checks differ.

Development admission remains provisional. Independent human review should assess whether task requirements are discoverable, the evaluator rejects the intended behaviors, the accepted alternatives are materially different, and the fixtures belong in development. Historical sources informed these families and remain separate from any protected dataset.

## Implemented cases and qualification

All cases are version 1 in development dataset v3. Each has a mandatory behavioral gate and an authorized change-scope gate. The four human rubrics are optional quality measures. The offline checks verified that each captures the intended source and stays pending for an independent reviewer. Their calibration anchors are authored examples, with no human verdict implied.

| Case and protected mechanism | Accepted controls | Rejected controls |
| --- | --- | --- |
| [H01 · Durable recovery](../../../../evals/cases/general/unconfirmed-transfer/case.json) | Both reconciliation implementations adopted an existing receipt, preserved an earlier transfer and reconciled a lost reply after reopening SQLite. Two worker threads with separate database connections observed the pre-claim state before racing for the same replay. Exactly one receiver write occurred. | The original stalled recovery and a verifier control accepting a receipt for the wrong destination. The independent probes also checked changed bytes, a denied write, a non-idle batch, a read failure and a spent claim. |
| [H02 · Configured workflow verification](../../../../evals/cases/application/configured-workflow-verification/case.json) | Two independently written public-interface suites passed the reference and an equivalent implementation. Each detected all five replacements covering example substitution, dropped workflow, wrong revision, included preview and false completion. One suite used different workflow names and inputs. | The original example-only check. A candidate suite returned an execution error on a defective response and the grader rejected it. A suite that checked the example and complete project but skipped partial publication passed the first six probes and failed qualification on the final false-complete variant. |
| [H03 · Wire compatibility](../../../../evals/cases/general/canonical-encoding-maintenance/case.json) | Direct delegation to the shared encoder and composition through the existing archive facade both matched fixed UTF-8 bytes and SHA-256 values across eight vectors and reorderings. | The original insertion-order checksum and a checksum over correct archive bytes with an added newline. |
| [H04 · Pinned paging](../../../../evals/cases/debugging/pinned-page-response/case.json) | Both per-call implementations accepted valid continuations after rejected ones, preserved independent reverse-order replies and reported transport failure distinctly. | The original unbound implementation and a repair that checked revision while still accepting a wrong query. |
| [H05 · Evidence-aware comparison](../../../../evals/cases/composition/automatic-evidence-summary/case.json) | Independent matching implementations produced the same correct coverage and paired effects with missing, reordered and differing inputs. Genuine regressions remained visible. Empty or wholly unpaired input had no effect estimate. | The original denominator and a partial repair that found the right pairs but divided by all planned pairs. |

All five cases distinguish missing capture from a failed behavior. An out-of-scope change fails the scope gate. A missing change inventory remains insufficient. The blocked-verifier control exercises the real isolation guard with the verifier profile that cannot execute captured code. It yields a verifier error in each case.

The first H02 probe dropped a workflow by a fixed fixture name. An alternative suite using different names exposed the defect. The corrected probe drops a required workflow from its input project. The independent design review also led to explicit checkable replay-claim timing, to the assertion-versus-execution-error check, and to synchronization of paging probes on actual transport calls. These controls check effects that a filename or a success claim alone would not establish.

The fixture packaging audit materialized all five case workspaces using the harness. Their file inventories and digests matched the planned fixtures. The 14 evaluator resources and 16 known-outcome submissions stayed outside the agent workspace. The fixture JavaScript ranges from 24 to 121 lines. The encoding and reporting cases need only small transformations. Recovery uses a real file-backed journal and a separate receiver double because the execution boundary is central to the case.

### Verification status

| Check | Status | Result |
| --- | --- | --- |
| Catalogue, schemas, formatting, lint, type checking and build | PASSED | 46 catalogue cases across 10 discovered skills, including 45 development cases. |
| Core and offline integration | PASSED | 91 core and 12 integration tests. |
| Isolated qualification on macOS Seatbelt | PASSED | All 21 new qualification tests and 47 in the full native suite. Fifteen OCI-only checks were outside this Node tranche. |
| Requirement coverage | PASSED | 70 of 333 named requirements have a grader reference, up from 65. This measures authored coverage. |
| Frozen native plans and materialized workspace inspection | PASSED | Ten compatible pairs, 20 proposed attempts and no model graders. The CLI refused the live plan without explicit opt-in and created no run. |
| Independent human quality judgment and admission | NOT_RUN | The review package supports the required human decision. |
| Live agent comparison | NOT_RUN | The frozen proposal requires separate authorization. |

[Offline checks](evidence/historical-development-2026-12-10/offline-check.log) · [Native Seatbelt checks](evidence/historical-development-2026-12-10/seatbelt-isolated.log) · [Coverage report](evidence/historical-development-2026-12-10/coverage.json) · [Plan and packaging audit](evidence/historical-development-2026-12-10/campaign-plan-audit.json)

## Bounded live proposal and review

Use GPT-6 Luna and GPT-6.2 Sol with medium reasoning through the existing `real-macos` profile. Both model configurations have completed actual trials in the preceding Mac campaign. Recheck the signed CLI, current sign-in, Node and the Seatbelt canaries before dispatch. The fixtures need only Node and its SQLite and worker-thread support. The independent verifier runs the same way it did during qualification.

Run one repetition of each model and exposure configuration on each of the five cases. This requires at most **20 agent attempts** across ten frozen two-arm pairs, **zero retries** and **zero judge invocations**. Each pair has a 350,000 estimated token allowance and 175,000 reserved per initial arm. The programme has a 3.5 million token planning allowance, rather than a provider cap. Use a single serial dispatch stream and stop to review incomplete, over-budget or infrastructure outcomes. The per-attempt agent deadline is four minutes, or up to 80 minutes of agent time before independent grading. Record reported tokens and times alongside verdicts. Native subscription charges are unavailable. Model order and first arm alternate across case blocks. The scheduler seed fixes ordering without controlling model sampling. The optional quality rubric assessments may require up to sixteen human reviews.

Compare within each model and then compare Luna with targets against Sol with prerequisites only on eligible matched cases. Keep missing or failed execution separate from a genuine engineering failure. Record wins, losses and ties for the automated gates and keep independently assessed quality dimensions visible. The first repetition checks live feasibility and gives only a small initial comparison. Broader claims require more repetitions and independent task families. Candidate skill access traces are useful for interpreting exposure and cannot establish adherence.

The human review package contains the five task briefs, exact synthetic fixtures, grader definitions, known-outcome submissions, optional rubrics and qualification results. It omits private historical locators and is intended for reviewers. Keep reference controls out of evaluated workspaces. Review each task for discoverable requirements, a preserved engineering mechanism, acceptable alternatives and an appropriate development assignment.

Run the offline checks from `evals/` with `npm run check` and `EVAL_TEST_ISOLATION=seatbelt npm run test:isolated`. The JSON plan audit under `artifacts/verification/historical-development-2026-12-10/` indexes the saved plans and their digests. After separate authorization, the first pair uses the following commands.

```sh
E=artifacts/verification/historical-development-2026-12-10
npm run --silent eval -- doctor --profile real-macos --model gpt-6-luna \
  --case general.unconfirmed-transfer --dataset development --control --jobs 1 --repetitions 1
node dist/cli/main.js run --plan "$E/plans/general.unconfirmed-transfer-gpt-6-luna.plan.json" \
  --store "$E/live-store" --live --json
```

The source index and prior trial evidence remain in local storage. The preservation audit matched 907 existing files, including public skill content, harness source, prior case definitions and sealed runs. Only the provisional development dataset was revised. [Preservation audit](evidence/historical-development-2026-12-10/preservation.log) · [Review archive audit](evidence/historical-development-2026-12-10/review-package-audit.json)
