import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { CanonicalJson } from "../../src/shared/canonical.js";
import { caseSchema } from "../../src/feature/catalogue/domain/case.schema.js";
import { FeedbackFile } from "../../src/feature/catalogue/infrastructure/feedback-file.js";
import { Harness } from "../../src/bootstrap/harness.js";
import { ExperimentPlan } from "../../src/feature/experiment/domain/experiment-plan.js";
import { RecordedRun } from "../../src/feature/reporting/application/recorded-run.js";
import { trialId } from "../../src/shared/identifiers.js";

const example = new URL(
  "../../../skills/engineering-feedback/examples/feedback-example.yaml",
  import.meta.url,
);
const original = new URL(
  "../../cases/general/shipping-threshold/case.json",
  import.meta.url,
);

it("validates the canonical feedback example and identifies the submitted bytes", async () => {
  const raw = await readFile(example);
  const record = await FeedbackFile.load(example.pathname);
  expect(record.observation).toMatchObject({
    id: "ef-20261209-001",
    schema_version: 1,
    status: "pending-review",
    capture_mode: "opt-in",
    observed: { basis: "direct-observation" },
    skills: [
      {
        name: "typescript-engineering-standards",
        exposure: "instructions-accessed",
      },
    ],
    assessment: { cause_status: "unknown" },
  });
  expect(record.observation.intervention?.description).toContain("transaction");
  expect(record.observation.skills?.[0]?.revision).toBeUndefined();
  expect(record.contentDigest).toBe(CanonicalJson.hash(raw));
});

it("rejects ambiguous YAML and unsupported or incomplete assessments without reading references", async () => {
  const root = await mkdtemp(join(tmpdir(), "eeh-feedback-test-"));
  const raw = await readFile(example, "utf8");
  const path = join(root, "feedback.yaml");
  try {
    const withReferences =
      raw +
      '\nevidence: ["missing-local-record", "https://example.invalid/evidence"]\n';
    await writeFile(path, withReferences);
    const loaded = await FeedbackFile.load(path);
    expect(loaded.observation.evidence).toEqual([
      "missing-local-record",
      "https://example.invalid/evidence",
    ]);
    for (const invalid of [
      raw.replace("schema_version: 1", "schema_version: 2"),
      raw.replace("cause_status: unknown", "cause_status: established"),
      raw.replace("capture_mode: opt-in", "capture_mode: inferred"),
      raw + "\nstatus: approved-for-repository\n",
      raw + "\n---\nsecond: document\n",
      raw.replace("area: unknown", "area: !unsupported unknown"),
    ]) {
      await writeFile(path, invalid);
      await expect(FeedbackFile.load(path)).rejects.toMatchObject({
        code: "FEEDBACK_INVALID",
      });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("accepts existing manually authored cases and records only structured feedback provenance", async () => {
  const candidate: unknown = JSON.parse(await readFile(original, "utf8"));
  const existing = caseSchema.parse(candidate);
  expect(typeof existing.provenance).toBe("string");
  const provenance = {
    origin: "engineering-feedback",
    observations: [
      {
        id: "ef-20261209-001",
        schemaVersion: 1,
        contentDigest: "a".repeat(64),
        skills: ["general-engineering-standards"],
      },
    ],
  };
  expect(caseSchema.parse({ ...existing, provenance }).provenance).toEqual(
    provenance,
  );
  expect(
    caseSchema.safeParse({
      ...existing,
      provenance: {
        ...provenance,
        observations: [...provenance.observations, ...provenance.observations],
      },
    }).success,
  ).toBe(false);
  expect(
    caseSchema.safeParse({
      ...existing,
      provenance: {
        ...provenance,
        observations: [
          {
            ...provenance.observations[0],
            sourcePath: "/private/feedback.yaml",
          },
        ],
      },
    }).success,
  ).toBe(false);
});

it("preserves the feedback link in sealed results and reports with a fresh agent-visible task", async () => {
  const root = await mkdtemp(join(tmpdir(), "eeh-feedback-run-"));
  try {
    const harness = await Harness.open(
      new URL("../../", import.meta.url).pathname,
    );
    const file = join(root, "submitted.yaml");
    const sensitiveText = "SYNTHETIC-EVALUATOR-ONLY-CONTENT";
    await writeFile(
      file,
      (await readFile(example, "utf8")) +
        "\nreferences: [" +
        sensitiveText +
        "]\n",
    );
    const validated = await harness.validateFeedback(file);
    await rm(file);
    const base = await harness.plan({
      controlled: false,
      overrides: {},
      selection: { dataset: "offline" },
    });
    const { digest: originalPlanDigest, ...body } = base.data;
    const first = body.cases[0];
    if (!first) throw new Error("Missing fixture");
    const { digest: originalCaseDigest, ...caseBody } = first;
    const definition = caseSchema.parse({
      ...first.definition,
      version: first.definition.version + 1,
      provenance: {
        origin: "engineering-feedback",
        observations: [validated.observation],
      },
    });
    const evaluated = { ...caseBody, definition };
    const caseDigest = CanonicalJson.digest(evaluated);
    expect(caseDigest).not.toBe(originalCaseDigest);
    const plan = ExperimentPlan.create({
      ...body,
      cases: [{ ...evaluated, digest: caseDigest }],
      trials: body.trials.map(({ id: originalTrialId, ordinal, ...trial }) => {
        const identity = { ...trial, caseDigest };
        const id = trialId.parse(CanonicalJson.digest(identity));
        expect(id).not.toBe(originalTrialId);
        return { ...identity, ordinal, id };
      }),
    });
    expect(plan.data.digest).not.toBe(originalPlanDigest);
    const store = await harness.store(join(root, "store"), true);
    const { summary } = await harness.coordinator.run(plan, store, {
      live: false,
      signal: new AbortController().signal,
    });
    const stored = await RecordedRun.inspect(await store.get(summary.run));
    const trial = plan.data.trials[0];
    if (!trial) throw new Error("Missing planned trial");
    expect(summary.cases[0]?.provenance).toEqual(definition.provenance);
    expect(stored.results.get(trial.id)?.provenance).toEqual(
      definition.provenance,
    );
    const attempt = stored.attemptsByTrial.get(trial.id)?.[0]?.value;
    expect(attempt?.prompt).toContain(first.task);
    expect(JSON.stringify(attempt)).not.toContain(validated.observation.id);
    expect(JSON.stringify(stored.plan)).not.toContain(sensitiveText);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
