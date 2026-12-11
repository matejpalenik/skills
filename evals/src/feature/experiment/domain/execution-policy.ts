import { EvaluationFault } from "../../../shared/fault.js";
import { toolchain } from "../../catalogue/domain/case.schema.js";
import type { Toolchain } from "../../catalogue/domain/case.schema.js";
import type { Profile } from "./profile.schema.js";

export class ExecutionPolicy {
  private constructor() {}

  public static verifyToolchains(
    profile: Profile,
    requirements: ReadonlySet<Toolchain>,
  ): void {
    const supported: readonly Toolchain[] =
      profile.agent.sandbox === "oci"
        ? toolchain.options
        : profile.agent.sandbox === "seatbelt"
          ? ["node"]
          : [];
    const missing = [...requirements]
      .filter((tool) => !supported.includes(tool))
      .sort();
    if (missing.length)
      throw new EvaluationFault(
        "environment",
        "TOOLCHAIN_INCOMPATIBLE",
        profile.agent.sandbox +
          " cannot execute the declared toolchain: " +
          missing.join(", "),
      );
  }

  public static validate(profile: Profile): void {
    if (profile.budget.mode === "strict") {
      throw new EvaluationFault(
        "budget",
        "STRICT_LIMIT_UNSUPPORTED",
        "Strict provider budgets cannot be guaranteed by these adapters",
      );
    }
    if (
      profile.agent.adapter === "codex" &&
      profile.agent.sandbox === "seatbelt" &&
      profile.budget.mode === "estimated" &&
      profile.budget.unit === "usd-micros"
    )
      throw new EvaluationFault(
        "budget",
        "SUBSCRIPTION_COST_UNAVAILABLE",
        "Native ChatGPT Codex supports a token estimate without per-token billing",
      );
    if (
      profile.budget.mode === "estimated" &&
      profile.budget.perOperation > profile.budget.limit
    ) {
      throw new EvaluationFault(
        "budget",
        "RESERVATION_EXCEEDS_BUDGET",
        "The estimated reserve for one operation exceeds the total budget",
      );
    }
    if (
      profile.agent.adapter === "codex" &&
      (profile.agent.sandbox === "portable-trusted" || !profile.agent.model)
    ) {
      throw new EvaluationFault(
        "configuration",
        "LIVE_ISOLATION_REQUIRED",
        "Codex requires OCI or macOS Seatbelt isolation and an explicit model",
      );
    }
    if (profile.agent.sandbox === "seatbelt" && profile.agent.image) {
      throw new EvaluationFault(
        "configuration",
        "UNEXPECTED_IMAGE",
        "The macOS Seatbelt profile does not use a worker image",
      );
    }
    if (profile.agent.sandbox === "oci" && !profile.agent.image) {
      throw new EvaluationFault(
        "configuration",
        "IMAGE_REQUIRED",
        "OCI execution requires an exact local image ID",
      );
    }
    if (profile.judge.mode === "promptfoo" && !profile.judge.model) {
      throw new EvaluationFault(
        "configuration",
        "JUDGE_MODEL_REQUIRED",
        "Promptfoo requires an explicit judge model",
      );
    }
    for (const model of [profile.agent.model, profile.judge.model]) {
      if (model !== null && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(model)) {
        throw new EvaluationFault(
          "configuration",
          "INVALID_MODEL_ID",
          "Use an explicit OpenAI model ID",
        );
      }
    }
  }

  public static fixturePath(path: string): boolean {
    return path
      .split("/")
      .every(
        (part) =>
          ![".git", ".agents", ".codex", "node_modules", ".mcp.json"].includes(
            part,
          ) && !part.startsWith(".env"),
      );
  }
}
