import { randomUUID } from "node:crypto";
import { z } from "zod";
import type {
  RunRecords,
  RunStore,
} from "../../evidence/application/artifacts.port.js";
import { reviewSchema } from "../../execution/domain/records.schema.js";
import type { LongitudinalExecution } from "../../execution/application/longitudinal.js";
import type { FrozenFile } from "../../experiment/domain/plan.schema.js";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { digest, runId, trialId } from "../../../shared/identifiers.js";
import { GradingEngine } from "./grading-engine.js";
import type { HistoricalAssessments } from "./historical-assessments.js";

type Store = RunStore & { get(id: string): Promise<RunRecords> };
const reply = reviewSchema
  .omit({
    schemaVersion: true,
    run: true,
    trial: true,
    evidenceDigest: true,
  })
  .extend({ packet: runId });
const reviewIndex = z.strictObject({
  schemaVersion: z.literal(1),
  programme: runId,
  packDigest: digest,
  entries: z.array(
    z.strictObject({
      packet: runId,
      run: runId,
      trial: trialId,
      evidenceDigest: digest,
    }),
  ),
});
export const blindedReviewReceipt = reviewIndex.shape.entries.element.extend({
  index: digest,
  review: digest,
});

export class LongitudinalReviews {
  public constructor(
    private readonly execution: LongitudinalExecution,
    private readonly historical: HistoricalAssessments,
  ) {}

  public async export(store: Store, parent: RunRecords) {
    const report = await this.execution.report(store, parent);
    const packets = [];
    const entries = [];
    for (const trajectory of report.trajectories) {
      for (const stage of trajectory.stages) {
        if (
          !stage.run ||
          !stage.trial ||
          !stage.seal ||
          !stage.attempt ||
          stage.outcome === "contaminated" ||
          stage.execution !== "succeeded"
        )
          continue;
        const artifacts = await store.get(stage.run);
        const { data } = await artifacts.plan();
        const entry = data.cases[0]!;
        if (
          !entry.definition.graders.some(
            ({ kind }) => kind === "human" || kind === "rubric",
          )
        )
          continue;
        const pack = await this.historical.export(artifacts, stage.trial);
        const packet = runId.parse(randomUUID());
        const files = new Map(
          pack.rubrics.flatMap(({ evidence }) =>
            evidence.map(({ ref, content }) => [ref, content]),
          ),
        );
        packets.push({
          packet,
          stage: stage.stage,
          task: entry.task,
          before:
            stage.stage > 1 ? LongitudinalReviews.#text(entry.fixture) : [],
          files: [...files].map(([ref, content]) => ({ ref, content })),
          rubrics: pack.rubrics.map(({ evidence, ...rubric }) => ({
            ...rubric,
            references: evidence.map(({ ref }) => ref),
          })),
        });
        entries.push({
          packet,
          run: pack.run,
          trial: pack.trial,
          evidenceDigest: pack.evidenceDigest,
        });
      }
    }
    const review = {
      schemaVersion: 1,
      instructions:
        "Review each packet independently. Return a JSON array with packet, criterion, rubricVersion, reviewer, verdict, score, rationale, evidence and assessed (ISO 8601). Cite current file references from the packet. Use the preceding files as comparison context for inherited work. An authorized human must provide the assessments.",
      packets: packets.sort((left, right) =>
        CanonicalJson.compare(left.packet, right.packet),
      ),
    };
    const index = reviewIndex.parse({
      schemaVersion: 1,
      programme: report.run,
      packDigest: CanonicalJson.digest(review),
      entries,
    });
    await parent.write(
      "longitudinal/review-indexes/" + CanonicalJson.digest(index) + ".json",
      index,
    );
    return { review, index };
  }

  public async import(
    store: Store,
    parent: RunRecords,
    index: unknown,
    input: unknown,
  ) {
    const mapping = reviewIndex.parse(index);
    const manifest = await parent.manifest();
    if (mapping.programme !== manifest.run)
      throw new EvaluationFault(
        "grading",
        "REVIEW_PROGRAMME_MISMATCH",
        "The private review index belongs to a different programme",
      );
    const identity = CanonicalJson.digest(mapping);
    if (
      (
        await parent.optional(
          "longitudinal/review-indexes/" + identity + ".json",
          reviewIndex,
        )
      )?.sha256 !== identity
    )
      throw new EvaluationFault(
        "grading",
        "REVIEW_INDEX_MISMATCH",
        "The private review index differs from the original saved export",
      );
    const observed = (
      await this.execution.report(store, parent)
    ).trajectories.flatMap(({ stages }) => stages);
    const results = [];
    for (const answer of z.array(reply).min(1).parse(input)) {
      const { packet, ...assessment } = answer;
      const subject = mapping.entries.find((entry) => entry.packet === packet);
      if (!subject)
        throw new EvaluationFault(
          "grading",
          "REVIEW_PACKET_UNKNOWN",
          "The assessment does not identify a packet in this review export",
        );
      const { run, trial, evidenceDigest } = subject;
      if (
        !observed.some(
          (stage) =>
            stage.run === run &&
            stage.trial === trial &&
            stage.attempt === evidenceDigest &&
            stage.seal &&
            stage.outcome !== "contaminated",
        )
      )
        throw new EvaluationFault(
          "grading",
          "REVIEW_STAGE_UNKNOWN",
          "The packet does not match an observed sealed stage",
        );
      const child = await store.get(run);
      const plan = await child.plan();
      if (plan.data.stageOrigin?.programme !== mapping.programme)
        throw new EvaluationFault(
          "grading",
          "REVIEW_PROGRAMME_MISMATCH",
          "This stage belongs to a different programme",
        );
      const saved = await this.historical.import(child, {
        schemaVersion: 1,
        run,
        trial,
        evidenceDigest,
        ...assessment,
      });
      const path = "longitudinal/blinded-reviews/" + saved.id + ".json";
      if (!(await parent.optional(path, blindedReviewReceipt)))
        await parent.write(path, {
          ...subject,
          index: identity,
          review: saved.id,
        });
      results.push({
        packet,
        criterion: assessment.criterion,
        run,
        id: saved.id,
        reference: run + "/" + saved.id,
      });
    }
    return results;
  }

  static #text(files: readonly FrozenFile[]) {
    return GradingEngine.evidence(
      { snapshot: [...files] },
      files.map(({ path }) => path),
    );
  }
}
