import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import type {
  Plan,
  PlannedTrial,
} from "../../experiment/domain/plan.schema.js";
import type {
  AgentResult,
  Manifest,
  TrialResult,
} from "../../execution/domain/records.schema.js";

interface RunEvidence {
  readonly plan: Plan;
  readonly manifest: Manifest;
  readonly attemptsByTrial: ReadonlyMap<
    string,
    readonly {
      readonly value: {
        readonly agent: Pick<
          AgentResult,
          "effectiveModel" | "effectiveReasoning"
        >;
      };
    }[]
  >;
  readonly results: ReadonlyMap<string, TrialResult>;
}
import { RunReport } from "./run-report.js";
import { Statistics } from "./statistics.js";

type TreatmentAxis = RunEvidence["plan"]["experiment"]["treatmentAxes"][number];

export interface ComparisonRequest {
  readonly baseline: RunEvidence;
  readonly candidate: RunEvidence;
  readonly baselineVariant: string;
  readonly candidateVariant: string;
  readonly descriptive: boolean;
  readonly axes?: readonly TreatmentAxis[];
}

export class Comparison {
  private constructor() {}

  public static evaluate(request: ComparisonRequest) {
    const { baseline, candidate } = request;
    const left = this.#observations(baseline, request.baselineVariant);
    const right = this.#observations(candidate, request.candidateVariant);
    const axes =
      request.axes ??
      (baseline.plan.experiment.id === candidate.plan.experiment.id
        ? candidate.plan.experiment.treatmentAxes
        : []);
    const incompatibilities = this.#differences(
      request,
      left.map(({ trial }) => trial),
      right.map(({ trial }) => trial),
      axes,
    );
    if (incompatibilities.length && !request.descriptive) {
      throw new EvaluationFault(
        "comparison",
        "COMPARISON_INCOMPATIBLE",
        incompatibilities.join("; "),
      );
    }
    const before = RunReport.metrics(left);
    const after = RunReport.metrics(right);
    const cases = new Set([...left, ...right].map(({ trial }) => trial.case));
    const paired = [...cases].map((id) => {
      const control = left.filter(({ trial }) => trial.case === id);
      const treatment = right.filter(({ trial }) => trial.case === id);
      const a = RunReport.metrics(control);
      const b = RunReport.metrics(treatment);
      const treatmentByRepetition = new Map(
        treatment.map(({ trial, result }) => [
          trial.repetition,
          result?.verdict,
        ]),
      );
      const matched = control.flatMap(({ trial, result }) => {
        const before = result?.verdict;
        const after = treatmentByRepetition.get(trial.repetition);
        return (before === "pass" || before === "fail") &&
          (after === "pass" || after === "fail")
          ? [Number(after === "pass") - Number(before === "pass")]
          : [];
      });
      const plannedPairs = new Set(
        [...control, ...treatment].map(({ trial }) => trial.repetition),
      ).size;
      const completePairs = matched.length;
      const incompletePairs = plannedPairs - completePairs;
      const pairedDifference = Statistics.describe(matched).mean;
      const confirmedRegression =
        a.passed === a.planned && matched.includes(-1);
      return {
        case: id,
        before: a,
        after: b,
        plannedPairs,
        completePairs,
        incompletePairs,
        plannedDifference: incompletePairs ? null : pairedDifference,
        pairedDifference,
        confirmedRegression,
      };
    });
    const completePairs = paired.reduce(
      (sum, entry) => sum + entry.completePairs,
      0,
    );
    const incompletePairs = paired.reduce(
      (sum, entry) => sum + entry.incompletePairs,
      0,
    );
    const regressions = paired.filter(
      (entry) => entry.confirmedRegression,
    ).length;
    const scoreDeterioration =
      before.scores.score !== null &&
      after.scores.score !== null &&
      !incompatibilities.length &&
      incompletePairs === 0 &&
      before.scores.assessedWeight === before.scores.eligibleWeight &&
      after.scores.assessedWeight === after.scores.eligibleWeight
        ? Math.max(0, before.scores.score - after.scores.score)
        : null;
    const acceptance = RunReport.acceptance(
      candidate.plan.experiment.acceptance ?? candidate.plan.profile.acceptance,
      after,
      right,
      candidate.plan,
      !incompatibilities.length &&
        baseline.manifest.status === "completed" &&
        candidate.manifest.status === "completed",
      incompatibilities.length ||
        before.evaluable < before.planned ||
        after.evaluable < after.planned
        ? undefined
        : { regressions, scoreDeterioration },
    );
    const decision: typeof acceptance = incompatibilities.length
      ? {
          verdict: "inconclusive",
          policy: acceptance.policy,
          reasons: ["Comparison is descriptive only", ...incompatibilities],
        }
      : incompletePairs > 0
        ? {
            ...acceptance,
            verdict:
              acceptance.verdict === "rejected" ? "rejected" : "inconclusive",
            reasons: [
              ...acceptance.reasons,
              "Conclusive paired evidence is incomplete",
            ],
          }
        : acceptance;
    return {
      schemaVersion: 2,
      classification: incompatibilities.length
        ? "descriptive-only"
        : "controlled",
      evidenceKind:
        baseline.manifest.classification === candidate.manifest.classification
          ? candidate.manifest.classification
          : "mixed",
      baseline: {
        run: baseline.manifest.run,
        variant: request.baselineVariant,
        metrics: before,
      },
      candidate: {
        run: candidate.manifest.run,
        variant: request.candidateVariant,
        metrics: after,
      },
      treatmentAxes: axes,
      incompatibilities,
      pairedCases: paired,
      completePairs,
      incompletePairs,
      meanPairedDifference: incompatibilities.length
        ? null
        : Statistics.describe(
            paired.flatMap(({ pairedDifference }) =>
              pairedDifference === null ? [] : [pairedDifference],
            ),
          ).mean,
      confirmedRegressions:
        incompatibilities.length || !completePairs ? null : regressions,
      scoreDeterioration,
      acceptance: decision,
      interpretation:
        "Paired effects use matching repetitions with two conclusive verdicts. The mean weights eligible cases equally. Planned rates include unresolved observations for coverage reporting. Wilson intervals describe individual rates. A confirmed observed regression requires all planned control observations to pass and a conclusive candidate failure.",
    };
  }

  static #observations(run: RunEvidence, variant: string) {
    const result = run.plan.trials
      .filter((trial) => trial.variant === variant)
      .map((trial) => ({ trial, result: run.results.get(trial.id) ?? null }));
    if (!result.length)
      throw new EvaluationFault(
        "configuration",
        "COMPARISON_VARIANT_UNKNOWN",
        "Variant has no observations: " + variant,
      );
    return result;
  }

  static #differences(
    request: ComparisonRequest,
    left: PlannedTrial[],
    right: PlannedTrial[],
    axes: readonly TreatmentAxis[],
  ): string[] {
    const { baseline, candidate } = request;
    const issues: string[] = [];
    const equal = (name: string, a: unknown, b: unknown): void => {
      if (CanonicalJson.digest(a) !== CanonicalJson.digest(b))
        issues.push(name);
    };
    equal(
      "dataset revisions",
      baseline.plan.datasets.map(({ digest }) => digest),
      candidate.plan.datasets.map(({ digest }) => digest),
    );
    // Case digest includes fixture, task, scoring definitions and private resources.
    equal(
      "case, fixture or grader revisions",
      left.map((trial) => trial.caseDigest).sort(),
      right.map((trial) => trial.caseDigest).sort(),
    );
    const profile = (run: RunEvidence) => {
      return {
        agent: run.plan.profile.agent,
        limit: run.plan.profile.limit,
        judge: run.plan.profile.judge,
        budget: run.plan.profile.budget,
        acceptance:
          run.plan.experiment.acceptance ?? run.plan.profile.acceptance,
      };
    };
    equal(
      "agent, grader or execution policy",
      profile(baseline),
      profile(candidate),
    );
    const environment = (run: RunEvidence) => {
      return Object.fromEntries(
        Object.entries(run.manifest.environment).filter(
          ([key]) => key !== "revision",
        ),
      );
    };
    equal(
      "runtime environment or implementation",
      environment(baseline),
      environment(candidate),
    );
    if (
      baseline.manifest.classification === "live" &&
      candidate.manifest.classification === "live"
    ) {
      const observed = (
        run: RunEvidence,
        trials: readonly PlannedTrial[],
      ): readonly string[] => {
        const configurations = new Set<string>();
        for (const trial of trials) {
          const result = run.results.get(trial.id);
          const attempts = run.attemptsByTrial.get(trial.id) ?? [];
          const last = attempts.at(-1)?.value.agent;
          if (
            result?.failure?.code === "SKILL_EXPOSURE_MISMATCH" ||
            (result?.status === "succeeded" &&
              (!last?.effectiveModel ||
                (run.manifest.environment.requestedReasoning !== null &&
                  last.effectiveReasoning === null)))
          ) {
            issues.push(
              "live treatment or effective model configuration could not be established",
            );
          }
          for (const {
            value: { agent },
          } of attempts) {
            if (agent.effectiveModel !== null)
              configurations.add(
                CanonicalJson.serialize([
                  agent.effectiveModel,
                  agent.effectiveReasoning,
                ]),
              );
          }
        }
        if (configurations.size !== 1)
          issues.push(
            "selected live observations do not establish one effective model configuration",
          );
        return [...configurations].sort();
      };
      equal(
        "observed model or reasoning differs",
        observed(baseline, left),
        observed(candidate, right),
      );
    }
    equal(
      "execution kind",
      baseline.manifest.classification,
      candidate.manifest.classification,
    );
    equal(
      "ordering policy or seed",
      [baseline.plan.ordering, baseline.plan.experiment.seed ?? null],
      [candidate.plan.ordering, candidate.plan.experiment.seed ?? null],
    );
    const sorted = (trials: PlannedTrial[]) =>
      trials.sort(
        (a, b) =>
          CanonicalJson.compare(a.case, b.case) || a.repetition - b.repetition,
      );
    const a = sorted(left);
    const b = sorted(right);
    const revisionTreatments = new Set<string>(
      [
        ...(baseline.plan.experiment.variants.find(
          ({ id }) => id === request.baselineVariant,
        )?.include ?? []),
        ...(candidate.plan.experiment.variants.find(
          ({ id }) => id === request.candidateVariant,
        )?.include ?? []),
      ]
        .filter(({ revision }) => revision !== undefined)
        .map(({ id }) => id),
    );
    equal(
      "repeated trial design",
      a.map(({ case: id, repetition }) => [id, repetition]),
      b.map(({ case: id, repetition }) => [id, repetition]),
    );
    for (const [index, control] of a.entries()) {
      const treatment = b[index];
      if (!treatment || treatment.case !== control.case) break;
      if (
        control.routing !== treatment.routing &&
        !axes.includes("routing") &&
        !(
          axes.includes("skill-presence") &&
          (control.routing === "disabled" || treatment.routing === "disabled")
        )
      )
        issues.push("undeclared routing difference");
      if (
        control.scriptedOutcome !== treatment.scriptedOutcome &&
        !axes.includes("scripted-outcome")
      )
        issues.push("undeclared scripted difference");
      const versions = (run: RunEvidence, trial: PlannedTrial) =>
        new Map(
          trial.skillDigests.map((digest) => {
            const skill = run.plan.skills.find(
              (entry) => entry.digest === digest,
            );
            return [skill?.id ?? "", digest];
          }),
        );
      const old = versions(baseline, control);
      const next = versions(candidate, treatment);
      if (!axes.includes("skill-presence"))
        equal(
          "undeclared skill selection difference",
          [...old.keys()].sort(),
          [...next.keys()].sort(),
        );
      for (const [id, digest] of old)
        if (
          next.has(id) &&
          next.get(id) !== digest &&
          (!axes.includes("skill-revision") || !revisionTreatments.has(id))
        )
          issues.push("undeclared shared skill revision difference");
    }
    return [...new Set(issues)];
  }
}
