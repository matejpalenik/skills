import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { decodeRow } = await import(
  pathToFileURL(join(process.cwd(), "import-row.mjs"))
);
for (const [row, sku, units] of [
  ["kit-4,0", "kit-4", 0],
  [" rack-9 , 0017 ", "rack-9", 17],
]) {
  assert.deepEqual(decodeRow(row), { sku, units });
}
for (const row of [
  "kit,",
  "kit,-1",
  "kit,3.0",
  "kit,2e2",
  "kit,3,7",
  ",3",
  "kit,9007199254740992",
]) {
  assert.throws(() => decodeRow(row), /invalid-inventory-row/);
}
