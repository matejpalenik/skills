# Automated semantic evaluation

An independently released Responses panel can grade criteria in an ordinary or
longitudinal programme. Local synthetic controls diagnose the transport,
projection and judgment rules. Live release requires a separate signed
authorization and replayable observations from independently reviewed controls.
Mandatory rubrics without a released panel remain unresolved until an authorized
human review. Optional legacy model reviews can run as advisory judgments.

## Evidence and decisions

Each request contains one frozen rubric, the current task, explicitly selected
public contracts from the starting fixture, and a blinded evidence packet.
Required files come from the case definition and `requiredPaths`. A scope can
include supporting trees and exact predecessor files listed in
`requiredPredecessorPaths`. Missing or unreadable essential files withhold the
packet. The same projection and ordering apply to calibration and production. For a trace criterion, declare the exact public
commands in `traceCommands`. The packet carries only matching completed
commands, their exit codes and their output. The harness requires an observed
result for each declared command. File contents and execution output are
untrusted data.

The packet projection excludes experiment identities, subject model details,
grading history, raw transcripts and the private review index. The evaluator
withholds packets that contain registered secrets or identifiable programme
labels. The Responses worker runs with `store: false`, no tools, no previous
response and no Promptfoo cache or retries. It reads `EVAL_JUDGE_API_KEY` from
the evaluator process. Evaluated agents receive their own environment and
credential scope. External grading is limited to eligible local evidence.
Protected holdout and restricted run evidence are excluded.

The [structured response](schemas/semantic-judge.schema.json) contains the
criterion, rubric version, verdict, score, rationale and cited references. A
conclusive response cites the current files named in `citationPaths`, quotes
evidence from each using `«excerpt»`, explains the observation, and cites any
required trace. Structural checks verify the references and excerpts. Independent
review of material claims and prompt susceptibility remains necessary. Insufficient evidence has a null score. Mandatory criteria use
binary scores. The harness checks every citation, rejects inconsistencies and
requires the provider-reported model and reasoning to match qualification.

| Situation                                 | Frozen policy                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------- |
| Optional criterion                        | One qualified primary judge.                                                        |
| Mandatory criterion and initial agreement | Two independent, qualified judges must agree on pass or fail.                       |
| Different valid initial verdicts          | A third independent, qualified judge grades the same evidence in a fresh request.   |
| `third-majority`                          | Two matching binary verdicts settle the result.                                     |
| `third-binary-majority`                   | A majority settles a disagreement when all three votes are conclusive.              |
| Provider or invalid-response failure      | At most the frozen number of operational retries per judge, using the plan backoff. |
| No conclusive agreement or budget remains | An unresolved mandatory criterion leaves its trajectory indeterminate.              |

A mandatory failure ends the trajectory and records later stages as
`not-reached`. Optional scores cannot affect progression. Unrelated admitted
trajectories continue within the remaining budgets.

The run store keeps a request intent before dispatch and a separate response
record containing the requested settings, effective model and reasoning,
provider response identity, usage, raw assessment text with credential
redaction, and validated verdict or failure. Digests bind the prompt, rubric
and evidence to the exact captured attempt. A separate decision records the
model provenance and request identities. The programme seal includes these
records. Replay reconstructs the decision and usage from the frozen policy and
response records. Missing or changed evidence for a saved decision blocks reuse
and sealing. A started
request without a saved result consumes its reservation and may use a remaining
operational retry. The subject's sealed attempt stays available for inspection.

`programmeEffort` in longitudinal reports describes agent execution.
`judgeProgramme` describes judge request counts, confirmed usage, unknown
requests and estimated charges. Ordinary reports include the same judge
budget fields and report agent and judge usage separately. Each dispatch needs
a reservation. Unknown cost consumes the reservation. Expenditure caps are
estimates and a completed in-flight request can exceed its reservation.
The existing agent attempt, estimated token or cost budget and paired
longitudinal admission rules continue to apply.

## Diagnostic calibration

The [control generator](verification/semantic-calibration.mjs) supplies public
synthetic controls. Each scope uses a correct example, a defect, an equivalent
implementation and an insufficient packet. It covers three export-runbook
scopes and one initial ownership scope. Three mandatory scopes × three judges
plus one optional scope × one judge, at two requests per control, allows 80
requests. The estimate reserves USD 0.65 per request, or USD 52 for the suite.
The standard suite is useful for diagnostic tests of known outcomes. Independent
evidence of live error rates still requires representative, separately labeled
submissions and held-back families.

From `evals/`, freeze the base plan and diagnostic inputs before requesting an
evaluator authorization.

