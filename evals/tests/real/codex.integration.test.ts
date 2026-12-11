import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { z } from "zod";
import { Harness } from "../../src/bootstrap/harness.js";
import { RecordedRun } from "../../src/feature/reporting/application/recorded-run.js";

const enabled = process.env["EVAL_RUN_REAL"] === "1";

it.skipIf(!enabled)(
  "executes two real Codex trials, verifies the baseline exposure and grades the captured output",
  async () => {
    const cwd = new URL("../../", import.meta.url).pathname.replace(/\/$/, "");
    const harness = await Harness.open(cwd);
    const model = z.string().min(1).parse(process.env["EVAL_MODEL"]);
    const image = z.string().min(1).parse(process.env["EVAL_WORKER_IMAGE"]);
    const judge = process.env["EVAL_JUDGE_MODEL"];
    const plan = await harness.plan({
      profile: "real",
      controlled: true,
      overrides: {
        agent: {
          model,
          image,
          ociRuntime:
            process.env["EVAL_OCI_RUNTIME"] === "podman" ? "podman" : "docker",
        },
        limit: { maxAttempts: 2, maxTrials: 2, retries: 0, agentMs: 420000 },
        ...(judge ? { judge: { mode: "promptfoo", model: judge } } : {}),
      },
      selection: {
        dataset: "development",
        case: "general.shipping-threshold",
        repetitions: 1,
      },
    });
    const root = await mkdtemp(join(tmpdir(), "eeh-live-smoke-"));
    const store = await harness.store(join(root, "store"), true);
    const result = await harness.coordinator.run(plan, store, {
      live: true,
      signal: AbortSignal.timeout(900000),
    });
    process.stdout.write("Live smoke evidence " + result.path + "\n");
    expect(result.summary.classification).toBe("live");
    expect(result.summary.metrics).toMatchObject({ planned: 2, executed: 2 });
    const artifacts = await store.get(result.summary.run);
    const verified = await RecordedRun.inspect(artifacts);
    expect(verified.manifest.integrity).toMatch(/^[a-f0-9]{64}$/);
    for (const trial of verified.plan.trials) {
      const attempts = await artifacts.attempts(trial);
      expect(attempts).toHaveLength(1);
      const attempt = attempts[0]?.value;
      expect(attempt?.agent.adapter).toBe("codex");
      expect(attempt?.agent.session).toBeTruthy();
      expect(attempt?.agent.traceComplete).toBe(true);
      expect(attempt?.agent.usage.inputTokens).not.toBeNull();
      const available = attempt?.agent.events.find(
        (event) => event.providerType === "harness.skills",
      )?.details["available"];
      expect(available).toEqual(
        trial.variant === "baseline" ? [] : ["general-engineering-standards"],
      );
      const observation = verified.results.get(trial.id);
      expect(
        observation?.grades.some((grade) => grade.verifier.length > 0),
      ).toBe(true);
      if (judge) {
        const judgment = observation?.grades.find(
          ({ id }) => id === "engineering-judgment",
        );
        expect(judgment?.judge?.requested).toBe(judge);
        expect(judgment?.failure).toBeNull();
        expect(["pass", "fail"]).toContain(judgment?.verdict);
      }
    }
  },
  920000,
);
