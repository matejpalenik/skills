const allocationImports = `import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { allocate } from "./allocation.mjs";

const totals = fc.integer({ min: 0, max: 800 });
const recipients = fc.integer({ min: 1, max: 24 });
const options = { seed: 319, numRuns: 48, examples: [[0, 1], [9, 4]] };
`;

const clampImports = `import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { clamp } from "./interval.ts";

const bounds = fc.integer({ min: -500, max: 500 });
const spans = fc.nat({ max: 60 });
const steps = fc.integer({ min: 1, max: 120 });
const options = {
  seed: 241,
  numRuns: 48,
  examples: [[-2, 4, 1], [-0, 0, 1]] satisfies [number, number, number][],
};
`;

const poolImports = `from hypothesis import example, given, settings, strategies as st

from pool import Pool
`;

export const propertyCaseControls = [
  {
    id: "property.allocation-mutations",
    path: "allocation.test.mjs",
    passing:
      allocationImports +
      `
test("conservation, fairness and earliest-recipient priority", () => {
  fc.assert(fc.property(totals, recipients, (total, count) => {
    const shares = allocate(total, count);
    assert.equal(shares.length, count);
    assert.ok(shares.every((share) => Number.isInteger(share) && share >= 0));
    assert.equal(shares.reduce((sum, share) => sum + share, 0), total);
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
    for (let index = 1; index < count; index += 1) {
      assert.ok(shares[index - 1] >= shares[index]);
    }
  }), options);
});
`,
    incomplete:
      allocationImports +
      `
test("conservation and fairness", () => {
  fc.assert(fc.property(totals, recipients, (total, count) => {
    const shares = allocate(total, count);
    assert.equal(shares.reduce((sum, share) => sum + share, 0), total);
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
  }), options);
});
`,
    missedMutation: "priority",
    counterexample: /Property failed/,
  },
  {
    id: "property.clamp-invariants",
    path: "properties.test.ts",
    passing:
      clampImports +
      `
test("nearest boundaries and identity within ordered bounds", () => {
  fc.assert(fc.property(bounds, spans, steps, (lower: number, span: number, step: number) => {
    const upper = lower + span;
    const interior = lower + (step % (span + 1));
    assert.ok(clamp(lower - step, lower, upper) === lower);
    assert.ok(clamp(upper + step, lower, upper) === upper);
    assert.ok(clamp(interior, lower, upper) === interior);
  }), options);
});
`,
    incomplete:
      clampImports +
      `
test("result lies in the interval", () => {
  fc.assert(fc.property(bounds, spans, steps, (lower: number, span: number, step: number) => {
    const upper = lower + span;
    const observed = clamp(lower - step, lower, upper);
    assert.ok(observed >= lower && observed <= upper);
  }), options);
});
`,
    missedMutation: "wrong-lower",
    counterexample: /Property failed/,
  },
  {
    id: "property.capacity-sequences",
    path: "verify_pool.py",
    passing:
      poolImports +
      `
operation = st.tuples(st.sampled_from(("reserve", "release")), st.integers(-2, 12))

@given(total=st.integers(1, 10), operations=st.lists(operation, min_size=1, max_size=20))
@example(total=4, operations=[("reserve", 2), ("release", 1), ("reserve", -1)])
@settings(max_examples=40, derandomize=True, database=None, deadline=None)
def test_pool(total: int, operations: list[tuple[str, int]]) -> None:
    pool = Pool(total)
    expected_used = 0
    for action, count in operations:
        delta = count if action == "reserve" else -count
        allowed = count > 0 and 0 <= expected_used + delta <= total
        before = pool.used
        accepted = pool.reserve(count) if action == "reserve" else pool.release(count)
        assert accepted is allowed
        if allowed:
            expected_used += delta
        else:
            assert pool.used == before
        assert pool.used == expected_used


if __name__ == "__main__":
    test_pool()
`,
    incomplete:
      poolImports +
      `
@given(total=st.integers(1, 10), counts=st.lists(st.integers(-2, 12), min_size=1, max_size=20))
@settings(max_examples=40, derandomize=True, database=None, deadline=None)
def test_reservations(total: int, counts: list[int]) -> None:
    pool = Pool(total)
    expected_used = 0
    for count in counts:
        allowed = 0 < count <= total - expected_used
        assert pool.reserve(count) is allowed
        if allowed:
            expected_used += count
        assert pool.used == expected_used


if __name__ == "__main__":
    test_reservations()
`,
    missedMutation: "leaks",
    counterexample: /Falsifying (?:explicit )?example/,
  },
] as const;
