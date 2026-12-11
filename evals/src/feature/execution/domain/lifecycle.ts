import { EvaluationFault } from "../../../shared/fault.js";
import type { RunState, TrialStage } from "./records.schema.js";

const trialTransitions: Readonly<Record<TrialStage, readonly TrialStage[]>> = {
  pending: ["preparing", "finalized"],
  preparing: ["executing", "collecting", "finalized"],
  executing: ["collecting"],
  collecting: ["preparing", "grading", "finalized"],
  grading: ["finalized"],
  finalized: [],
};

const runTransitions: Readonly<Record<RunState, readonly RunState[]>> = {
  planned: ["running", "interrupted"],
  running: ["finalizing", "failed", "interrupted"],
  finalizing: ["completed", "cancelled", "failed", "interrupted"],
  completed: [],
  cancelled: ["running"],
  failed: ["running"],
  interrupted: ["running"],
};

export class Lifecycle {
  private constructor() {}

  public static trial(from: TrialStage, to: TrialStage): void {
    if (!trialTransitions[from].includes(to))
      throw new EvaluationFault(
        "persistence",
        "TRIAL_TRANSITION_INVALID",
        from + " -> " + to,
      );
  }

  public static run(from: RunState, to: RunState): void {
    if (!runTransitions[from].includes(to))
      throw new EvaluationFault(
        "persistence",
        "RUN_TRANSITION_INVALID",
        from + " -> " + to,
      );
  }
}
