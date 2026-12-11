import type { Usage } from "./records.schema.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";

export class ResourceUsage {
  private constructor() {}

  public static empty(): Usage {
    return {
      durationMs: null,
      inputTokens: null,
      outputTokens: null,
      cachedInputTokens: null,
      reasoningTokens: null,
      providerTotalTokens: null,
      providerCalls: null,
      costMicros: null,
      turns: null,
      toolCalls: null,
      commands: null,
    };
  }

  public static total(values: readonly Usage[]): Usage {
    const total = (key: keyof Usage): number | null => {
      if (!values.length) return null;
      let sum = 0;
      for (const usage of values) {
        const value = usage[key];
        if (value === null || value === undefined) return null;
        sum += value;
      }
      return sum;
    };
    return {
      durationMs: total("durationMs"),
      inputTokens: total("inputTokens"),
      outputTokens: total("outputTokens"),
      cachedInputTokens: total("cachedInputTokens"),
      reasoningTokens: total("reasoningTokens"),
      providerTotalTokens: total("providerTotalTokens"),
      providerCalls: total("providerCalls"),
      costMicros: total("costMicros"),
      turns: total("turns"),
      toolCalls: total("toolCalls"),
      commands: total("commands"),
    };
  }

  public static measured(
    usage: Usage,
    budget: Profile["budget"],
  ): number | null {
    if (budget.mode !== "estimated") return null;
    if (budget.unit === "usd-micros" && usage.costMicros !== null)
      return usage.costMicros;
    const splitTotal =
      usage.inputTokens === null || usage.outputTokens === null
        ? null
        : usage.inputTokens + usage.outputTokens;
    const reported = usage.providerTotalTokens ?? null;
    if (budget.unit === "tokens") {
      if (splitTotal === null) return reported;
      if (reported === null) return splitTotal;
      return Math.max(reported, splitTotal);
    }
    if (
      usage.inputTokens === null ||
      usage.outputTokens === null ||
      (reported !== null && reported > 0 && reported !== splitTotal) ||
      usage.cachedInputTokens === null ||
      usage.cachedInputTokens > usage.inputTokens
    )
      return null;
    const cached = usage.cachedInputTokens;
    const price = budget.pricing;
    return Math.ceil(
      ((usage.inputTokens - cached) * price.inputMicrosPerMillion +
        cached * price.cachedInputMicrosPerMillion +
        usage.outputTokens * price.outputMicrosPerMillion) /
        1_000_000,
    );
  }
}
