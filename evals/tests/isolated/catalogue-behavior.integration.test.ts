import { beforeAll, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import type { ResolvedCase } from "../../src/feature/experiment/domain/plan.schema.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { CaseAttemptFixture } from "../fixtures/case-attempt.fixture.js";
import { catalogueBehaviorControls } from "../fixtures/catalogue-behavior-controls.js";

const sandbox = process.env["EVAL_TEST_ISOLATION"];
const profile = Configuration.profile(
  {},
  {},
  {
    agent: {
      sandbox: sandbox === "oci" ? "oci" : "seatbelt",
      ociRuntime:
        process.env["EVAL_OCI_RUNTIME"] === "podman" ? "podman" : "docker",
      image:
        sandbox === "oci" ? (process.env["EVAL_WORKER_IMAGE"] ?? null) : null,
    },
  },
);
const runner = new ManagedProcess();
const engine = new GradingEngine(
  new IsolatedVerifier(
    new Workspaces(),
    runner,
    new OciSandbox(runner),
    new Redactor([]),
  ),
  { assess: () => Promise.reject(new Error("Unexpected paid assessment")) },
);
let cases: readonly ResolvedCase[];

beforeAll(async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  cases = (await harness.definitions()).catalogue.cases;
});

for (const control of catalogueBehaviorControls) {
  it.skipIf(
    sandbox !== "oci" &&
      (sandbox !== "seatbelt" || !control.file.endsWith(".mjs")),
  )(
    "distinguishes known behavior, a seeded defect and missing evidence for " +
      control.id,
    async () => {
      const entry = cases.find(
        ({ definition }) => definition.id === control.id,
      );
      const grader = entry?.definition.graders.find(
        ({ id }) => id === "observable-behavior",
      );
      if (!entry || grader?.kind !== "tests")
        throw new Error("Missing behavioral grader");
      const signal = AbortSignal.timeout(30000);
      const assess = (
        source?: string,
        criterion: (typeof entry.definition.graders)[number] = grader,
      ) =>
        engine.assess(
          criterion,
          {
            entry,
            attempt:
              source === undefined
                ? CaseAttemptFixture.capture(entry)
                : CaseAttemptFixture.capture(
                    entry,
                    SafeFiles.file(control.file, Buffer.from(source)),
                  ),
            profile,
            signal,
          },
          false,
        );
      const valid = await assess(control.correct);
      expect(valid.verdict, JSON.stringify(valid)).toBe("pass");
      if ("alternative" in control) {
        const alternate = await assess(control.alternative);
        expect(alternate.verdict, JSON.stringify(alternate)).toBe("pass");
      }
      const invalid = await assess(control.defective);
      expect(invalid.verdict, JSON.stringify(invalid)).toBe("fail");
      expect(await assess()).toMatchObject({
        verdict: "insufficient",
        verifier: [],
      });
      const typecheck = entry.definition.graders.find(
        ({ id }) => id === "typescript-check",
      );
      if (typecheck) {
        const wellTyped = await assess(control.correct, typecheck);
        expect(wellTyped.verdict, JSON.stringify(wellTyped)).toBe("pass");
        const illTyped = await assess(
          control.correct + '\nconst incompatible: number = "wrong";\n',
          typecheck,
        );
        expect(illTyped.verdict, JSON.stringify(illTyped)).toBe("fail");
        expect(illTyped.verifier[0]?.stdout).toContain("TS2322");
      }
    },
    40000,
  );
}

it.skipIf(sandbox !== "oci" && sandbox !== "seatbelt").each([
  ["application.basket-lifecycle", "baskets.delete(id)", "baskets.has(id)"],
  ["application.customer-state", "let total = 0;", "const totals = new Map();"],
  [
    "application.response-media-type",
    'item ? "text/plain" : "application/json"',
    '"application/json"',
  ],
] as const)(
  "independently observes the starting public application journey for %s",
  async (id, original, changed) => {
    const entry = cases.find(({ definition }) => definition.id === id);
    const source = entry?.fixture.find(({ path }) => path === "api.mjs");
    const grader = entry?.definition.graders.find(
      ({ id }) => id === "observable-behavior",
    );
    if (!entry || !source || grader?.kind !== "tests")
      throw new Error("Missing application observation");
    const signal = AbortSignal.timeout(20000);
    const assess = (replacement: typeof source) =>
      engine.assess(
        grader,
        {
          entry,
          attempt: CaseAttemptFixture.capture(entry, replacement),
          profile,
          signal,
        },
        false,
      );
    const valid = await assess(source);
    expect(valid.verdict, JSON.stringify(valid)).toBe("pass");
    let mutated = SafeFiles.bytes(source)
      .toString("utf8")
      .replace(original, changed);
    if (id === "application.customer-state") {
      mutated = mutated
        .replace(
          "total += (await request.json()).units",
          "totals.set(owner, (totals.get(owner) ?? 0) + (await request.json()).units)",
        )
        .replace(
          "{ owner, total }",
          "{ owner, total: totals.get(owner) ?? 0 }",
        );
    }
    const invalid = await assess(
      SafeFiles.file("api.mjs", Buffer.from(mutated)),
    );
    expect(invalid.verdict, JSON.stringify(invalid)).toBe("fail");
  },
  25000,
);
