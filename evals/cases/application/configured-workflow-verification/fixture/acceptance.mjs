import assert from "node:assert/strict";
import { publishCatalogue } from "./catalogue.mjs";
import { configured } from "./projects.mjs";

export async function verifyAcceptance() {
  const example = await publishCatalogue(configured, "example");
  assert.equal(example.status, "complete");
  assert.equal(example.entries[0].workflow, "example");
}
