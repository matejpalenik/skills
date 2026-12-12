import { CanonicalJson } from "../../../shared/canonical.js";
import type { PlannedTrial, ResolvedCase } from "./plan.schema.js";

export class MatchedOrder {
  private constructor() {}

  public static arrange(
    trials: readonly PlannedTrial[],
    cases: readonly ResolvedCase[],
    model: string | null,
    seed: number,
  ): PlannedTrial[] {
    const families = new Map(
      cases.map(({ definition }) => [definition.id, definition.family]),
    );
    const rank = (trial: PlannedTrial): readonly [string, string] => {
      const block = [
        families.get(trial.case),
        trial.case,
        model,
        trial.repetition,
      ];
      return [
        CanonicalJson.digest([seed, "block", ...block]),
        CanonicalJson.digest([seed, "arm", ...block, trial.variant]),
      ];
    };
    const ranked = trials.map((trial) => ({ trial, order: rank(trial) }));
    return ranked
      .sort(
        (a, b) =>
          CanonicalJson.compare(a.order[0], b.order[0]) ||
          CanonicalJson.compare(a.order[1], b.order[1]),
      )
      .map(({ trial }) => trial);
  }
}