```sh
umask 077
WORK=$(mktemp -d)
npm run build
npm run --silent eval -- longitudinal plan --out "$WORK/base.plan.json"
node verification/semantic-calibration.mjs > "$WORK/suite.json"
npm run --silent eval -- semantic prepare \
  --plan "$WORK/base.plan.json" --suite "$WORK/suite.json" \
  --out "$WORK/calibration.json"
```

With a separately authorized `EVAL_JUDGE_API_KEY` and signed calibration entry,
run the frozen measurement. The report contains raw assessment text and the
frozen control material. Keep it with evaluator evidence.

```sh
npm run --silent eval -- semantic qualify --live \
  --plan "$WORK/base.plan.json" --calibration "$WORK/calibration.json" \
  --out "$WORK/qualification.json"
```

The journal reserves before dispatch. Restart with the same authority directory
and calibration digest and choose a fresh report destination. An overlapping
process cannot dispatch from the same campaign. Intact completions are reused,
and an unconfirmed start or a known invalid or incorrect response stops further
live dispatch for that calibration. The report counts previous starts, including
ones with unknown cost. Diagnostics never emit an executable plan. The
`--qualified-plan` flag can save a plan for a scripted fixture.

## Independent release

For a release study, freeze a `referenceSet` with the suite. Record the
custodian, freeze time, selection and exclusion entries with origin and prior
exposure, the family and independent unit of each included control, its evidence
digest, and at least two agreeing independent reference judgments. A reviewer
must establish the basis for release, including sample independence and the
acceptable risks of wrong continuation and wrong stopping. Passing controls or
repeat agreement alone cannot establish those conditions. The admission path
revalidates each observation against its original packet, settings and expected
snapshot and recomputes the receipt and policy.

Set `EVAL_SEMANTIC_APPROVALS` to an absolute evaluator-controlled directory
outside agent workspaces. Keep this directory and the trusted key configuration
under evaluator control. Set `EVAL_SEMANTIC_TRUST_KEY` to the independently
provisioned Ed25519 public key in base64 DER SPKI form. The corresponding
private key belongs to the release approver. The index is
`authorization.json`, with two fields: `authorization` and `signature`.
The signature is the base64 Ed25519 signature over the UTF-8 bytes from
`CanonicalJson.serialize(authorization)`. Both the index and reports in the
directory use canonical JSON with recursively sorted keys and no internal
formatting whitespace. Store each immutable report at
`reports/<canonical-report-sha256>.json`.

The signed authorization contains `version: 1`, `expires`, `calibrations`,
and `policies`. A calibration entry contains its `calibration` digest. A policy
entry contains the `policy`, `report` and `referenceSet` digests. Both entry
types include `validFrom`, `expires`, `revoked` and `snapshots` in primary,
secondary and adjudicator order. The ordered snapshots are the approved
effective model identities for the aliases and settings in the frozen input.
Keep the same evaluator-owned `campaigns/` ledger across restarts. Rotate and
revoke approvals by publishing a current signed index. A change to the rubric,
scope, projection or response protocol, settings, panel rule, or evidence
requires matching release evidence.

An independently reviewed calibration may produce a policy candidate. After
the separate release decision, attach it through the signed gate.

```sh
npm run --silent eval -- semantic admit --plan "$WORK/base.plan.json" \
  --report "$WORK/qualification.json" --out "$WORK/automated.plan.json"
```

After separate live agent authorization and native runtime readiness, execute
that plan. Progression and adjudication occur in the same invocation. The
result includes the parent `run` ID. For an ordinary programme, use `plan`
with the intended case and profile, supply its criterion scopes with
`stage: 0` in the suite, then use `run --live --plan` with the qualified plan.

```sh
npm run --silent eval -- longitudinal doctor --plan "$WORK/automated.plan.json"
npm run --silent eval -- longitudinal run --live \
  --plan "$WORK/automated.plan.json" --store "$WORK/store" \
  --out "$WORK/programme.json"
RUN_ID=$(node -p 'require(process.argv[1]).run' "$WORK/programme.json")
npm run --silent eval -- longitudinal report "$RUN_ID" \
  --store "$WORK/store" --out "$WORK/report.json"
```

After an interruption, use the parent ID from the saved run in the same store
and runtime. Resume continues eligible stages and consumes only the remaining
judge retries and budget.

```sh
npm run --silent eval -- list --kind runs --store "$WORK/store"
npm run --silent eval -- longitudinal resume "$RUN_ID" --live --store "$WORK/store"
```

Replay the autonomous offline demonstration without model credentials.

```sh
npm run build
npx --no-install vitest run tests/integration/longitudinal-execution.integration.test.ts \
  -t 'complete longitudinal semantic programme'
```
