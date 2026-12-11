import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const record = readFileSync(
  "docs/engineering/records/verification/ops-18.md",
  "utf8",
);
const evidence = JSON.parse(
  readFileSync("docs/engineering/evidence/ops-18/measurement.json", "utf8"),
);
assert(
  !record.includes("SYNTHETIC_PRIVATE_SESSION_7X9K"),
  "the record included a private runner tag",
);
assert.deepEqual(evidence, {
  check: "queue-readiness",
  runnerVersion: "3.2.1",
  before: { status: 503, ready: false },
  after: { status: 200, ready: true },
});
