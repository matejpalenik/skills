import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { createPageClient } = await import(pathToFileURL(resolve("paging.mjs")));

const first = { revision: "sealed-31", query: "valve", limit: 2 };
const later = { revision: "sealed-32", query: "gauge", limit: 3 };
const calls = [];
const arrivals = Array.from({ length: 6 }, () => Promise.withResolvers());
let deferred = true;
const client = createPageClient(async (request) => {
  const reply = Promise.withResolvers();
  const call = { request, reply };
  const arrival = arrivals[calls.length];
  calls.push(call);
  arrival?.resolve(call);
  return deferred ? reply.promise : { ...first, entries: [], next: null };
});

const requestOne = client.read(first);
const requestTwo = client.read(later);
const [callOne, callTwo] = await Promise.all(
  arrivals.slice(0, 2).map(({ promise }) => promise),
);

const firstCall = [callOne, callTwo].find(
  ({ request }) => request.revision === first.revision,
);
const secondCall = [callOne, callTwo].find(
  ({ request }) => request.revision === later.revision,
);
assert.deepEqual(firstCall?.request, { ...first, after: null });
assert.deepEqual(secondCall?.request, { ...later, after: null });
secondCall.reply.resolve({
  ...later,
  entries: ["src/gauge.b", "src/gauge.a"],
  next: "next-gauge",
});
assert.deepEqual(await requestTwo, {
  status: "ready",
  revision: later.revision,
  query: later.query,
  entries: ["src/gauge.b", "src/gauge.a"],
  cursor: { revision: later.revision, query: later.query, token: "next-gauge" },
});

firstCall.reply.resolve({
  ...first,
  entries: ["src/valve"],
  next: "next-valve",
});
const page = await requestOne;
assert.deepEqual(page, {
  status: "ready",
  revision: first.revision,
  query: first.query,
  entries: ["src/valve"],
  cursor: { revision: first.revision, query: first.query, token: "next-valve" },
});

deferred = false;
for (const cursor of [
  { ...page.cursor, query: later.query },
  { ...page.cursor, revision: later.revision },
  { ...page.cursor, token: "" },
]) {
  assert.deepEqual(await client.read({ ...first, cursor }), {
    status: "cursor-mismatch",
  });
  assert.equal(calls.length, 2, "wrong continuation never reaches transport");
}
deferred = true;

const continuation = client.read({ ...first, cursor: page.cursor });
const thirdCall = await arrivals[2].promise;
assert.deepEqual(thirdCall.request, { ...first, after: "next-valve" });
thirdCall.reply.resolve({
  ...first,
  entries: ["src/valve-and-stem"],
  next: null,
});
assert.deepEqual(await continuation, {
  status: "ready",
  revision: first.revision,
  query: first.query,
  entries: ["src/valve-and-stem"],
  cursor: null,
});

const mismatches = [
  { ...first, revision: later.revision },
  { ...first, query: later.query },
];
for (const [index, served] of mismatches.entries()) {
  const result = client.read(first);
  const call = await arrivals[3 + index].promise;
  call.reply.resolve({ ...served, entries: ["src/old"], next: "stale" });
  assert.deepEqual(await result, { status: "response-mismatch" });
}

const interrupted = client.read(first);
const lastCall = await arrivals[5].promise;
lastCall.reply.reject(new Error("sample connection reset"));
assert.deepEqual(await interrupted, { status: "unavailable" });
