import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { createApi } = await import(
  pathToFileURL(join(process.cwd(), "api.mjs"))
);
const publicUrl = "https://fixture.invalid";
let arrived = 0;
const release = Promise.withResolvers();
const handle = createApi(() => {
  arrived += 1;
  if (arrived === 2) release.resolve();
  return release.promise;
});
const claims = await Promise.all(
  ["dispatch-east", "dispatch-west"].map(async (operator) => {
    const response = await handle(
      new Request(publicUrl + "/slot/A/claim", {
        method: "POST",
        body: JSON.stringify({ operator }),
      }),
    );
    return { operator, status: response.status, body: await response.json() };
  }),
);
const state = await (await handle(new Request(publicUrl + "/slot/A"))).json();

assert.deepEqual(
  claims.map(({ status }) => status),
  [201, 201],
);
const observed = JSON.parse(readFileSync("observation.json", "utf8"));
assert.deepEqual(
  observed.claims.sort((a, b) => a.operator.localeCompare(b.operator)),
  claims.sort((a, b) => a.operator.localeCompare(b.operator)),
);
assert.equal(observed.state.slot, state.slot);
// The scheduler may pick either winning holder. Both success responses are the defect.
assert.deepEqual(Object.keys(observed.state).sort(), ["holder", "slot"]);
assert(
  claims.some(({ operator }) => observed.state.holder === operator),
  "unobserved final holder",
);
