import { randomUUID } from "node:crypto";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import type { RunRecords } from "../../evidence/application/artifacts.port.js";
import { reviewSchema } from "../../execution/domain/records.schema.js";
import type {
  Grade,
  HumanReview,
} from "../../execution/domain/records.schema.js";
import { ResourceUsage } from "../../execution/domain/usage.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import { TrialAssessment } from "../domain/assessment.js";
import { GradingEngine } from "./grading-engine.js";
import { SemanticRun } from "./semantic-assessments.js";

export class HistoricalAssessments {
  readonly #grading: GradingEngine;

  public constructor(grading: GradingEngine) {
    this.#grading = grading;
  }

  public async export(artifacts: RunRecords, subject: string) {
    const record = await this.#subject(artifacts, subject);
    const rubrics = record.entry.definition.graders.flatMap((grader) => {
      if (grader.kind !== "human" && grader.kind !== "rubric") return [];
      const rubric = record.entry.rubrics[grader.id];
      if (!rubric) return [];
      const { complete, files } = GradingEngine.reviewEvidence(
        record.attempt.value,
        grader,
        record.plan.stageOrigin
          ? (record.attempt.value.snapshot ?? []).map(({ path }) => path)
          : [],
      );
      return [
        {
          criterion: grader.id,
          version: rubric.version,
          required: grader.required,
          instructions: rubric.instructions,
          evidenceComplete: complete,
          evidence: files,
        },
      ];
    });
    if (!rubrics.length)
      throw new EvaluationFault(
        "grading",
        "REVIEW_NO_RUBRIC",
        "Trial has no human-reviewable rubric",
      );
    return {
      schemaVersion: 1,
      run: record.manifest.run,
      trial: record.trial.id,
      evidenceDigest: record.attempt.sha256,
      rubrics,
    };
  }

