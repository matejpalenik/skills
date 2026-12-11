import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { identifier, relativePath } from "../../src/shared/identifiers.js";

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
