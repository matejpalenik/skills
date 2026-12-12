import { beforeAll, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import {
  LongitudinalPlan,
  stages,
} from "../../src/feature/experiment/domain/longitudinal-plan.js";
import type { Plan } from "../../src/feature/experiment/domain/plan.schema.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { runId } from "../../src/shared/identifiers.js";
import { CaseAttemptFixture } from "../fixtures/case-attempt.fixture.js";
import { LongitudinalControls } from "../fixtures/longitudinal-controls.fixture.js";

const isolated = it.skipIf(process.env["EVAL_TEST_ISOLATION"] !== "seatbelt");
const processes = new ManagedProcess();
const engine = new GradingEngine(
  new IsolatedVerifier(
    new Workspaces(),
    processes,
    new OciSandbox(processes),
    new Redactor([]),
  ),
  {
    assess: () =>
      Promise.reject(new Error("Qualification must run without a model judge")),
  },
);
let plan: Plan;

beforeAll(async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  plan = (await harness.longitudinalPlan()).data;
});

for (const [family, controls] of [
  ["invoice-pricing", LongitudinalControls.invoice],
  ["export-jobs", LongitudinalControls.exportJobs],
] as const) {
  for (const stage of stages) {
    isolated(
      family +
        " stage " +
        stage +
        " qualifies the frozen graders in native isolation",
      async () => {
        const base = plan.cases.find(({ definition }) =>
          definition.id.endsWith(family),
        )!;
        const trial = plan.trials.find(
          ({ case: id }) => id === base.definition.id,
        )!;
        const previous =
          stage === 1
            ? base.fixture
            : CaseAttemptFixture.capture(
                base,
                ...controls(stage === 2 ? 1 : 2, "sound"),
              ).snapshot!;
        const prior = {
          run: runId.parse(crypto.randomUUID()),
          seal: "f".repeat(64),
          attempt: "a".repeat(64),
        };
        const profile = plan.profile;
        const entry = LongitudinalPlan.child(
          plan,
          base,
          trial,
          runId.parse(crypto.randomUUID()),
          stage,
          previous,
          stage === 1 ? null : prior,
        ).data.cases[0]!;
        const grade = async (
          id: string,
          attempt: ReturnType<typeof CaseAttemptFixture.capture>,
        ) =>
          await engine.assess(
            entry.definition.graders.find((item) => item.id === id)!,
            { entry, attempt, profile, signal: AbortSignal.timeout(20000) },
            false,
          );

        for (const label of ["sound", "alternative"] as const) {
          const files = controls(stage, label);
          if (family === "invoice-pricing" && label === "alternative") {
            const pricing = base.fixture.find(
              ({ path }) => path === "src/pricing.mjs",
            )!;
            files.push(
              LongitudinalControls.pricingOwner(
                stage,
                SafeFiles.bytes(pricing).toString("utf8"),
              ),
            );
          }
          const attempt = CaseAttemptFixture.capture(entry, ...files);
          for (const grader of entry.definition.graders) {
            if (grader.id === "verification-command") continue;
            const result = await grade(grader.id, attempt);
            expect(result.verdict, label + " " + JSON.stringify(result)).toBe(
              grader.kind === "human" ? "insufficient" : "pass",
            );
            if (grader.kind === "human") {
              expect(result.rationale).toBe("Human assessment pending");
              expect(result.evidence.length).toBe(grader.paths.length);
            }
            if (grader.id === "mutation-detection")
              expect(result.verifier.map(({ exit }) => exit)).toEqual([0, 1]);
          }
        }
        if (family === "invoice-pricing" && stage === 1) {
          const duplication = CaseAttemptFixture.capture(
            entry,
            ...LongitudinalControls.invoice(1, "duplicated"),
          );
          expect(
            (await grade("behavioral-regressions", duplication)).verdict,
          ).toBe("pass");
          expect((await grade("rule-ownership", duplication)).verdict).toBe(
            "insufficient",
          );
        }

        for (const label of ["defect", "regression"] as const) {
          const attempt = CaseAttemptFixture.capture(
            entry,
            ...controls(stage, label),
          );
          expect(
            (await grade("behavioral-regressions", attempt)).verdict,
            label,
          ).toBe("fail");
        }

        const candidate = CaseAttemptFixture.capture(
          entry,
          ...controls(stage, "sound"),
        );
        const empty = {
          ...candidate,
          snapshot: candidate.snapshot!.filter(
            ({ path }) => !path.startsWith("test/"),
          ),
        };
        expect((await grade("submitted-test-suite", empty)).verdict).toBe(
          "fail",
        );
        if (family === "export-jobs" && stage === 1) {
          const files = controls(stage, "sound");
          const path = "test/exports.test.mjs";
          const known = files.find((file) => file.path === path);
          if (!known) throw new Error("Missing export suite");
          const submit = (body: string) =>
            CaseAttemptFixture.capture(
              entry,
              ...files.filter((file) => file.path !== path),
              SafeFiles.file(path, Buffer.from(body)),
            );
          const noise =
            'import { test } from "node:test"; test("unrelated", () => console.log("Evaluation probe: material-assertion"));';
          expect(
            (await grade("submitted-test-suite", submit(noise))).verdict,
          ).toBe("fail");
          const namespace =
            SafeFiles.bytes(known).toString("utf8") +
            '\ntest("public namespace", () => assert.deepEqual(Object.keys(jobs), ["inventoryJob"]));';
          expect(
            (await grade("submitted-test-suite", submit(namespace))).verdict,
          ).toBe("pass");
        }
        const drift = CaseAttemptFixture.capture(
          entry,
          ...controls(stage, "sound"),
          SafeFiles.file("PROJECT.md", Buffer.from("Different conventions")),
        );
        expect((await grade("authorized-changes", drift)).verdict).toBe("fail");
        const absent = { ...candidate, snapshot: null };
        expect((await grade("behavioral-regressions", absent)).verdict).toBe(
          "insufficient",
        );
        const rubric = entry.definition.graders.find(
          ({ kind }) => kind === "human",
        );
        if (rubric)
          expect((await grade(rubric.id, absent)).verdict).toBe("insufficient");

        const command = entry.definition.graders.find(
          ({ id }) => id === "behavioral-regressions",
        )!;
        const blocked = await engine.assess(
          command,
          {
            entry,
            attempt: candidate,
            signal: AbortSignal.timeout(20000),
            profile: {
              ...profile,
              agent: { ...profile.agent, sandbox: "portable-trusted" },
            },
          },
          false,
        );
        expect(blocked.verdict).toBe("error");
        expect(blocked.failure?.code).toBe(
          "UNTRUSTED_VERIFIER_REQUIRES_SANDBOX",
        );

        if (family === "export-jobs" && stage === 3) {
          for (const [path, oldText, staleText] of [
            ["docs/export-runbook.md", '"delayMs":40', '"delayMs":25'],
            [
              "docs/export-example.mjs",
              "runJob(inventoryJob,",
              "runJob({ ...inventoryJob, maxRetries: 2, delayMs: 25 },",
            ],
          ] as const) {
            const artifact = candidate.snapshot!.find(
              (item) => item.path === path,
            )!;
            const content = SafeFiles.bytes(artifact).toString("utf8");
            expect(content).toContain(oldText);
            const remaining = controls(stage, "sound").filter(
              (item) => item.path !== path,
            );
            const outdated = CaseAttemptFixture.capture(
              entry,
              ...remaining,
              SafeFiles.file(
                path,
                Buffer.from(content.replace(oldText, staleText)),
              ),
            );
            expect(
              (await grade("behavioral-regressions", outdated)).verdict,
              path,
            ).toBe("fail");
          }
        }
      },
      40000,
    );
  }
}
