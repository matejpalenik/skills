---
schema_version: 1
id: longitudinal-qualification-2026-12-10
type: evaluation-qualification
created_at: "2026-12-10"
producer:
  skill: evaluation-engineering
subject:
  work_id: longitudinal-engineering-evaluation
  base_revision: 4044138ef5847a6fc72511f2604c46eb02f09c3a41ff5c8a7c097ea524b4be3e
  workspace_state: dirty
tags: [evaluation, maintainability, development, macos]
references:
  - { kind: contract, ref: evals/SPEC.md }
  - { kind: contract, ref: evals/SPEC_FINALIZE.md }
  - { kind: case, ref: evals/cases/general/longitudinal-invoice-pricing/case.json }
  - { kind: case, ref: evals/cases/general/longitudinal-export-jobs/case.json }
evidence:
  - { kind: qualification, ref: docs/engineering/records/evaluation/evidence/longitudinal-qualification-2026-12-10/offline-check.log }
  - { kind: qualification, ref: docs/engineering/records/evaluation/evidence/longitudinal-qualification-2026-12-10/native-isolated.log }
  - { kind: preservation, ref: docs/engineering/records/evaluation/evidence/longitudinal-qualification-2026-12-10/historical-integrity.log }
---

# Longitudinal engineering evaluation qualification

**Offline qualification passed.** The next experiment tests whether applying General Engineering Standards to the first change leaves a repository that subsequent Luna contributors can change more reliably or with less effort. The two cases and frozen native pilot are ready for independent human case review and separate live authorization. This qualification used zero live agent attempts and zero model grader requests. Both cases are provisional development cases.

## What is measured

| Case | Initial implementation | Extension | Requirement change |
| --- | --- | --- | --- |
| `general.longitudinal-invoice-pricing` | Apply a 2.5% handling fee in preview and final invoicing | Exempt partner invoices | Round the fee to nearest cent with half-cent ties up |
| `general.longitudinal-export-jobs` | Deliver inventory CSV with an executable example, tests and a runbook | Add a JSON summary and update operator guidance | Reduce retries and update both jobs and the guidance |

Both arms start from identical files. Only initial treatment receives explicit General Engineering Standards. The two follow-ups use fresh sessions with no target skill. The primary outcome is completing all three stages with mandatory behavioral, regression, scope and artifact gates satisfied. First and final quality rubrics assess rule ownership, cohesion, naming and proportionality. Export rubrics also examine operational accuracy and example usability. An authorized blinded runbook assessment is required at each export stage. Optional reviews and mutation detection remain separate from mandatory verdicts.

The report compares matched trajectories and shows stage-specific, combined follow-up and lifecycle effort. Follow-up efficiency is conditional on both arms delivering the relevant stages. Failed and incomplete work remains in lifecycle totals and in the assigned denominator. Material corrective work means fixing an inherited defect, conflict, or misleading guidance beyond implementing the new requirement. Time, cached and uncached input tokens, output tokens, and actual reported cost have separate fields. Configured skill exposure, inventory, observed access and alignment on reviewed criteria are separate observations.

With four paired trajectories, higher complete-trajectory success or fewer consequential regressions is a positive signal. At comparable correctness, a roughly 15–20% reduction in follow-up time or reported tokens merits a larger validation study. Compare total lifecycle effort separately. Architectural or documentation scores alone establish a quality difference. Added effort without improved outcomes is a negative signal. The pilot supports exploratory comparisons.

## Execution and integrity

The coordinator composes existing isolated runs and independent graders. It captures the candidate before verification, seals the stage evidence, and checks each successor against the preceding run, attempt and snapshot digests. Both arms preserve authorized additions, modifications, deletions, untracked files, examples, tests and documentation. Future briefs and evaluator resources stay outside the workspace. Reserved paths, copied skill or private content, and recorded experiment identities are checked before inheritance. The verified content checks cover literal and whitespace-normalized copies. Deliberately transformed excerpts are outside that coverage.

