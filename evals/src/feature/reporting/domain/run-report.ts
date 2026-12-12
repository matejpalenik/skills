import type {
  Plan,
  PlannedTrial,
} from "../../experiment/domain/plan.schema.js";
import type { AcceptancePolicy } from "../../experiment/domain/profile.schema.js";
import type {
  Grade,
  Manifest,
  TrialResult,
} from "../../execution/domain/records.schema.js";
import type { SemanticResourceUsage } from "../../grading/domain/semantic-judgment.js";
import { Statistics } from "./statistics.js";

interface Observation {
  readonly trial: PlannedTrial;
  readonly result: TrialResult | null;
}
export interface PolicyDecision {
  readonly verdict: "accepted" | "rejected" | "inconclusive";
  readonly policy: string;
  readonly reasons: readonly string[];
}
export type Metrics = ReturnType<typeof RunReport.metrics>;

export class RunReport {
  private constructor() {}

  public static metrics(observations: readonly Observation[]) {
    const results = observations.flatMap(({ result }) =>
      result ? [result] : [],
    );
    const grades = results.flatMap(({ grades }) => grades);
    const count = (verdict: TrialResult["verdict"]): number =>
      results.filter((result) => result.verdict === verdict).length;
    const passed = count("pass");
    const failed = count("fail");
    const planned = observations.length;
    const infrastructure = results.filter(
      (result) => result.status === "failed" || result.status === "timeout",
    ).length;
    const evidenceWithheld = results.filter(
      ({ evidenceWithheld, failure }) =>
        evidenceWithheld ??
        (failure?.category === "evidence" &&
          failure.code === "SENSITIVE_SNAPSHOT"),
    ).length;
    const executed = results.filter(
      (result) => result.attemptDigests.length > 0,
    ).length;
    const cancelled = results.filter(
      (result) => result.status === "cancelled",
    ).length;
    const interrupted = results.filter(
      (result) => result.status === "interrupted",
    ).length;
    const budgetExhausted = results.filter(
      (result) => result.status === "budget-exhausted",
    ).length;
    const mandatory = grades.filter(
      (grade) => grade.required && grade.verdict !== "not-applicable",
    );
    const failures = mandatory.filter(
      (grade) => grade.verdict === "fail",
    ).length;
    const completedMandatory = mandatory.filter(
      (grade) => grade.verdict === "pass" || grade.verdict === "fail",
    ).length;
    const dimensions = (
      ["outcome", "process", "style", "efficiency"] as const
    ).map((dimension) => ({
      dimension,
      ...this.#scores(grades.filter((grade) => grade.dimension === dimension)),
    }));
    return {
      planned,
      executed,
      passed,
      failed,
      indeterminate: count("indeterminate"),
      notEvaluated: count("not-evaluated") + planned - results.length,
      unexecuted: planned - executed,
      cancelled,
      interrupted,
      budgetExhausted,
      infrastructure,
      evidenceWithheld,
      evaluable: passed + failed,
      plannedPassRate: Statistics.rate(passed, planned),
      conditionalPassRate: Statistics.rate(passed, passed + failed),
      plannedPassInterval95: Statistics.wilson(passed, planned),
      conditionalPassInterval95: Statistics.wilson(passed, passed + failed),
      infrastructureRate: Statistics.rate(infrastructure, planned),
      coverage: Statistics.rate(passed + failed, planned),
      mandatoryFailures: failures,
      mandatoryViolationFrequency: Statistics.rate(
        failures,
        completedMandatory,
      ),
      mandatoryAssessed: completedMandatory,
      attempts: results.reduce(
        (sum, result) => sum + result.attemptDigests.length,
        0,
      ),
      retries: results.reduce(
        (sum, result) => sum + Math.max(0, result.attemptDigests.length - 1),
        0,
      ),
      scores: this.#scores(grades),
      dimensions,
      agent: this.#usage(results, "usage"),
      judge: this.#usage(results, "gradeUsage"),
    };
  }

