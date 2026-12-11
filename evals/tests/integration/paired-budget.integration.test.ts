import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Coordinator } from "../../src/feature/execution/application/coordinator.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { ScriptedAgent } from "../../src/feature/execution/infrastructure/scripted-agent.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { RecordedRun } from "../../src/feature/reporting/application/recorded-run.js";

const root = new URL("../../", import.meta.url).pathname;

it("keeps inventory's reserved counterpart and seals the other pair as budget-exhausted", async () => {
  const harness = await Harness.open(root);
  const plan = await harness.plan({
    controlled: true,
    overrides: {
      limit: { agentConcurrency: 1, maxAttempts: 4, retries: 0 },
      budget: {
        mode: "estimated",
        unit: "tokens",
        limit: 200000,
        perOperation: 25000,
      },
    },
    selection: { dataset: "offline", repetitions: 2 },
  });
  const scripted = new ScriptedAgent(new ManagedProcess());
  const calls: string[] = [];
  const usage = [176606, 94883];
  const unexpected = () =>
    Promise.reject(new Error("Unexpected external invocation"));
  const runner = new Coordinator(
    {
      inspect: harness.environment.inspect.bind(harness.environment),
      async run(request) {
        const reported = usage[calls.length];
        calls.push(request.trial.id);
        if (reported === undefined) throw new Error("Unfunded attempt started");
        const result = await scripted.run(request);
        return {
          ...result,
          usage: { ...result.usage, providerTotalTokens: reported },
        };
      },
      reconcile: unexpected,
      abandon: unexpected,
    },
    new Workspaces(harness.redactor),
    new GradingEngine({ invoke: unexpected }, { assess: unexpected }),
    harness.redactor,
  );
  const scratch = await mkdtemp(join(tmpdir(), "eeh-paired-budget-"));
  try {
    const store = await harness.store(join(scratch, "store"), true);
    const { summary } = await runner.run(plan, store, {
      live: false,
      signal: AbortSignal.timeout(10000),
    });
    const recorded = await RecordedRun.inspect(await store.get(summary.run));
    const admitted = recorded.plan.trials.filter(({ id }) =>
      calls.includes(id),
    );
    expect(admitted).toHaveLength(2);
    expect(new Set(admitted.map(({ repetition }) => repetition)).size).toBe(1);
    expect(new Set(admitted.map(({ variant }) => variant))).toEqual(
      new Set(["baseline", "treatment"]),
    );
    expect(summary).toMatchObject({
      status: "failed",
      budget: { attempts: 2, spent: 271489, reserved: 0, overshoot: 71489 },
      metrics: { planned: 4, executed: 2, passed: 2, unexecuted: 2 },
      failure: { code: "RUN_BUDGET_EXHAUSTED" },
    });
    expect(
      [...recorded.results.values()].filter(
        ({ status }) => status === "budget-exhausted",
      ),
    ).toHaveLength(2);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