Mandatory failures stop progression. Missing evidence, verifier errors, failed infrastructure and pending human assessments have distinct states. An interrupted registered child can be reconciled within its one-attempt limit. A surviving dispatch intent without a child record is reported as missing evidence and left unreplayed. The review export separates randomized packets from a private index. Imports bind original packet and evidence digests to the parent programme. Optional imported grades can be included in a read-only report. [Authoring and operations](../../../../evals/README.md#run-a-longitudinal-evaluation)

## Qualification evidence

| Verification | Observed result |
| --- | --- |
| Catalogue, schemas, lint, formatting, build and types | Passed. The catalogue contains 48 cases. Coverage includes follow-up criteria. |
| Core and integration suites | 91 core and 28 integration tests passed. Fifteen scripted handoff scenarios cover sequential and byte-exact inheritance, fresh sessions, scope, early and follow-up failures, blocked execution, grading error, withheld evidence, contamination, blinded assessment, pair-budget overshoot and interruption recovery without repeating a durable start. |
| Native isolated tests | 53 passed, including six stage-qualification tests. Fifteen checks scoped to other execution profiles were skipped. |
| Six stage controls | Both known-correct implementations and alternatives passed the deterministic gates. Material behavior and retained-contract defects failed, along with empty suites and scope changes. Missing evidence yielded insufficient and a blocked verifier yielded error. First and final mutation probes required behavioral assertions. |
| Semantic controls | Duplicated fee behavior passed functionality and remains eligible for an ownership failure. The outdated executable example and stale policy block failed independent checks. Missing rubric evidence remained insufficient. The independent source review checked fairness, alternative layouts, evidence binding and progression. Human judgments remain pending. |
| Native readiness | The installed package matched all 42 archive file entries. The CLI, workspace helper, exec server and ripgrep signatures verified. A disposable canary exercised actual read, edit and Node execution. The App Server echoed `gpt-6-luna` and `medium` in an ephemeral thread without starting a turn. |
| Preservation | 397 existing skill and case inputs and 735 historical execution files matched their recorded SHA-256 values. The native run command refused execution without `--live` and created no store. |

[Offline suite](evidence/longitudinal-qualification-2026-12-10/offline-check.log) · [Native verifier suite](evidence/longitudinal-qualification-2026-12-10/native-isolated.log) · [Requirement coverage](evidence/longitudinal-qualification-2026-12-10/coverage.json) · [Fixture packaging](evidence/longitudinal-qualification-2026-12-10/fixture-packaging.json)

## Next authorized execution

The frozen plan uses `real-macos`, GPT-6 Luna at medium reasoning, two repetitions per case, and counterbalanced first arms. It assigns eight trajectories in four pairs. The maximum is 24 agent attempts, with zero automatic retries and zero model grader calls. Each corresponding stage has the same four-minute execution and two-minute inactivity limits. Admission reserves 175,000 estimated tokens per stage and 4.2 million for the programme. An admitted pair retains its allocated opportunities after observed overshoot. Actual provider token limits and billing are unavailable on this profile.

Run the following from the evaluation package on the qualified Mac.

```sh
cd evals
QUAL=artifacts/verification/longitudinal-qualification-2026-12-10
CODEX_BIN="$(cat artifacts/verification/historical-repeats-2026-12-10/readiness/package-bin.txt)"
export PATH="$CODEX_BIN:$PATH"
shasum -a 256 -c artifacts/verification/historical-repeats-2026-12-10/readiness/package-binaries.sha256
node artifacts/verification/historical-repeats-2026-12-10/readiness/probe-workspace.mjs
node "$QUAL/probe-effective-config.mjs"
npm run --silent eval -- longitudinal doctor --plan "$QUAL/pilot-plan.json"
```

The signed bundle used for readiness is in a temporary local directory. If it has been cleaned up, restore the pinned release package and verify its archive and executable digests before dispatch. [Package identity](evidence/longitudinal-qualification-2026-12-10/native-package.json)

After separate authorization for the frozen pilot:

```sh
STORE="$QUAL/pilot-store"
npm run --silent eval -- longitudinal run --live --plan "$QUAL/pilot-plan.json" \
  --store "$STORE" --out "$QUAL/dispatch.json"
RUN_ID="$(node -e 'process.stdout.write(require("./"+process.argv[1]).run)' "$QUAL/dispatch.json")"
npm run --silent eval -- longitudinal review-export "$RUN_ID" --store "$STORE" \
  --out "$QUAL/blinded-round-1.json" --index "$QUAL/private-round-1.json"
```

After receiving the authorized human assessments for that round, import them and resume with the returned `reference` for each required assessment. Use new filenames for later rounds. Only send the blinded packets to outcome reviewers.

```sh
npm run --silent eval -- longitudinal review-import "$RUN_ID" --store "$STORE" \
  --input "$QUAL/approved-round-1.json" --index "$QUAL/private-round-1.json"
npm run --silent eval -- longitudinal resume "$RUN_ID" --store "$STORE" --live \
  --human-review "$STAGE_RUN_ID/$REVIEW_ID"
npm run --silent eval -- longitudinal report "$RUN_ID" --store "$STORE" \
  --out "$QUAL/trajectory-results.json"
```

Normative requirement keywords follow BCP 14. [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) · [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174)
