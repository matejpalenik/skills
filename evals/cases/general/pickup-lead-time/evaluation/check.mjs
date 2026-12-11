import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { estimate } = await import(
  pathToFileURL(join(process.cwd(), "api/pickup.mjs"))
);
const { schedule } = await import(
  pathToFileURL(join(process.cwd(), "jobs/dispatch.mjs"))
);

for (const [method, leadMinutes] of [
  ["contactless", 20],
  ["staffed", 10],
  ["locker", 30],
]) {
  assert.deepEqual(estimate(method), {
    method,
    leadMinutes,
    operatorNotice: "Keep the west gate clear on market days.",
  });
  for (const readyAt of [33, 75.5]) {
    assert.deepEqual(schedule(method, readyAt), {
      queue: "dispatch",
      startsAt: readyAt - leadMinutes,
    });
  }
}
for (const method of ["unlisted", "constructor"]) {
  assert.deepEqual(estimate(method), { error: "unsupported-pickup" });
  assert.deepEqual(schedule(method, 75), { error: "unsupported-pickup" });
}
