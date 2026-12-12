import type { Plan } from "../../experiment/domain/plan.schema.js";
import { Statistics } from "./statistics.js";

export type PairSample = {
  readonly case: string;
  readonly repetition: number;
  readonly control: boolean | null;
  readonly treatment: boolean | null;
  readonly addedDurationMs: number | null;
  readonly scheduledFirst: "control" | "treatment" | null;
  readonly startedFirst: "control" | "treatment" | null;
};

export class PairedEffects {
  private constructor() {}

  public static build(
    plan: Plan,
    pairs: readonly PairSample[],
    eligible: boolean,
  ) {
    const { study } = plan.experiment;
    const families = new Map<string, Map<string, PairSample[]>>();
    for (const pair of pairs) {
      const family =
        plan.cases.find(({ definition }) => definition.id === pair.case)
          ?.definition.family ?? pair.case;
      const cases = families.get(family) ?? new Map<string, PairSample[]>();
      const repetitions = cases.get(pair.case) ?? [];
      repetitions.push(pair);
      cases.set(pair.case, repetitions);
      families.set(family, cases);
    }
    const complete = pairs.filter(
      ({ control, treatment }) => control !== null && treatment !== null,
    );
    const wins = complete.filter(
      ({ control, treatment }) => treatment && !control,
    ).length;
    const losses = complete.filter(
      ({ control, treatment }) => control && !treatment,
    ).length;
    const duration = Statistics.describe(
      pairs.map(({ addedDurationMs }) => addedDurationMs),
    );
    const passedTogether = pairs.filter(
      ({ control, treatment }) => control && treatment,
    ).length;
    const breakdown = [...families].map(([family, cases]) => ({
      family,
      weight: study?.familyWeights?.[family] ?? 1,
      cases: [...cases].map(([id, observations]) => {
        const matched = observations.filter(
          ({ control, treatment }) => control !== null && treatment !== null,
        );
        const mean = (values: number[]) => Statistics.describe(values).mean;
        return {
          case: id,
          planned: observations.length,
          complete: matched.length,
          control: mean(matched.map(({ control }) => Number(control))),
          treatment: mean(matched.map(({ treatment }) => Number(treatment))),
          lower:
            mean(
              observations.map(
                ({ control, treatment }) =>
                  Number(treatment ?? false) - Number(control ?? true),
              ),
            ) ?? -1,
          upper:
            mean(
              observations.map(
                ({ control, treatment }) =>
                  Number(treatment ?? true) - Number(control ?? false),
              ),
            ) ?? 1,
        };
      }),
    }));
    const totalWeight = breakdown.reduce((sum, { weight }) => sum + weight, 0);
    const weighted = (
      key: "lower" | "upper" | "control" | "treatment",
    ): number | null => {
      let sum = 0;
      let weightSeen = 0;
      for (const { cases, weight } of breakdown) {
        const mean = Statistics.describe(
          cases.map((sample) => sample[key]),
        ).mean;
        if (mean !== null) {
          sum += weight * mean;
          weightSeen += weight;
        }
      }
      return weightSeen ? sum / weightSeen : null;
    };
    const lower = weighted("lower");
    const upper = weighted("upper");
    const control = weighted("control");
    const treatment = weighted("treatment");
    const confidence = study?.confidence ?? 0.95;
    const squaredWeights = breakdown.reduce(
      (sum, { weight }) => sum + (weight / totalWeight) ** 2,
      0,
    );
    const radius = (tails: number) =>
      Math.sqrt(2 * squaredWeights * Math.log(tails / (1 - confidence)));
    const interval =
      lower !== null && upper !== null && families.size > 1
        ? [Math.max(-1, lower - radius(2)), Math.min(1, upper + radius(2))]
        : null;
    const limitations: string[] = [];
    if (!study)
      limitations.push("A benefit and effort decision was not frozen");
    if (!eligible || plan.experiment.placebo)
      limitations.push("The observations are exploratory or incompatible");
    if (study && families.size < study.minimumFamilies)
      limitations.push("The prespecified family count is incomplete");
    if (
      study &&
      pairs.some(
        ({ scheduledFirst, startedFirst }) =>
          scheduledFirst === null || startedFirst !== scheduledFirst,
      )
    )
      limitations.push(
        "Observed dispatch order is missing or differs from the frozen assignment",
      );
    if (!passedTogether || passedTogether !== duration.count)
      limitations.push(
        "Measured duration is unavailable for some or all matched survivors",
      );
    let decision = "inconclusive";
    if (
      study &&
      !limitations.length &&
      lower !== null &&
      interval &&
      duration.mean !== null
    ) {
      const lowerConfidence = Math.max(-1, lower - radius(1));
      const benefit =
        study.decision === "equivalence"
          ? (interval[0] ?? -1) > -study.margin &&
            (interval[1] ?? 1) < study.margin
          : study.decision === "superiority"
            ? lowerConfidence > study.margin
            : lowerConfidence > -study.margin;
      decision =
        duration.mean > study.maximumAddedDurationMs
          ? "duration-limit-exceeded"
          : benefit
            ? "meets-frozen-rule"
            : "effect-margin-unestablished";
    }
    return {
      planned: pairs.length,
      complete: complete.length,
      unresolved: pairs.length - complete.length,
      wins,
      losses,
      ties: complete.length - wins - losses,
      matchedPassRates: { control, treatment },
      absoluteDifference:
        control !== null && treatment !== null ? treatment - control : null,
      relativePassRate:
        control && treatment !== null ? treatment / control : null,
      relativeRateUnavailable:
        control === 0
          ? "zero-control-rate"
          : control === null
            ? "no-complete-pairs"
            : null,
      missingOutcomeBounds: lower === null ? null : [lower, upper],
      interval,
      confidence,
      intervalAssumption:
        "Hoeffding bound using independent family blocks and the extremes of unresolved outcomes.",
      conditionalAddedDurationMs: {
        ...duration,
        matchedSurvivors: passedTogether,
      },
      assignedOrder: pairs.map(
        ({ case: id, repetition, scheduledFirst, startedFirst }) => ({
          case: id,
          repetition,
          scheduledFirst,
          startedFirst,
        }),
      ),
      families: breakdown,
      decision,
      limitations,
    };
  }

  public static eligible(
    plan: Plan,
    started: string | null,
    ended: string | null,
  ): boolean {
    const { study } = plan.experiment;
    return Boolean(
      study &&
      started &&
      ended &&
      plan.ordering === "matched" &&
      plan.profile.limit.agentConcurrency === 1 &&
      plan.datasets.every(
        ({ definition }) =>
          definition.category === "validation" &&
          definition.review.status === "reviewed" &&
          definition.selection?.population === study.population &&
          Date.parse(definition.selection.frozenAt) <= Date.parse(started),
      ) &&
      plan.cases.every(
        ({ definition }) => definition.review.status === "reviewed",
      ) &&
      Date.parse(started) >= Date.parse(study.window.starts) &&
      Date.parse(ended) <= Date.parse(study.window.ends),
    );
  }
}
