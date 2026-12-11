import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { RecordedRun } from "../../src/feature/reporting/application/recorded-run.js";
import type { RunStore } from "../../src/feature/evidence/application/artifacts.port.js";

it("seals only durable observations when result publication fails, then ignores ambient outcomes", async () => {
  const root = await mkdtemp(join(tmpdir(), "eeh-publication-test-"));
  try {
    const harness = await Harness.open(
      new URL("../../", import.meta.url).pathname,
    );
    const plan = await harness.plan({
      controlled: false,
      overrides: {},
      selection: { dataset: "offline" },
    });
    const store = await harness.store(join(root, "store"), true);
    const failing: RunStore = {
      create: async (...args) => {
        const artifacts = await store.create(...args);
        const write = artifacts.write.bind(artifacts);
        vi.spyOn(artifacts, "write").mockImplementation(
          async (path, value, mutable) => {
            if (path.endsWith("/result.json"))
              throw new Error("Injected publication failure");
            return await write(path, value, mutable);
          },
        );
        return artifacts;
      },
    };
    const { summary } = await harness.coordinator.run(plan, failing, {
      live: false,
      signal: new AbortController().signal,
    });
    expect(summary.status).toBe("failed");
    expect(summary.metrics).toMatchObject({ passed: 0, attempts: 1 });
    const trial = plan.data.trials[0];
    if (!trial) throw new Error("Missing trial");
    const artifacts = await store.get(summary.run);
    const sealed = await RecordedRun.inspect(artifacts);
    const result = sealed.results.get(trial.id);
    expect(result).toMatchObject({
      status: "interrupted",
      verdict: "not-evaluated",
    });
    await artifacts.write("trials/" + trial.id + "/result.json", {
      ...result,
      status: "succeeded",
      verdict: "pass",
    });
    expect(
      (await RecordedRun.inspect(artifacts)).results.get(trial.id),
    ).toEqual(result);
    const manifest = await artifacts.manifest();
    await expect(
      harness.coordinator.resume(artifacts, {
        live: false,
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ code: "RESUME_UNSEALED_EVIDENCE" });
    expect(await artifacts.manifest()).toEqual(manifest);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
