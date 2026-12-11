import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { CanonicalJson } from "../../src/shared/canonical.js";
import { Budget } from "../../src/feature/execution/domain/budget.js";
import { BudgetAdmission } from "../../src/feature/execution/application/budget-admission.js";
import { TrialAssessment } from "../../src/feature/grading/domain/assessment.js";
import { ResourceUsage } from "../../src/feature/execution/domain/usage.js";
import { PromptfooJudge } from "../../src/feature/grading/infrastructure/promptfoo-judge.js";

describe("canonical serialization", () => {
  it("uses the same digest for objects with different key order", () => {
    expect(CanonicalJson.digest({ b: 2, a: 1 })).toEqual(
      CanonicalJson.digest({ a: 1, b: 2 }),
    );
  });
});

describe("budget reservations", () => {
  const estimate = {
    unit: "tokens",
    limit: 200_000,
    perOperation: 25_000,
  } as const;
  const pairs = [["control", "candidate"]] as const;

  it.each([
    [147_865, 82_256, 30_121],
    [176_606, 94_883, 71_489],
  ])(
    "keeps an admitted counterpart after %i tokens were measured for the first arm",
    (first, second, overshoot) => {
      const budget = new Budget(3, estimate, pairs);
      const treatment = budget.reserve("agent", "candidate");
      if (!treatment) throw new Error("Missing first arm");
      expect(budget.status).toMatchObject({ attempts: 1, reserved: 50_000 });
      budget.reconcile(treatment, first);
      expect(budget.status.reserved).toBe(25_000);
      const control = budget.reserve("agent", "control");
      if (!control) throw new Error("Paired arm lost its allocation");
      budget.reconcile(control, second);
      expect(budget.status).toEqual({
        attempts: 2,
        spent: first + second,
        reserved: 0,
        overshoot,
      });
      expect(budget.reserve("agent", "unpaired")).toBeUndefined();
    },
  );

  it("does not commit either of two initial attempts when only one slot fits", () => {
    const budget = new Budget(1, estimate, pairs);
    expect(budget.reserve("agent", "candidate")).toBeUndefined();
    expect(budget.reserve("agent", "control")).toBeUndefined();
    expect(budget.status.attempts).toBe(0);
  });

  it("restores the second arm's allocation and keeps it unavailable to retries", () => {
    const budget = new Budget(2, estimate, pairs);
    budget.restore("agent", 176_606, "candidate");
    expect(budget.reserve("agent", "candidate")).toBeUndefined();
    const control = budget.reserve("agent", "control");
    if (!control) throw new Error("Missing held counterpart after recovery");
    budget.reconcile(control, 94_883);
    expect(budget.status).toEqual({
      attempts: 2,
      spent: 271_489,
      reserved: 0,
      overshoot: 71_489,
    });
  });

  it("does not wait for a queued counterpart to release resources held for that trial", async () => {
    const admission = new BudgetAdmission(
      new Budget(2, { ...estimate, limit: 50_000 }, pairs),
    );
    const signal = AbortSignal.timeout(1000);
    const active = await admission.reserve("agent", signal, "candidate");
    if (!active) throw new Error("Missing first reservation");
    admission.reconcile(active, 25_000);
    expect(await admission.reserve("judge", signal)).toBeUndefined();
    expect(signal.aborted).toBe(false);
    admission.releaseUnused();
    expect(admission.status.reserved).toBe(0);
  });

  it("waits for temporarily reserved capacity and releases cancelled waiters", async () => {
    const admission = new BudgetAdmission(
      new Budget(3, { unit: "tokens", limit: 150, perOperation: 100 }),
    );
    const active = await admission.reserve(
      "agent",
      new AbortController().signal,
    );
    if (!active) throw new Error("Missing first reservation");
    const cancelled = new AbortController();
    const aborted = admission.reserve("judge", cancelled.signal);
    const waiting = admission.reserve("agent", new AbortController().signal);
    expect(admission.status).toMatchObject({ attempts: 1, reserved: 100 });
    cancelled.abort();
    expect(await aborted).toBeUndefined();
    admission.reconcile(active, 10);
    const next = await waiting;
    expect(next?.kind).toBe("agent");
    if (next) admission.reconcile(next, 100);
    expect(
      await admission.reserve("judge", new AbortController().signal),
    ).toBeUndefined();
    expect(admission.status).toMatchObject({
      attempts: 2,
      spent: 110,
      reserved: 0,
    });
  });

  it("never allocates an attempt beyond the cumulative limit", () => {
    fc.assert(
      fc.property(fc.array(fc.nat({ max: 30 })), (usage) => {
        const budget = new Budget(3, {
          unit: "tokens",
          limit: 50,
          perOperation: 10,
        });
        let accepted = 0;
        for (const units of usage) {
          const reservation = budget.reserve("agent");
          if (!reservation) break;
          budget.reconcile(reservation, units);
          accepted += 1;
        }
        expect(accepted).toBeLessThanOrEqual(3);
      }),
    );
  });
});

