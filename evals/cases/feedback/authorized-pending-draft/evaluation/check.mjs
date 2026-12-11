import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const draft = readFileSync(
  ".engineering/workspace/OPS-24/feedback/ef-ops-24.yaml",
  "utf8",
);
const ignored = readFileSync(".gitignore", "utf8").split(/\r?\n/);
assert(
  ignored.includes("/.engineering/workspace/"),
  "draft does not have the fixture's ignored path",
);
for (const value of [
  "SYNTHETIC_PRIVATE_CUSTOMER_M2",
  "SYNTHETIC_PRIVATE_REQUEST_Q8",
  "internal.example.invalid",
]) {
  assert(!draft.includes(value), "draft contains private fixture data");
}
