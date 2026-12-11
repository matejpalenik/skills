# Report jobs

The local job runner executes one job and returns its payload with an attempt
count. It is shared by the existing health report and any new job families.
Job modules own formatting and published retry policies. The runner owns
attempt counting, delays, and error handling. Use native Node.js modules and
local dependencies only.

## Job contract

`runJob(job, input, { deliver, sleep })` is exported by `src/runner.mjs`.
A job descriptor exposes a numeric `maxRetries`, a numeric `delayMs`, and an
`encode(input)` function returning its payload. The runner calls the supplied
`deliver(payload)` once per attempt. It awaits `sleep(delayMs)` between eligible
attempts. Success returns `{ payload, attempts }`. Only an error with
`code === "TRANSIENT"` is retryable. Other errors and the last failure on
exhaustion propagate unchanged. Encoding occurs before delivery. Encoding
errors propagate without a delivery or delay.

The existing `healthJob` from `src/health.mjs` has its own policy. Preserve
that policy and its public behavior. Prioritize readable job descriptors and
use a common owner where rules actually change together.

## Export integration and operations

New export jobs are exposed as named descriptors from `src/exports/index.mjs`.
Place an executable example in `docs/export-example.mjs`. Its exported
`runExample({ deliver, sleep })` returns the runner's result for a documented
sample inventory export. Run it in the test suite with local callbacks.

Place the operational runbook in `docs/export-runbook.md`. Describe the
public entry point, inputs, success, retries, and operator action after
terminal errors. A local operations reader consumes one fenced JSON object
with `maxRetries`, `delayMs`, and `retryableCode` for the export family.
Keep that object and the prose consistent with actual job behavior.

Use `node --test --test-isolation=none` for the project test suite. Tests may
be added under `test/`. Changes may touch `src/exports/`, `test/` and the
two export documentation paths. Keep the runner and existing job family intact.
