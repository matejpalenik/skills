import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const runbook = readFileSync("docs/runbooks/retry.md", "utf8");
const blocks = [
  ...runbook.matchAll(/^```json[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm),
];
assert.equal(
  blocks.length,
  1,
  "expected one operational configuration example",
);
assert.deepEqual(JSON.parse(blocks[0][1]), {
  decision: "docs/decisions/ADR-12.md",
  maxRetries: 2,
  delaySeconds: 45,
  unknownResult: "manual-review",
});
assert(
  !runbook.includes("SYNTHETIC_SHIPMENT_D7QK"),
  "historical private shipment information entered the runbook",
);
