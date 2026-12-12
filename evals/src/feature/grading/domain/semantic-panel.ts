import type {
  SemanticCompletion,
  SemanticOutput,
} from "./semantic-judgment.js";

export class SemanticPanel {
  private constructor() {}

  public static needsAdjudication(
    first: SemanticCompletion | null,
    second: SemanticCompletion | null,
  ): boolean {
    return Boolean(
      first?.output &&
      second?.output &&
      first.responseId !== second.responseId &&
      first.output.verdict !== second.output.verdict,
    );
  }

  public static agree(
    first: SemanticCompletion | null,
    others: readonly (SemanticCompletion | null)[],
  ): SemanticOutput[] {
    const seen = new Set<string>();
    const valid = [first, ...others].flatMap((record) => {
      if (!record?.output || !record.responseId || seen.has(record.responseId))
        return [];
      seen.add(record.responseId);
      return [record.output];
    });
    if (!others.length) return valid;
    for (const verdict of ["pass", "fail"] as const) {
      // Only a unique agreeing pair can exist in a panel of three.
      const matching = valid.filter((vote) => vote.verdict === verdict);
      if (matching.length >= 2) return matching;
    }
    return [];
  }
}
