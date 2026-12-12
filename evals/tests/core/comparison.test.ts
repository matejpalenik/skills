import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Comparison } from "../../src/feature/reporting/domain/comparison.js";
import { PairedEffects } from "../../src/feature/reporting/domain/paired-effects.js";
import { RunReport } from "../../src/feature/reporting/domain/run-report.js";
import {
  manifestSchema,
  resultSchema,
} from "../../src/feature/execution/domain/records.schema.js";
import { ResourceUsage } from "../../src/feature/execution/domain/usage.js";
import { acceptanceSchema } from "../../src/feature/experiment/domain/profile.schema.js";
import { caseId, runId } from "../../src/shared/identifiers.js";

const root = new URL("../../", import.meta.url).pathname;

it("keeps unresolved assignments in the effect bounds and exposes a zero control rate", async () => {
  const harness = await Harness.open(root);
  const { data: plan } = await harness.plan({
    controlled: true,
    overrides: {},
    selection: { dataset: "offline" },
  });
  const id = plan.cases[0]!.definition.id;
  const common = {
    case: id,
    addedDurationMs: null,
    scheduledFirst: null,
    startedFirst: null,
  };
  const effect = PairedEffects.build(
    plan,
    [
      { ...common, repetition: 1, control: false, treatment: true },
      { ...common, repetition: 2, control: true, treatment: null },
      { ...common, repetition: 3, control: null, treatment: null },
    ],
    false,
  );
  expect(effect).toMatchObject({
    planned: 3,
    complete: 1,
    unresolved: 2,
    wins: 1,
    losses: 0,
    absoluteDifference: 1,
    relativePassRate: null,
    relativeRateUnavailable: "zero-control-rate",
    missingOutcomeBounds: [-1 / 3, 2 / 3],
    decision: "inconclusive",
  });
});

it("requires the observed first arm before applying a frozen benefit and duration rule", async () => {
  const harness = await Harness.open(root);
  const { data: base } = await harness.plan({
    controlled: true,
    overrides: {},
    selection: { dataset: "offline" },
  });
  const study = {
    population: "Synthetic fixture",
    decision: "superiority" as const,
    window: { starts: "2026-01-01T00:00:00Z", ends: "2026-02-01T00:00:00Z" },
    margin: 0.1,
    maximumAddedDurationMs: 100,
    minimumFamilies: 50,
    sampleSizeBasis: "Deterministic arithmetic control",
    confidence: 0.95,
  };
  const template = base.cases[0]!;
  const cases = Array.from({ length: 60 }, (_, index) => ({
    ...template,
    definition: {
      ...template.definition,
      id: caseId.parse("harness.family-" + index),
      family: "family-" + index,
    },
  }));
  const plan = { ...base, experiment: { ...base.experiment, study }, cases };
  const rows = cases.flatMap(({ definition }) =>
    [1, 2].map((repetition) => ({
      case: definition.id,
      repetition,
      control: repetition === 2,
      treatment: true,
      addedDurationMs: repetition === 2 ? 50 : null,
      scheduledFirst: "control" as const,
      startedFirst: "control" as const,
    })),
  );
  expect(PairedEffects.build(plan, rows, true)).toMatchObject({
    decision: "meets-frozen-rule",
    planned: 120,
    wins: 60,
    conditionalAddedDurationMs: { count: 60, mean: 50 },
  });
  for (const startedFirst of ["treatment", null] as const) {
    const changed = PairedEffects.build(
      plan,
      rows.map((row) => ({ ...row, startedFirst })),
      true,
    );
    expect(changed).toMatchObject({ decision: "inconclusive", wins: 60 });
    expect(changed.limitations.join(" ")).toContain("dispatch order");
  }
});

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
