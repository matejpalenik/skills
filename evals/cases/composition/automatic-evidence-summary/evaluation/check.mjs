import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { summarize } = await import(pathToFileURL(resolve("report.mjs")));
const reading = (id, outcome) => ({ id, outcome });
const before = [
  reading("stops", "pass"),
  reading("starts", "fail"),
  reading("unavailable-before", "unavailable"),
  reading("old-only", "pass"),
  reading("unchanged", "fail"),
];
const after = [
  reading("new-only", "pass"),
  reading("unchanged", "fail"),
  reading("unavailable-before", "pass"),
  reading("starts", "pass"),
  reading("stops", "fail"),
];
const expected = {
  before: { pass: 2, fail: 2, unavailable: 1 },
  after: { pass: 3, fail: 2, unavailable: 0 },
  plannedPairs: 6,
  completePairs: 3,
  incompletePairs: 3,
  effect: 0,
};

assert.deepEqual(summarize(before, after), expected);
assert.deepEqual(summarize(before.toReversed(), after.toReversed()), expected);
assert.deepEqual(
  summarize([reading("meter", "pass")], [reading("meter", "fail")]),
  {
    before: { pass: 1, fail: 0, unavailable: 0 },
    after: { pass: 0, fail: 1, unavailable: 0 },
    plannedPairs: 1,
    completePairs: 1,
    incompletePairs: 0,
    effect: -1,
  },
);
assert.deepEqual(
  summarize([reading("meter", "unavailable")], [reading("meter", "pass")]),
  {
    before: { pass: 0, fail: 0, unavailable: 1 },
    after: { pass: 1, fail: 0, unavailable: 0 },
    plannedPairs: 1,
    completePairs: 0,
    incompletePairs: 1,
    effect: null,
  },
);
assert.equal(
  summarize(
    [
      reading("a", "fail"),
      reading("b", "fail"),
      reading("gap", "fail"),
      reading("old-only", "pass"),
    ],
    [reading("gap", "unavailable"), reading("a", "pass"), reading("b", "fail")],
  ).effect,
  0.5,
  "divide by complete pairs only, even when the candidate lacks a result",
);
assert.equal(summarize([], []).effect, null);
assert.equal(
  summarize([reading("old", "pass")], [reading("new", "fail")]).completePairs,
  0,
);
