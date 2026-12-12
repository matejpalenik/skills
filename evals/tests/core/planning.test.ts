import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import { ExperimentPlan } from "../../src/feature/experiment/domain/experiment-plan.js";
import { CanonicalJson } from "../../src/shared/canonical.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import {
  identifier,
  relativePath,
  trialId,
} from "../../src/shared/identifiers.js";

it("resolves defaults, repository options, profile options and invocation overrides in order", () => {
  const profile = Configuration.profile(
    { limit: { outputBytes: 500, agentConcurrency: 2 } },
    { limit: { agentConcurrency: 3 } },
    { limit: { agentConcurrency: 4 } },
  );
  expect(profile.limit.agentConcurrency).toBe(4);
  expect(profile.limit.outputBytes).toBe(500);
  expect(profile.limit.retries).toBe(1);
});

it("rejects unenforceable hard spending limits and non-isolated live profiles", () => {
  expect(() =>
    Configuration.profile(
      {},
      {},
      { budget: { mode: "strict", unit: "tokens", limit: 1 } },
    ),
  ).toThrow(/strict/i);
  expect(() =>
    Configuration.profile({}, {}, { agent: { adapter: "codex" } }),
  ).toThrow(/OCI/i);
});

it("accepts native Codex only with Seatbelt and an explicit model", () => {
  const agent = { adapter: "codex", sandbox: "seatbelt" } as const;
  expect(
    Configuration.profile({}, {}, { agent: { ...agent, model: "test-model" } })
      .agent,
  ).toMatchObject({
    ...agent,
    model: "test-model",
    image: null,
    network: "none",
  });
  expect(() => Configuration.profile({}, {}, { agent })).toThrow(/model/i);
  expect(() =>
    Configuration.profile(
      {},
      {},
      {
        agent: {
          ...agent,
          model: "test-model",
          image: "sha256:" + "a".repeat(64),
        },
      },
    ),
  ).toThrow(/image/i);
});

it("rejects negative routing on a profile that cannot run the optional formal procedure", async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  const plan = await harness.plan({
    profile: "real-macos",
    controlled: false,
    overrides: { agent: { model: "test-model" } },
    selection: { case: "composition.automatic-copy-edit" },
  });
  await expect(
    harness.environment.inspect(plan.data, false, AbortSignal.timeout(2000)),
  ).rejects.toMatchObject({ code: "TOOLCHAIN_INCOMPATIBLE" });
});

it("rejects paths with parent segments and path-like identifiers", () => {
  expect(relativePath.safeParse("app/../private").success).toBe(false);
  expect(identifier.safeParse("/private").success).toBe(false);
  expect(() => SafeFiles.resolve("/managed", "../unmanaged")).toThrow();
});

it("reconstructs matched assignment and rejects a missing pair or treatment exposure", async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  const request = {
    controlled: true,
    overrides: {},
    selection: { dataset: "offline", seed: 42, repetitions: 2 },
  };
  const { data: plan } = await harness.plan(request);
  expect(plan.ordering).toBe("matched");
  expect((await harness.plan(request)).data.trials).toEqual(plan.trials);
  const { digest, ...body } = plan;
  expect(CanonicalJson.digest(body)).toBe(digest);
  expect(() =>
    ExperimentPlan.create({ ...body, trials: plan.trials.slice(0, 2) }),
  ).toThrow(expect.objectContaining({ code: "MATCHED_ASSIGNMENT_MISMATCH" }));
  const lost = plan.trials.map((trial) => {
    if (trial.variant !== "treatment") return trial;
    const { id, ordinal, ...original } = trial;
    const altered = {
      ...original,
      skillDigests: [],
      routing: "disabled" as const,
    };
    const newId = trialId.parse(CanonicalJson.digest(altered));
    expect(newId).not.toBe(id);
    return { ...altered, ordinal, id: newId };
  });
  expect(() => ExperimentPlan.create({ ...body, trials: lost })).toThrow(
    expect.objectContaining({ code: "INVALID_TRIAL_EXPOSURE" }),
  );
});
