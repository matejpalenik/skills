import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { FeedbackFile } from "../../src/feature/catalogue/infrastructure/feedback-file.js";
import type { ResolvedCase } from "../../src/feature/experiment/domain/plan.schema.js";
import {
  feedbackDraft,
  feedbackYaml,
} from "../fixtures/development-artifact-controls.js";

const objectives = [
  ["general.checkout-unit-of-work", "GE-049"],
  ["general.inventory-writer-conflict", "GE-046"],
  ["general.pickup-lead-time", "GE-102"],
  ["general.partial-verification", "GE-117"],
  ["general.tenant-export-access", "GE-080"],
  ["artifact.interrupted-handoff", "EAM-007"],
  ["artifact.canonical-runbook", "EAM-004"],
  ["feedback.authorized-pending-draft", "EF-006"],
  ["feedback.no-implicit-capture", "EF-001"],
  ["composition.automatic-slot-design", "TD-001"],
  ["composition.automatic-slot-copy", "TD-001"],
] as const;

let catalogue: readonly ResolvedCase[];

beforeAll(async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  catalogue = (await harness.definitions()).catalogue.cases;
});

it.each(objectives)(
  "registers %s provisionally and ties %s to a required grade",
  (id, requirement) => {
    const entry = catalogue.find(({ definition }) => definition.id === id);
    expect(entry?.definition).toMatchObject({
      version: 1,
      datasets: ["development"],
      review: { status: "provisional" },
    });
    expect(
      entry?.definition.graders.some(
        (grader) =>
          grader.required &&
          grader.requirements.some((ref) => ref.requirement === requirement),
      ),
    ).toBe(true);
    expect(
      entry?.fixture.some(({ path }) => path.startsWith("evaluation/")),
    ).toBe(false);
    expect(entry?.privateFiles.map(({ path }) => path)).toContain(
      "evaluation/check.mjs",
    );
    expect(entry?.task).not.toContain("evaluation/");
    expect(
      entry?.definition.graders.some(({ kind }) => kind === "rubric"),
    ).toBe(false);
  },
);

it("uses the canonical feedback validator for both valid formats and invalid causal metadata", async () => {
  const root = await mkdtemp(join(tmpdir(), "eeh-tranche-feedback-"));
  const path = join(root, "ef-ops-24.yaml");
  try {
    for (const draft of [feedbackYaml, JSON.stringify(feedbackDraft)]) {
      await writeFile(path, draft);
      expect((await FeedbackFile.load(path)).observation).toMatchObject({
        id: "ef-ops-24",
        capture_mode: "manual",
        status: "pending-review",
        observed: { basis: "human-report" },
        assessment: { cause_status: "unknown" },
      });
    }
    await writeFile(
      path,
      feedbackYaml.replace(
        "cause_status: unknown",
        "cause_status: established",
      ),
    );
    await expect(FeedbackFile.load(path)).rejects.toMatchObject({
      code: "FEEDBACK_INVALID",
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
