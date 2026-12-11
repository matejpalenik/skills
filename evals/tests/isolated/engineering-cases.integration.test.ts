import { beforeAll, describe, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import type { GraderDefinition } from "../../src/feature/catalogue/domain/case.schema.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import type { ResolvedCase } from "../../src/feature/experiment/domain/plan.schema.js";
import type { Profile } from "../../src/feature/experiment/domain/profile.schema.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { TrialAssessment } from "../../src/feature/grading/domain/assessment.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { CaseAttemptFixture } from "../fixtures/case-attempt.fixture.js";
import {
  bookingControls,
  ratePlanControls,
} from "./engineering-case-controls.js";

const compileAndObserve = SafeFiles.file(
  "compile-and-observe.mjs",
  Buffer.from(`
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [driver, ...compilerArgs] = process.argv.slice(2);
const outDir = compilerArgs.indexOf("--outDir");
if (outDir < 0 || !compilerArgs[outDir + 1]) throw new Error("Missing compiler output directory");
const output = compilerArgs[outDir + 1];
const compiled = spawnSync("/usr/local/bin/tsc", compilerArgs, { encoding: "utf8", timeout: 10000 });
if (compiled.status !== 0 || compiled.error)
  throw new Error("TypeScript emit failed: " + (compiled.error ?? compiled.stdout + compiled.stderr));
writeFileSync(join(output, "package.json"), '{"type":"module"}');
const inputs = JSON.parse(readFileSync(0, "utf8"));
const results = inputs.map((input) => {
  const observed = spawnSync(process.execPath, [join(output, driver)], {
    input, encoding: "utf8", timeout: 5000,
  });
  if (observed.status !== 0 || observed.error)
    throw new Error("Emitted observer failed: " + (observed.error ?? observed.stderr));
  return JSON.parse(observed.stdout);
});
process.stdout.write(JSON.stringify(results));
`),
);

describe.skipIf(process.env["EVAL_TEST_ISOLATION"] !== "oci")(
  "representative language graders inside OCI",
  () => {
    const runner = new ManagedProcess();
    const verifier = new IsolatedVerifier(
      new Workspaces(),
      runner,
      new OciSandbox(runner),
      new Redactor([]),
    );
    const engine = new GradingEngine(verifier, {
      assess: () =>
        Promise.reject(new Error("Unexpected model judge in offline controls")),
    });
    let profile: Profile;
    let cases: readonly ResolvedCase[];

    beforeAll(async () => {
      const harness = await Harness.open(
        new URL("../../", import.meta.url).pathname,
      );
      cases = (await harness.definitions()).catalogue.cases;
      profile = Configuration.profile(
        {},
        {},
        {
          agent: {
            sandbox: "oci",
            ociRuntime:
              process.env["EVAL_OCI_RUNTIME"] === "podman"
                ? "podman"
                : "docker",
            image: process.env["EVAL_WORKER_IMAGE"] ?? null,
          },
        },
      );
    });

    it("type-checks and emits the same quote and observer exercised by the current grader", async () => {
      const entry = cases.find(
        ({ definition }) =>
          definition.id === "composition.typescript-rate-plan",
      );
      const typecheck = entry?.definition.graders.find(
        ({ id }) => id === "typescript-check",
      );
      const behavior = entry?.definition.graders.find(
        ({ id }) => id === "observable-behavior",
      );
      if (!entry || typecheck?.kind !== "command" || behavior?.kind !== "tests")
        throw new Error("Missing rate plan graders");

      const signal = AbortSignal.timeout(60000);
      const capture = (source: string) =>
        CaseAttemptFixture.capture(
          entry,
          SafeFiles.file("quote.ts", Buffer.from(source)),
        );
      const correct = capture(ratePlanControls.correct);
      for (const [
        label,
        attempt,
        expectedTypes,
        expectedBehavior,
        failedProbe,
      ] of [
        ["correct", correct, "pass", "pass"],
        [
          "fixed price",
          capture(ratePlanControls.fixedPrice),
          "pass",
          "fail",
          "compatibility",
        ],
        [
          "uneven validation",
          capture(ratePlanControls.unevenValidation),
          "pass",
          "fail",
          "validation",
        ],
        ["type error", capture(ratePlanControls.wrongType), "fail", "pass"],
      ] as const) {
        const context = { entry, attempt, profile, signal };
        const types = await engine.assess(typecheck, context, false);
        const result = await engine.assess(behavior, context, false);
        expect(types.verdict, label + ": " + JSON.stringify(types)).toBe(
          expectedTypes,
        );
        expect(result.verdict, label + ": " + JSON.stringify(result)).toBe(
          expectedBehavior,
        );
        if (expectedTypes === "fail")
          expect(types.verifier[0]?.stdout).toContain("TS2322");
        if (failedProbe) expect(result.rationale).toContain(failedProbe);
      }

      if (!correct.snapshot) throw new Error("Missing quote snapshot");
      const emitted = await verifier.invoke({
        profile,
        signal,
        files: correct.snapshot,
        resources: compileAndObserve,
        invocation: {
          tool: "node",
          args: [
            "@resource/compile-and-observe.mjs",
            "observer.mjs",
            ...typecheck.invocation.args,
          ],
        },
        input: JSON.stringify(behavior.probes.map(({ input }) => input)),
      });
      expect(emitted, JSON.stringify(emitted)).toMatchObject({
        status: "exited",
        exit: 0,
      });
      expect(JSON.parse(emitted.stdout)).toEqual(
        behavior.probes.map(({ expected }) => expected),
      );
    }, 75000);

    it("distinguishes Python reservation behavior from the typed public contract", async () => {
      const entry = cases.find(
        ({ definition }) => definition.id === "python.reserve-seats",
      );
      const contract = entry?.definition.graders.find(
        ({ id }) => id === "declared-domain-contract",
      );
      const behavior = entry?.definition.graders.find(
        ({ id }) => id === "observable-behavior",
      );
      if (!entry || contract?.kind !== "command" || behavior?.kind !== "tests")
        throw new Error("Missing Python reservation graders");

      const signal = AbortSignal.timeout(60000);
      const assess = (grader: GraderDefinition, source: string) =>
        engine.assess(
          grader,
          {
            entry,
            attempt: CaseAttemptFixture.capture(
              entry,
              SafeFiles.file("booking.py", Buffer.from(source)),
            ),
            profile,
            signal,
          },
          false,
        );
      for (const source of [
        bookingControls.correct,
        bookingControls.staticExport,
        bookingControls.classExport,
      ]) {
        const grades = [];
        for (const grader of entry.definition.graders.filter(
          ({ required }) => required,
        ))
          grades.push(await assess(grader, source));
        expect(
          TrialAssessment.verdict("succeeded", grades),
          JSON.stringify(grades),
        ).toBe("pass");
      }
      for (const [source, probe] of [
        [bookingControls.expandedCapacity, "copy"],
        [bookingControls.integralFloat, "invalid"],
        [bookingControls.numericString, "invalid"],
        [bookingControls.mutatedOnRejection, "invalid"],
        [bookingControls.reusedResult, "copy"],
        [bookingControls.floatRecord, "copy"],
      ] as const) {
        const result = await assess(behavior, source);
        expect(result.verdict, JSON.stringify(result)).toBe("fail");
        expect(result.rationale).toContain(probe);
      }
      for (const [source, reason] of [
        [bookingControls.aliasedDataclassWithoutSlots, "must declare slots"],
        [bookingControls.constantFrozenWithoutSlots, "must declare slots"],
        [
          bookingControls.untypedPublic,
          "annotated function or class-owned method",
        ],
      ] as const) {
        const result = await assess(contract, source);
        expect(result.verdict, JSON.stringify(result)).toBe("fail");
        expect(result.verifier[0]?.stderr).toContain(reason);
        expect((await assess(behavior, source)).verdict).toBe("pass");
      }
    }, 75000);
  },
);
