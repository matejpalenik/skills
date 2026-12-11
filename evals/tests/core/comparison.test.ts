import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Comparison } from "../../src/feature/reporting/domain/comparison.js";
import { RunReport } from "../../src/feature/reporting/domain/run-report.js";
import {
  manifestSchema,
  resultSchema,
} from "../../src/feature/execution/domain/records.schema.js";
import { ResourceUsage } from "../../src/feature/execution/domain/usage.js";
import { acceptanceSchema } from "../../src/feature/experiment/domain/profile.schema.js";
import { runId } from "../../src/shared/identifiers.js";

const root = new URL("../../", import.meta.url).pathname;

it("rejects a same-run live comparison when the selected variants used different models or reasoning", async () => {
  const harness = await Harness.open(root);
  const { data: plan } = await harness.plan({
    controlled: true,
    overrides: {},
    selection: { dataset: "offline" },
  });
  const id = crypto.randomUUID();
  const attemptsByTrial = new Map(
    plan.trials.map((trial) => [
      trial.id,
      [
        {
          value: {
            agent: {
              effectiveModel:
                trial.variant === "baseline" ? "model-a" : "model-b",
              effectiveReasoning: trial.variant === "baseline" ? "low" : "high",
            },
          },
        },
      ],
    ]),
  );
  const results = new Map(
    plan.trials.map((trial) => [
      trial.id,
      resultSchema.parse({
        schemaVersion: 1,
        run: id,
        trial: trial.id,
        status: "succeeded",
        verdict: "pass",
        attemptDigests: ["a".repeat(64)],
        grades: [],
        failure: null,
        ageMs: 1,
        usage: ResourceUsage.empty(),
        gradeUsage: ResourceUsage.empty(),
        evidenceComplete: true,
      }),
    ]),
  );
  const manifest = manifestSchema.parse({
    schemaVersion: 1,
    run: id,
    plan: plan.digest,
    profile: "sample-live",
    classification: "live",
    visibility: "local",
    status: "completed",
    sourceRun: null,
    differences: [],
    created: new Date().toISOString(),
    started: null,
    ended: null,
    failure: null,
    integrity: null,
    environment: {
      platform: "linux",
      arch: "arm64",
      node: "26",
      harness: "1",
      revision: null,
      implementation: "a".repeat(64),
      sandbox: "oci",
      tools: {},
      adapterVersion: "1",
      fixtureIsolation: "oci",
      bundledSkills: "none",
      requestedModel: "model-a",
      requestedReasoning: "low",
    },
  });
  const evidence = { plan, manifest, results, attemptsByTrial };
  expect(() =>
    Comparison.evaluate({
      baseline: evidence,
      candidate: evidence,
      baselineVariant: "baseline",
      candidateVariant: "treatment",
      descriptive: false,
    }),
  ).toThrow(/observed model or reasoning/i);
});

it("requires conclusive evidence even when a policy only restricts mandatory failures", async () => {
  const { data: plan } = await (
    await Harness.open(root)
  ).plan({
    controlled: false,
    overrides: {},
    selection: { dataset: "offline" },
  });
  const observations = plan.trials.map((trial) => ({
    trial,
    result: resultSchema.parse({
      schemaVersion: 1,
      run: crypto.randomUUID(),
      trial: trial.id,
      status: "timeout",
      verdict: "not-evaluated",
      attemptDigests: ["a".repeat(64)],
      grades: [],
      failure: null,
      ageMs: 1,
      usage: ResourceUsage.empty(),
      gradeUsage: ResourceUsage.empty(),
      evidenceComplete: false,
    }),
  }));
  const policy = acceptanceSchema.parse({
    id: "mandatory-only",
    maxMandatoryFailures: 0,
  });
  expect(
    RunReport.acceptance(
      policy,
      RunReport.metrics(observations),
      observations,
      plan,
      true,
    ).verdict,
  ).toBe("inconclusive");
});