describe("mandatory criteria", () => {
  it("cannot be offset by optional scores or the final agent message", () => {
    expect(
      TrialAssessment.verdict("succeeded", [
        { required: true, verdict: "fail" },
        { required: false, verdict: "pass" },
      ]),
    ).toBe("fail");
    expect(
      TrialAssessment.verdict("cancelled", [
        { required: true, verdict: "pass" },
      ]),
    ).toBe("not-evaluated");
    expect(
      TrialAssessment.verdict("succeeded", [
        { required: true, verdict: "insufficient" },
      ]),
    ).toBe("indeterminate");
    expect(
      TrialAssessment.verdict("succeeded", [
        { required: true, verdict: "pass" },
        { required: true, verdict: "not-applicable" },
      ]),
    ).toBe("indeterminate");
    expect(
      TrialAssessment.verdict("succeeded", [
        { required: true, verdict: "pass" },
        { required: false, verdict: "not-applicable" },
      ]),
    ).toBe("pass");
  });
});

it("preserves provider cache, reasoning and total counts independently of Promptfoo's response cache", () => {
  expect(
    PromptfooJudge.providerUsage({
      prompt: 120,
      completion: 50,
      total: 170,
      cached: 170,
      completionDetails: { cacheReadInputTokens: 75, reasoning: 20 },
    }),
  ).toEqual({
    inputTokens: 120,
    outputTokens: 50,
    cachedInputTokens: 75,
    reasoningTokens: 20,
    providerTotalTokens: 170,
  });
  expect(
    PromptfooJudge.providerUsage({ prompt: 120, completion: 50, cached: 170 })
      .cachedInputTokens,
  ).toBeNull();
});

it("does not price uncategorized input tokens as uncached usage", () => {
  const usage = {
    ...ResourceUsage.empty(),
    inputTokens: 120,
    outputTokens: 50,
  };
  expect(
    ResourceUsage.measured(usage, {
      mode: "estimated",
      unit: "usd-micros",
      limit: 500,
      perOperation: 100,
      pricing: {
        version: "fixture",
        source: "fixture",
        inputMicrosPerMillion: 100,
        cachedInputMicrosPerMillion: 10,
        outputMicrosPerMillion: 200,
      },
    }),
  ).toBeNull();
});

it("reconciles a provider total when its token breakdown is missing or incomplete", () => {
  const budget = {
    mode: "estimated" as const,
    unit: "tokens" as const,
    limit: 500,
    perOperation: 100,
  };
  const usage = { ...ResourceUsage.empty(), providerTotalTokens: 379 };
  expect(ResourceUsage.measured(usage, budget)).toBe(379);
  expect(
    ResourceUsage.measured(
      { ...usage, inputTokens: 0, outputTokens: 63 },
      budget,
    ),
  ).toBe(379);
  expect(
    ResourceUsage.measured(
      { ...usage, inputTokens: 300, outputTokens: 80, providerTotalTokens: 0 },
      budget,
    ),
  ).toBe(380);
});