  public static summarize(
    plan: Plan,
    manifest: Manifest,
    results: ReadonlyMap<string, TrialResult>,
    budget: {
      readonly attempts: number;
      readonly spent: number;
      readonly reserved: number;
      readonly overshoot: number;
    },
    judgeProgramme?: SemanticResourceUsage,
  ) {
    const observations: Observation[] = plan.trials.map((trial) => ({
      trial,
      result: results.get(trial.id) ?? null,
    }));
    const groups = (
      keys: readonly string[],
      match: (trial: PlannedTrial, id: string) => boolean,
    ) =>
      keys.map((id) => ({
        id,
        metrics: this.metrics(
          observations.filter(({ trial }) => match(trial, id)),
        ),
      }));
    const metrics = this.metrics(observations);
    return {
      ...(judgeProgramme ? { judgeProgramme } : {}),
      schemaVersion: 1,
      run: manifest.run,
      plan: plan.digest,
      status: manifest.status,
      failure: manifest.failure,
      classification: manifest.classification,
      environment: manifest.environment,
      environmentDifferences: manifest.differences,
      budget,
      metrics,
      cases: plan.cases.map(({ definition }) => ({
        id: definition.id,
        metrics: this.metrics(
          observations.filter(({ trial }) => trial.case === definition.id),
        ),
        ...(typeof definition.provenance !== "string"
          ? { provenance: definition.provenance }
          : {}),
      })),
      variants: groups(
        plan.experiment.variants.map((variant) => variant.id),
        (trial, id) => trial.variant === id,
      ),
      skills: groups(
        [...new Set(plan.skills.map(({ id }) => id))],
        (trial, id) =>
          plan.skills.some(
            (skill) =>
              skill.id === id && trial.skillDigests.includes(skill.digest),
          ),
      ),
      datasets: groups(
        plan.datasets.map(({ definition }) => definition.id),
        (trial, id) =>
          plan.datasets.some(
            ({ definition }) =>
              definition.id === id && definition.cases.includes(trial.case),
          ),
      ),
      trials: observations.map(({ trial, result }) => ({
        id: trial.id,
        case: trial.case,
        variant: trial.variant,
        repetition: trial.repetition,
        status: result?.status ?? "pending",
        verdict: result?.verdict ?? "not-evaluated",
        grades:
          result?.grades.map(
            ({
              id,
              verdict,
              required,
              score,
              version,
              dimension,
              evidence,
              semantic,
            }) => ({
              ...(semantic ? { semantic } : {}),
              id,
              verdict,
              required,
              score,
              version,
              dimension,
              evidence,
            }),
          ) ?? [],
      })),
      acceptance: this.acceptance(
        plan.experiment.acceptance ?? plan.profile.acceptance,
        metrics,
        observations,
        plan,
        manifest.status === "completed",
      ),
      interpretation:
        "Wilson intervals assume independent binary observations. Repetitions share a task and are not independent task coverage.",
    };
  }