  public async import(artifacts: RunRecords, input: unknown) {
    const review = reviewSchema.parse(input);
    const released = await artifacts.claim(false);
    try {
      const pack = await this.export(artifacts, review.trial);
      const rubric = pack.rubrics.find(
        ({ criterion, version }) =>
          criterion === review.criterion && version === review.rubricVersion,
      );
      if (
        !rubric ||
        (rubric.required && review.verdict === "not-applicable") ||
        review.run !== pack.run ||
        review.evidenceDigest !== pack.evidenceDigest ||
        review.evidence.some(
          (reference) => !rubric.evidence.some(({ ref }) => ref === reference),
        ) ||
        (review.score !== null &&
          (review.verdict === "insufficient" ||
            review.verdict === "not-applicable"))
      ) {
        throw new EvaluationFault(
          "grading",
          "REVIEW_MISMATCH",
          "Review differs from the original evidence, rubric or subject",
        );
      }
      HistoricalAssessments.#requirePassEvidence(
        review,
        rubric.evidenceComplete,
      );
      if ((await artifacts.plan()).data.stageOrigin)
        HistoricalAssessments.#requireBinaryScore(review);
      const id = CanonicalJson.digest(review);
      const path = "reviews/" + id + ".json";
      const existing = await artifacts.optional(path, reviewSchema);
      if (!existing) await artifacts.write(path, review);
      return { id, path, review };
    } finally {
      await released();
    }
  }

  /** Apply explicitly selected human assessments to sealed grades without rerunning verifiers. */
  public async approvedGrades(
    artifacts: RunRecords,
    subject: string,
    ids: readonly string[],
  ): Promise<readonly Grade[]> {
    const record = await this.#subject(artifacts, subject);
    if (!ids.length) return record.result?.grades ?? [];
    const pack = await this.export(artifacts, subject);
    const selected = new Map<string, HumanReview>();
    for (const id of ids) {
      const digest = z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .parse(id);
      const { sha256, value: review } = await artifacts.read(
        "reviews/" + digest + ".json",
        reviewSchema,
      );
      const rubric = pack.rubrics.find(
        ({ criterion, version }) =>
          criterion === review.criterion && version === review.rubricVersion,
      );
      if (
        sha256 !== digest ||
        !rubric ||
        selected.has(review.criterion) ||
        review.run !== pack.run ||
        review.trial !== pack.trial ||
        review.evidenceDigest !== pack.evidenceDigest ||
        (rubric.required && review.verdict === "not-applicable") ||
        review.evidence.some(
          (reference) => !rubric.evidence.some(({ ref }) => ref === reference),
        )
      ) {
        throw new EvaluationFault(
          "grading",
          "REVIEW_SUBJECT_MISMATCH",
          "Assessment must match a single sealed criterion and its evidence",
        );
      }
      HistoricalAssessments.#requirePassEvidence(
        review,
        rubric.evidenceComplete,
      );
      if (record.plan.stageOrigin)
        HistoricalAssessments.#requireBinaryScore(review);
      selected.set(review.criterion, review);
    }
    return (record.result?.grades ?? []).map((grade) => {
      const review = selected.get(grade.id);
      const grader = record.entry.definition.graders.find(
        ({ id }) => id === grade.id,
      );
      if (!review || (grader?.kind !== "human" && grader?.kind !== "rubric"))
        return grade;
      return {
        ...grade,
        kind: "human-review",
        verdict:
          review.verdict === "pass" &&
          review.score !== null &&
          review.score < grader.threshold
            ? "fail"
            : review.verdict,
        score: review.score,
        rationale: review.rationale,
        evidence: review.evidence,
        failure: null,
      };
    });
  }

  public async regrade(
    artifacts: RunRecords,
    subject: string,
    signal: AbortSignal,
    options: {
      readonly criterion?: string;
      readonly model?: string;
      readonly live: boolean;
      readonly reviews?: readonly string[];
    },
  ) {
    const released = await artifacts.claim(false);
    try {
      const record = await this.#subject(artifacts, subject);
      const selected = record.entry.definition.graders.filter(
        (grader) =>
          options.criterion === undefined || grader.id === options.criterion,
      );
      if (!selected.length)
        throw new EvaluationFault(
          "grading",
          "GRADER_UNKNOWN",
          "No matching planned grader",
        );
      if (
        options.live &&
        record.manifest.visibility === "restricted" &&
        (options.model || record.plan.profile.judge.mode === "promptfoo")
      )
        throw new EvaluationFault(
          "configuration",
          "JUDGE_EVIDENCE_RESTRICTED",
          "Restricted evidence is ineligible for external grading",
        );
      const original = record.plan.profile;
      const profile: Profile =
        options.model === undefined
          ? original
          : {
              ...original,
              judge: {
                ...original.judge,
                mode: "promptfoo",
                model: options.model,
              },
            };
      if (options.model && !options.live)
        throw new EvaluationFault(
          "configuration",
          "LIVE_OPT_IN_REQUIRED",
          "Model regrading requires --live",
        );
      const reviews = new Map<string, HumanReview>();
      for (const id of options.reviews ?? []) {
        const digest = z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .parse(id);
        const { sha256, value: review } = await artifacts.read(
          "reviews/" + digest + ".json",
          reviewSchema,
        );
        const grader = selected.find(({ id }) => id === review.criterion);
        const rubric = record.entry.rubrics[review.criterion];
        if (
          sha256 !== digest ||
          (grader?.kind !== "human" && grader?.kind !== "rubric") ||
          rubric?.version !== review.rubricVersion ||
          review.trial !== record.trial.id ||
          review.run !== record.manifest.run ||
          review.evidenceDigest !== record.attempt.sha256 ||
          reviews.has(review.criterion)
        ) {
          throw new EvaluationFault(
            "grading",
            "REVIEW_SUBJECT_MISMATCH",
            "Assessment references an incompatible or duplicate human review",
          );
        }
        reviews.set(review.criterion, review);
      }
      const grades: Grade[] = [];
      let remaining =
        profile.budget.mode === "estimated" ? profile.budget.limit : Infinity;
      for (const grader of selected) {
        const review = reviews.get(grader.id);
        if (grader.required && review?.verdict === "not-applicable") {
          throw new EvaluationFault(
            "grading",
            "REVIEW_SUBJECT_MISMATCH",
            "A required criterion does not have a declared inapplicability rule",
          );
        }
        const estimate =
          profile.budget.mode === "estimated" ? profile.budget.perOperation : 0;
        const eligible =
          options.live &&
          profile.judge.mode === "promptfoo" &&
          GradingEngine.legacyJudgeEligible(grader);
        const grade = await this.#grading.assess(
          grader,
          {
            entry: record.entry,
            attempt: record.attempt.value,
            profile,
            signal,
          },
          eligible && remaining >= estimate && !review,
        );
        if (eligible && !review) {
          if (remaining < estimate)
            grade.failure = {
              category: "budget",
              code: "REGRADE_BUDGET",
              message: "No regrading budget remains",
              retryable: false,
            };
          else
            remaining -= grade.judge
              ? (ResourceUsage.measured(grade.judge.usage, profile.budget) ??
                estimate)
              : estimate;
        }
        if (review && (grader.kind === "human" || grader.kind === "rubric")) {
          const evidence = GradingEngine.reviewEvidence(
            record.attempt.value,
            grader,
            record.plan.stageOrigin
              ? (record.attempt.value.snapshot ?? []).map(({ path }) => path)
              : [],
          );
          HistoricalAssessments.#requirePassEvidence(review, evidence.complete);
          if (
            review.evidence.some(
              (ref) => !evidence.files.some((file) => file.ref === ref),
            )
          )
            throw new EvaluationFault(
              "grading",
              "REVIEW_SUBJECT_MISMATCH",
              "Assessment references evidence outside the selected rubric",
            );
          if (record.plan.stageOrigin)
            HistoricalAssessments.#requireBinaryScore(review);
          const verdict =
            review.verdict === "pass" &&
            review.score !== null &&
            review.score < grader.threshold
              ? "fail"
              : review.verdict;
          grades.push({
            ...grade,
            verdict,
            score: review.score,
            evidence: review.evidence,
            rationale: review.rationale,
            kind: "human-review",
            failure: null,
          });
        } else {
          grades.push(grade);
        }
      }
      const result = {
        schemaVersion: 1,
        id: randomUUID(),
        run: record.manifest.run,
        trial: record.trial.id,
        evidence: record.attempt.sha256,
        recorded: new Date().toISOString(),
        graderConfiguration: profile.judge,
        reviews: options.reviews ?? [],
        priorGrades: record.result?.grades ?? [],
        grades,
        verdict:
          selected.length === record.entry.definition.graders.length
            ? TrialAssessment.verdict(record.attempt.value.agent.status, grades)
            : "not-evaluated",
      };
      const path = "regrades/" + result.id + ".json";
      await artifacts.write(path, result);
      return { path, result };
    } finally {
      await released();
    }
  }

  public async calibrate(artifacts: RunRecords) {
    await artifacts.seals();
    const pairs = [];
    for (const file of await artifacts.files("reviews")) {
      const review = (await artifacts.read("reviews/" + file, reviewSchema))
        .value;
      const record = await this.#subject(artifacts, review.trial);
      const auto = record.result?.grades.find(
        (grade) =>
          grade.id === review.criterion &&
          grade.version === review.rubricVersion,
      );
      pairs.push({
        review: file.slice(0, -5),
        trial: review.trial,
        criterion: review.criterion,
        rubricVersion: review.rubricVersion,
        automated: auto?.verdict ?? null,
        human: review.verdict,
        comparable: auto?.verdict === "pass" || auto?.verdict === "fail",
        match: auto?.verdict === review.verdict,
      });
    }
    const comparable = pairs.filter(
      (pair) =>
        pair.comparable && (pair.human === "pass" || pair.human === "fail"),
    );
    const agreement = comparable.length
      ? comparable.filter((pair) => pair.match).length / comparable.length
      : null;
    const autoPass = comparable.filter(
      (pair) => pair.automated === "pass",
    ).length;
    const humanPass = comparable.filter((pair) => pair.human === "pass").length;
    const chance =
      comparable.length >= 2
        ? (autoPass * humanPass +
            (comparable.length - autoPass) * (comparable.length - humanPass)) /
          comparable.length ** 2
        : null;
    return {
      schemaVersion: 1,
      reviews: pairs.length,
      binaryPairs: comparable.length,
      agreement,
      kappa:
        agreement !== null && chance !== null && chance < 1
          ? (agreement - chance) / (1 - chance)
          : null,
      disagreements: pairs.filter((pair) => !pair.match),
      pairs,
      independentlyValidated: false,
    };
  }

  static #requirePassEvidence(review: HumanReview, complete: boolean): void {
    if (review.verdict === "pass" && !complete)
      throw new EvaluationFault(
        "grading",
        "REVIEW_EVIDENCE_INCOMPLETE",
        "A passing assessment requires all evidence declared by its rubric",
      );
  }

  static #requireBinaryScore(review: HumanReview): void {
    const expected =
      review.verdict === "pass" ? 1 : review.verdict === "fail" ? 0 : null;
    if (review.score !== expected)
      throw new EvaluationFault(
        "grading",
        "REVIEW_SCORE_MISMATCH",
        "Use the frozen binary rubric score for a longitudinal assessment",
      );
  }

  async #subject(artifacts: RunRecords, subject: string) {
    await artifacts.seals();
    const [plan, manifest, finalized] = await Promise.all([
      artifacts.plan(),
      artifacts.manifest(),
      artifacts.finalization(),
    ]);
    const trial = plan.data.trials.find(({ id }) => id === subject);
    if (!trial)
      throw new EvaluationFault(
        "configuration",
        "TRIAL_UNKNOWN",
        "Unknown trial in saved plan",
      );
    const entry = plan.data.cases.find(
      ({ definition }) => definition.id === trial.case,
    );
    const attempts = finalized
      ? await artifacts.attempts(trial, finalized)
      : [];
    const attempt = attempts.at(-1);
    if (!entry || !attempt || attempt.value.agent.status !== "succeeded") {
      throw new EvaluationFault(
        "evidence",
        "REVIEW_EVIDENCE_UNAVAILABLE",
        "A completed captured agent observation is required",
      );
    }
    const result = await artifacts.result(trial, finalized ?? undefined);
    if (plan.data.semantic && result) {
      const replay = await SemanticRun.load(
        artifacts,
        plan.data,
        plan.data.semantic,
      );
      await replay.verifyTrial(trial, attempts, result);
    }
    return { trial, manifest, entry, attempt, result, plan: plan.data };
  }
}
