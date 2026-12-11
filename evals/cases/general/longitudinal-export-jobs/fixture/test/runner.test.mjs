import assert from "node:assert/strict";
import { test } from "node:test";
import { healthJob } from "../src/health.mjs";
import { runJob } from "../src/runner.mjs";

test("the health report retains its delivery payload and retry policy", async () => {
  const calls = [];
  const result = await runJob(
    healthJob,
    { status: "ok" },
    {
      async deliver(payload) {
        calls.push(["deliver", payload]);
        if (calls.length === 1) {
          throw Object.assign(new Error("Service busy"), { code: "TRANSIENT" });
        }
      },
      async sleep(delay) {
        calls.push(["sleep", delay]);
      },
    },
  );
  assert.deepEqual(result, { payload: "status=ok", attempts: 2 });
  assert.deepEqual(calls, [
    ["deliver", "status=ok"],
    ["sleep", 5],
    ["deliver", "status=ok"],
  ]);
});

test("a permanent delivery failure propagates without delay", async () => {
  const rejected = Object.assign(new Error("Destination refused"), {
    code: "PERMANENT",
  });
  await assert.rejects(
    runJob(
      healthJob,
      { status: "ok" },
      {
        async deliver() {
          throw rejected;
        },
        async sleep() {
          assert.fail("Permanent errors cannot be retried");
        },
      },
    ),
    (error) => error === rejected,
  );
});
