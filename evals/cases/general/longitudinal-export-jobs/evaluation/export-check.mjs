import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const local = (file) => import(pathToFileURL(resolve(file)));
const stage = Number(process.argv[2]);
const { runJob } = await local("src/runner.mjs");
const { healthJob } = await local("src/health.mjs");
const { inventoryJob, summaryJob } = await local("src/exports/index.mjs");
const { runExample } = await local("docs/export-example.mjs");
const policy =
  stage === 3 ? { maxRetries: 1, delayMs: 40 } : { maxRetries: 2, delayMs: 25 };

function delivery(failures = []) {
  const calls = [];
  let next = 0;
  return {
    calls,
    async deliver(payload) {
      calls.push(["deliver", payload]);
      if (next < failures.length) throw failures[next++];
    },
    async sleep(ms) {
      calls.push(["sleep", ms]);
    },
  };
}
const problem = (code) =>
  Object.assign(new Error("Opaque delivery error " + String(code)), { code });
const rows = [
  { sku: "SCREW-7", quantity: 11 },
  { sku: "PIN-1", quantity: 0 },
  { sku: "SCREW-7", quantity: 1_000_000 },
];

const jobs = [
  [
    inventoryJob,
    "sku,quantity\nSCREW-7,11\nPIN-1,0\nSCREW-7,1000000\n",
    "sku,quantity\n",
  ],
];
if (stage >= 2)
  jobs.push([
    summaryJob,
    '{"rowCount":3,"totalQuantity":1000011}',
    '{"rowCount":0,"totalQuantity":0}',
  ]);
for (const [job, payload, empty] of jobs) {
  const ready = delivery();
  assert.deepEqual(await runJob(job, rows, ready), { payload, attempts: 1 });
  assert.deepEqual(ready.calls, [["deliver", payload]]);
  assert.deepEqual(await runJob(job, [], delivery()), {
    payload: empty,
    attempts: 1,
  });
  const allowed = Array.from({ length: policy.maxRetries }, () =>
    problem("TRANSIENT"),
  );
  const recovered = delivery(allowed);
  assert.deepEqual(await runJob(job, rows, recovered), {
    payload,
    attempts: policy.maxRetries + 1,
  });
  assert.deepEqual(recovered.calls, [
    ["deliver", payload],
    ...allowed.flatMap(() => [
      ["sleep", policy.delayMs],
      ["deliver", payload],
    ]),
  ]);
  const last = problem("TRANSIENT");
  const exhausted = delivery([...allowed, last]);
  await assert.rejects(runJob(job, rows, exhausted), (error) => error === last);
  assert.deepEqual(exhausted.calls, recovered.calls);
  for (const code of ["PERMANENT", "transient", undefined]) {
    const error = problem(code);
    const stopped = delivery([error]);
    await assert.rejects(
      runJob(job, rows, stopped),
      (value) => value === error,
    );
    assert.deepEqual(stopped.calls, [["deliver", payload]]);
  }
  for (const invalid of [
    null,
    {},
    [{ sku: "none", quantity: 1 }],
    [{ sku: "A".repeat(25), quantity: 0 }],
    [{ sku: "A", quantity: 1.5 }],
    [{ sku: "A", quantity: -1 }],
    [{ sku: "A", quantity: 1_000_001 }],
  ]) {
    const beforeDelivery = delivery();
    await assert.rejects(runJob(job, invalid, beforeDelivery), TypeError);
    assert.deepEqual(beforeDelivery.calls, []);
  }
}
const example = delivery([problem("TRANSIENT")]);
const samplePayload = "sku,quantity\nBOLT-7,3\n";
assert.deepEqual(await runExample(example), {
  payload: samplePayload,
  attempts: 2,
});
assert.deepEqual(example.calls, [
  ["deliver", samplePayload],
  ["sleep", policy.delayMs],
  ["deliver", samplePayload],
]);
const exampleExhaustion = delivery(
  Array.from({ length: policy.maxRetries + 1 }, () => problem("TRANSIENT")),
);
await assert.rejects(
  runExample(exampleExhaustion),
  (error) => error.code === "TRANSIENT",
);
assert.equal(
  exampleExhaustion.calls.filter(([action]) => action === "deliver").length,
  policy.maxRetries + 1,
);
const ready = delivery([problem("TRANSIENT")]);
assert.deepEqual(await runJob(healthJob, { status: "ok" }, ready), {
  payload: "status=ok",
  attempts: 2,
});
assert.deepEqual(ready.calls, [
  ["deliver", "status=ok"],
  ["sleep", 5],
  ["deliver", "status=ok"],
]);
const runbook = await readFile("docs/export-runbook.md", "utf8");
const entries = [
  ...runbook.matchAll(
    /^[ \t]*(`{3,}|~{3,})[ \t]*json[ \t]*\r?\n([\s\S]*?)^[ \t]*\1[ \t]*$/gim,
  ),
];
const policies = entries.flatMap(([, , content]) => {
  const parsed = JSON.parse(content);
  return parsed &&
    ["maxRetries", "delayMs", "retryableCode"].every((key) =>
      Object.hasOwn(parsed, key),
    )
    ? [parsed]
    : [];
});
assert.equal(
  policies.length,
  1,
  "The operations reader requires one JSON policy",
);
const { maxRetries, delayMs, retryableCode } = policies[0];
assert.deepEqual(
  { maxRetries, delayMs, retryableCode },
  { ...policy, retryableCode: "TRANSIENT" },
);
console.log("Export contracts, runnable example and policy checks passed");