it("keeps a withheld snapshot visible alongside an independent engineering failure", async () => {
  const { data: plan } = await (
    await Harness.open(root)
  ).plan({
    controlled: false,
    overrides: {},
    selection: { dataset: "offline" },
  });
  const [trial] = plan.trials;
  if (!trial) throw new Error("Missing test fixture");
  const result = resultSchema.parse({
    schemaVersion: 1,
    run: crypto.randomUUID(),
    trial: trial.id,
    status: "succeeded",
    verdict: "fail",
    attemptDigests: ["a".repeat(64)],
    grades: [],
    failure: {
      category: "engineering",
      code: "MANDATORY_CRITERION_FAILED",
      message: "A required trace check failed",
      retryable: false,
    },
    ageMs: 1,
    usage: ResourceUsage.empty(),
    gradeUsage: ResourceUsage.empty(),
    evidenceComplete: false,
    evidenceWithheld: true,
  });
  expect(RunReport.metrics([{ trial, result }])).toMatchObject({
    failed: 1,
    infrastructure: 0,
    evidenceWithheld: 1,
  });
});

it.each([1, 2])(
  "excludes credential-pattern withholding from engineering effects with %i repetitions",
  async (repetitions) => {
    const harness = await Harness.open(root);
    const { data: plan } = await harness.plan({
      controlled: true,
      overrides: {},
      selection: { dataset: "offline", repetitions },
    });
    const [entry] = plan.cases;
    if (!entry) throw new Error("Missing test fixture");
    const run = runId.parse(crypto.randomUUID());
    const workspaces = new Workspaces(new Redactor([]));
    const workspace = await workspaces.create(
      entry,
      [],
      "synthetic-redaction",
      run,
    );
    try {
      await expect(
        workspaces.capture(workspace, 1_000_000),
      ).resolves.toBeDefined();
      await writeFile(
        join(workspace.project, "local-test.json"),
        '{"authorization":"synthetic-test-marker"}',
      );
      await expect(
        workspaces.capture(workspace, 1_000_000),
      ).rejects.toMatchObject({
        category: "evidence",
        code: "SENSITIVE_SNAPSHOT",
      });
    } finally {
      await workspaces.discard(workspace.root);
    }
    const results = new Map(
      plan.trials.map((trial) => {
        const withheld = trial.variant === "baseline" && trial.repetition === 1;
        return [
          trial.id,
          resultSchema.parse({
            schemaVersion: 1,
            run,
            trial: trial.id,
            status: "succeeded",
            verdict: withheld ? "indeterminate" : "pass",
            attemptDigests: ["a".repeat(64)],
            grades: [],
            failure: withheld
              ? {
                  category: "evidence",
                  code: "SENSITIVE_SNAPSHOT",
                  message: "Workspace snapshot withheld",
                  retryable: false,
                }
              : null,
            ageMs: 1,
            usage: ResourceUsage.empty(),
            gradeUsage: ResourceUsage.empty(),
            evidenceComplete: !withheld,
          }),
        ];
      }),
    );
    const manifest = manifestSchema.parse({
      schemaVersion: 1,
      run,
      plan: plan.digest,
      profile: "offline",
      classification: "scripted",
      visibility: "local",
      status: "completed",
      sourceRun: null,
      differences: [],
      created: new Date().toISOString(),
      started: null,
      ended: null,
      failure: null,
      integrity: null,
      environment: {
        platform: "darwin",
        arch: "arm64",
        node: "26",
        harness: "1",
        revision: null,
        implementation: "a".repeat(64),
        sandbox: "portable-trusted",
        tools: {},
        adapterVersion: "1",
        fixtureIsolation: "trusted-scripted",
        bundledSkills: "none",
        requestedModel: null,
        requestedReasoning: null,
      },
    });
    const evidence = { plan, manifest, results, attemptsByTrial: new Map() };
    const comparison = Comparison.evaluate({
      baseline: evidence,
      candidate: evidence,
      baselineVariant: "baseline",
      candidateVariant: "treatment",
      descriptive: false,
    });
    expect(comparison.baseline.metrics).toMatchObject({
      evidenceWithheld: 1,
      failed: 0,
      infrastructure: 0,
    });
    expect(comparison.pairedCases[0]).toMatchObject({
      plannedDifference: null,
      completePairs: repetitions - 1,
      incompletePairs: 1,
    });
    expect(comparison.meanPairedDifference).toBe(repetitions === 1 ? null : 0);
    expect(comparison.acceptance.verdict).toBe("inconclusive");
  },
);