  public static acceptance(
    policy: AcceptancePolicy,
    metrics: Metrics,
    observations: readonly Observation[],
    plan: Plan,
    complete: boolean,
    differences?: { regressions: number; scoreDeterioration: number | null },
  ): PolicyDecision {
    const rejected: string[] = [];
    const inconclusive: string[] = [];
    if (
      !complete ||
      metrics.executed !== metrics.planned ||
      metrics.budgetExhausted > 0
    )
      inconclusive.push("Execution did not complete all planned observations");
    if (
      metrics.evaluable === 0 ||
      (policy.minCoverage === undefined &&
        metrics.evaluable !== metrics.planned)
    )
      inconclusive.push("Conclusive evaluation evidence is incomplete");
    if (
      policy.maxMandatoryFailures !== undefined &&
      metrics.mandatoryFailures > policy.maxMandatoryFailures
    )
      rejected.push("Mandatory failure limit exceeded");
    if (policy.minPassRate !== undefined && metrics.planned > 0) {
      const upper = (metrics.planned - metrics.failed) / metrics.planned;
      if (upper < policy.minPassRate)
        rejected.push("Planned-trial pass rate below limit");
      else if ((metrics.plannedPassRate ?? 0) < policy.minPassRate)
        inconclusive.push(
          "Unresolved observations could change the planned-trial pass rate decision",
        );
    }
    if (
      policy.minCoverage !== undefined &&
      (metrics.coverage ?? 0) < policy.minCoverage
    )
      inconclusive.push("Evaluable coverage below limit");
    if (
      policy.maxInfrastructureRate !== undefined &&
      (metrics.infrastructureRate ?? 0) > policy.maxInfrastructureRate
    )
      rejected.push("Infrastructure failure rate above limit");
    if (policy.maxMedianDurationMs !== undefined) {
      if (metrics.agent.durationMs.median === null)
        inconclusive.push("Median duration is unavailable");
      else if (metrics.agent.durationMs.median > policy.maxMedianDurationMs)
        rejected.push("Median duration above limit");
    }
    if (policy.maxTotalReportedCostMicros !== undefined) {
      const measurements = [
        ...observations.flatMap(({ result }) =>
          result ? [result.usage.costMicros] : [],
        ),
        ...observations.flatMap(
          ({ result }) =>
            result?.grades.flatMap((grade) =>
              grade.judge
                ? [grade.judge.usage.costMicros]
                : grade.semantic?.requests.length
                  ? [grade.semantic.usage.costMicros]
                  : [],
            ) ?? [],
        ),
      ];
      if (!measurements.length || measurements.some((value) => value === null))
        inconclusive.push("Provider-reported cost is incomplete");
      else if (
        measurements.reduce<number>((sum, value) => sum + (value ?? 0), 0) >
        policy.maxTotalReportedCostMicros
      )
        rejected.push("Provider-reported cost above limit");
    }
    for (const id of policy.requiredDatasets)
      if (!plan.datasets.some(({ definition }) => definition.id === id))
        inconclusive.push("Required dataset missing: " + id);
    for (const id of policy.requiredCases)
      if (
        !observations.some(
          ({ trial, result }) =>
            trial.case === id &&
            (result?.verdict === "pass" || result?.verdict === "fail"),
        )
      )
        inconclusive.push(
          "Required case lacks a conclusive observation: " + id,
        );
    if (policy.maxRegressions !== undefined) {
      if (!differences)
        inconclusive.push(
          "Regression limit requires a compatible baseline comparison",
        );
      else if (differences.regressions > policy.maxRegressions)
        rejected.push("Confirmed regression count above limit");
    }
    if (policy.maxScoreDeterioration !== undefined) {
      if (differences?.scoreDeterioration === null || differences === undefined)
        inconclusive.push("Comparable scores are unavailable");
      else if (differences.scoreDeterioration > policy.maxScoreDeterioration)
        rejected.push("Score deterioration above limit");
    }
    return {
      policy: policy.id,
      verdict: rejected.length
        ? "rejected"
        : inconclusive.length
          ? "inconclusive"
          : "accepted",
      reasons: [...rejected, ...inconclusive],
    };
  }

  static #scores(grades: readonly Grade[]) {
    const eligible = grades.filter(
      (grade) => grade.verdict !== "not-applicable",
    );
    const actual = eligible.filter((grade) => grade.score !== null);
    const assessedWeight = actual.reduce((sum, grade) => sum + grade.weight, 0);
    return {
      score: assessedWeight
        ? actual.reduce(
            (sum, grade) => sum + grade.weight * (grade.score ?? 0),
            0,
          ) / assessedWeight
        : null,
      assessedWeight,
      eligibleWeight: eligible.reduce((sum, grade) => sum + grade.weight, 0),
      scoredCriteria: actual.length,
      unresolvedCriteria: eligible.length - actual.length,
    };
  }

  static #usage(results: readonly TrialResult[], kind: "usage" | "gradeUsage") {
    const measure = (key: keyof TrialResult["usage"]) =>
      Statistics.describe(results.map((result) => result[kind][key] ?? null));
    return {
      durationMs: measure("durationMs"),
      inputTokens: measure("inputTokens"),
      outputTokens: measure("outputTokens"),
      cachedInputTokens: measure("cachedInputTokens"),
      reasoningTokens: measure("reasoningTokens"),
      providerTotalTokens: measure("providerTotalTokens"),
      providerCalls: measure("providerCalls"),
      costMicros: measure("costMicros"),
      turns: measure("turns"),
      toolCalls: measure("toolCalls"),
      commands: measure("commands"),
    };
  }
}

export type Summary = ReturnType<typeof RunReport.summarize>;
