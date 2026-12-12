import type { SemanticResourceUsage } from "../../grading/domain/semantic-judgment.js";
import type { Stored } from "../../evidence/application/artifacts.port.js";
import type { Budget } from "../../execution/domain/budget.js";
import type { RunId } from "../../execution/application/ports.js";
import type {
  Attempt,
  Failure,
  Grade,
  Usage,
} from "../../execution/domain/records.schema.js";
import { ResourceUsage } from "../../execution/domain/usage.js";
import { LongitudinalPlan } from "../../experiment/domain/longitudinal-plan.js";
import type {
  Predecessor,
  Stage,
} from "../../experiment/domain/longitudinal-plan.js";
import type {
  Plan,
  PlannedTrial,
} from "../../experiment/domain/plan.schema.js";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { PairedEffects } from "./paired-effects.js";

type StageOutcome =
  | "not-started"
  | "not-reached"
  | "running"
  | "passed"
  | "engineering-failure"
  | "infrastructure-failure"
  | "grading-error"
  | "missing-evidence"
  | "pending-assessment"
  | "contaminated"
  | "indeterminate";

export interface StageObservation {
  readonly stage: Stage;
  readonly outcome: StageOutcome;
  readonly run: RunId | null;
  readonly plan: string | null;
  readonly trial: string | null;
  readonly predecessor: Predecessor;
  readonly inputSnapshot: string | null;
  readonly outputSnapshot: string | null;
  readonly attempt: string | null;
  readonly seal: string | null;
  readonly attempted: boolean;
  readonly execution: Attempt["agent"]["status"] | null;
  readonly started?: string;
  readonly ended?: string;
  readonly failure: Failure | null;
  readonly evidenceError: Failure | null;
  readonly session: string | null;
  readonly workspace: string | null;
  readonly model: string | null;
  readonly reasoning: string | null;
  readonly exposure: {
    readonly configured: readonly string[];
    readonly available: readonly string[] | null;
    readonly explicitInvocationConfigured: boolean;
    readonly observedAccess: readonly number[];
    readonly adherence:
      "not-assessed" | "aligned-on-reviewed-criteria" | "departure-observed";
  };
  readonly grades: readonly Grade[];
  readonly reviews: readonly string[];
  readonly usage: Usage;
  readonly uncachedInputTokens: number | null;
}

type Effort = Usage & {
  readonly uncachedInputTokens: number | null;
  readonly attempts: number;
};

export interface TrajectoryObservation {
  readonly id: string;
  readonly case: string;
  readonly repetition: number;
  readonly variant: string;
  readonly initialSnapshot: string;
  readonly admitted: boolean;
  readonly outcome: StageOutcome | "pending" | "unadmitted";
  readonly stages: readonly StageObservation[];
  readonly effort: {
    readonly initial: Effort;
    readonly extension: Effort;
    readonly requirementChange: Effort;
    readonly followUp: Effort;
    readonly lifecycle: Effort;
  };
}

export class LongitudinalReport {
  private constructor() {}

  public static empty(stage: Stage, outcome: StageOutcome): StageObservation {
    return {
      stage,
      outcome,
      run: null,
      plan: null,
      trial: null,
      predecessor: null,
      inputSnapshot: null,
      outputSnapshot: null,
      attempt: null,
      seal: null,
      attempted: false,
      execution: null,
      failure: null,
      evidenceError: null,
      session: null,
      workspace: null,
      model: null,
      reasoning: null,
      exposure: {
        configured: [],
        available: null,
        explicitInvocationConfigured: false,
        observedAccess: [],
        adherence: "not-assessed",
      },
      grades: [],
      reviews: [],
      usage: ResourceUsage.empty(),
      uncachedInputTokens: null,
    };
  }

  public static attempt(
    base: StageObservation,
    attempt: Stored<Attempt> | undefined,
    trial: PlannedTrial,
  ): StageObservation {
    const exposure = {
      ...base.exposure,
      configured: trial.skillDigests,
      explicitInvocationConfigured:
        trial.routing === "explicit" && trial.skillDigests.length > 0,
    };
    if (!attempt) return { ...base, exposure };
    const { agent, snapshot, workspace, evidenceError } = attempt.value;
    const inventory = agent.events.find(
      ({ providerType }) => providerType === "harness.skills",
    );
    const available = inventory?.details["available"];
    return {
      ...base,
      attempt: attempt.sha256,
      workspace,
      evidenceError,
      execution: agent.status,
      session: agent.session,
      model: agent.effectiveModel,
      reasoning: agent.effectiveReasoning,
      usage: agent.usage,
      uncachedInputTokens: this.#uncached(agent.usage),
      outputSnapshot: snapshot ? CanonicalJson.digest(snapshot) : null,
      exposure: {
        ...exposure,
        available:
          Array.isArray(available) &&
          available.every((id) => typeof id === "string")
            ? available
            : null,
        observedAccess: agent.events
          .filter(({ kind }) => kind === "skill-access")
          .map(({ index }) => index),
      },
    };
  }

  public static trajectory(
    trial: PlannedTrial,
    initialSnapshot: string,
    admitted: boolean,
    stages: readonly StageObservation[],
  ): TrajectoryObservation {
    const unmet = stages.find(({ outcome }) => outcome !== "passed");
    const outcome = !admitted
      ? "unadmitted"
      : unmet?.outcome === "not-started" ||
          unmet?.outcome === "running" ||
          unmet?.outcome === "pending-assessment"
        ? "pending"
        : (unmet?.outcome ?? "passed");
    return {
      id: trial.id,
      case: trial.case,
      repetition: trial.repetition,
      variant: trial.variant,
      initialSnapshot,
      admitted,
      outcome,
      stages,
      effort: {
        initial: this.#effort(stages.slice(0, 1)),
        extension: this.#effort(stages.slice(1, 2)),
        requirementChange: this.#effort(stages.slice(2)),
        followUp: this.#effort(stages.slice(1)),
        lifecycle: this.#effort(stages),
      },
    };
  }

  public static build(
    run: string,
    plan: Plan,
    observed: readonly TrajectoryObservation[],
    budget: Budget["status"],
    judgeProgramme?: SemanticResourceUsage,
  ) {
    const trajectories = observed.map((trajectory) => ({
      ...trajectory,
      stages: trajectory.stages.map((stage): StageObservation => {
        const practice = stage.grades.filter(
          ({ id, kind }) =>
            kind === "human-review" &&
            [
              "rule-ownership",
              "cohesion-and-naming",
              "proportionality",
            ].includes(id),
        );
        const adherence = practice.some(({ verdict }) => verdict === "fail")
          ? "departure-observed"
          : practice.length === 3 &&
              practice.every(({ verdict }) => verdict === "pass")
            ? "aligned-on-reviewed-criteria"
            : "not-assessed";
        return { ...stage, exposure: { ...stage.exposure, adherence } };
      }),
    }));
    const results = new Map(
      trajectories.map((trajectory) => [trajectory.id, trajectory]),
    );
    const observations = trajectories.flatMap(({ stages }) =>
      stages.filter(({ attempted }) => attempted),
    );
    this.verifySessions(observations, plan);
    const pairs = LongitudinalPlan.pairs(plan).map(([first, second]) => {
      const arms = [results.get(first.id)!, results.get(second.id)!];
      const baseline = arms.find(({ variant }) => variant === "baseline")!;
      const treatment = arms.find(({ variant }) => variant === "treatment")!;
      const conclusive = arms.every(
        ({ outcome }) =>
          outcome === "passed" || outcome === "engineering-failure",
      );
      const comparison = !conclusive
        ? "incomplete"
        : baseline.outcome === treatment.outcome
          ? "tie"
          : treatment.outcome === "passed"
            ? "win"
            : "loss";
      const bothPassed = (index: number) =>
        arms.every(({ stages }) => stages[index]?.outcome === "passed");
      return {
        case: first.case,
        repetition: first.repetition,
        first: first.variant,
        initialSnapshot: baseline.initialSnapshot,
        baseline: baseline.id,
        treatment: treatment.id,
        comparison,
        conditionalTreatmentMinusBaseline: {
          initial: bothPassed(0)
            ? this.#difference(
                baseline.effort.initial,
                treatment.effort.initial,
              )
            : null,
          extension: bothPassed(1)
            ? this.#difference(
                baseline.effort.extension,
                treatment.effort.extension,
              )
            : null,
          requirementChange: bothPassed(2)
            ? this.#difference(
                baseline.effort.requirementChange,
                treatment.effort.requirementChange,
              )
            : null,
          followUp: bothPassed(2)
            ? this.#difference(
                baseline.effort.followUp,
                treatment.effort.followUp,
              )
            : null,
          lifecycle: bothPassed(2)
            ? this.#difference(
                baseline.effort.lifecycle,
                treatment.effort.lifecycle,
              )
            : null,
        },
      };
    });
    const estimate = plan.profile.budget;
    const observedCharge = observations.reduce(
      (sum, stage) =>
        sum +
        (ResourceUsage.measured(stage.usage, estimate) ??
          (estimate.mode === "estimated" ? estimate.perOperation : 0)),
      0,
    );
    const pairedEffects =
      plan.longitudinal?.version === 2
        ? PairedEffects.build(
            plan,
            pairs.map((pair) => {
              const control = results.get(pair.baseline);
              const treatment = results.get(pair.treatment);
              const outcome = (
                trajectory: TrajectoryObservation | undefined,
              ) =>
                trajectory?.outcome === "passed"
                  ? true
                  : trajectory?.outcome === "engineering-failure"
                    ? false
                    : null;
              const startA = control?.stages[0]?.started;
              const startB = treatment?.stages[0]?.started;
              return {
                case: pair.case,
                repetition: pair.repetition,
                control: outcome(control),
                treatment: outcome(treatment),
                addedDurationMs:
                  pair.conditionalTreatmentMinusBaseline.lifecycle
                    ?.durationMs ?? null,
                scheduledFirst:
                  pair.first === "baseline" ? "control" : "treatment",
                startedFirst:
                  startA && startB && startA !== startB
                    ? startA < startB
                      ? "control"
                      : "treatment"
                    : null,
              };
            }),
            false,
          )
        : null;
    return {
      schemaVersion: 1,
      record: "longitudinal-summary",
      ...(judgeProgramme ? { judgeProgramme } : {}),
      run,
      plan: plan.digest,
      assignedTrajectories: plan.trials.length,
      plannedStages: plan.trials.length * 3,
      maxAgentAttempts: plan.profile.limit.maxAttempts,
      attemptedStages: observations.length,
      budget: {
        mode: estimate.mode,
        unit: estimate.mode === "estimated" ? estimate.unit : null,
        limit: estimate.mode === "estimated" ? estimate.limit : null,
        estimatedPerStage:
          estimate.mode === "estimated" ? estimate.perOperation : null,
        observedCharge,
        reservedForUnreachedStages: budget.spent - observedCharge,
        overshoot:
          estimate.mode === "estimated"
            ? Math.max(0, observedCharge - estimate.limit)
            : 0,
      },
      programmeEffort: this.#effort(observations),
      pairs,
      ...(pairedEffects && { pairedEffects }),
      trajectories,
      comparisons: {
        wins: pairs.filter(({ comparison }) => comparison === "win").length,
        losses: pairs.filter(({ comparison }) => comparison === "loss").length,
        ties: pairs.filter(({ comparison }) => comparison === "tie").length,
        incomplete: pairs.filter(
          ({ comparison }) => comparison === "incomplete",
        ).length,
      },
      correctiveWorkRule:
        "Repair of an inherited defect, reconciliation of inconsistent behavior, correction of misleading operational guidance, or restoration of a previously violated contract. Routine delivery of the new requirement is excluded.",
    };
  }

  public static verifySessions(
    observations: readonly StageObservation[],
    plan: Plan,
  ) {
    const sessions = new Set<string>();
    const workspaces = new Set<string>();
    for (const stage of observations) {
      if (
        (stage.workspace && workspaces.has(stage.workspace)) ||
        (stage.session && sessions.has(stage.session)) ||
        (stage.execution === "succeeded" &&
          (!stage.session ||
            !stage.workspace ||
            (plan.profile.agent.adapter === "codex" &&
              (stage.model !== plan.profile.agent.model ||
                stage.reasoning !== plan.profile.agent.reasoning ||
                CanonicalJson.digest(stage.exposure.available) !==
                  CanonicalJson.digest(
                    plan.skills
                      .filter(({ digest }) =>
                        stage.exposure.configured.includes(digest),
                      )
                      .map(({ id }) => id),
                  )))))
      ) {
        throw new EvaluationFault(
          "evidence",
          "LONGITUDINAL_SESSION_MISMATCH",
          "Stage evidence cannot establish fresh workspaces, sessions, and the frozen model configuration",
        );
      }
      if (stage.session) sessions.add(stage.session);
      if (stage.workspace) workspaces.add(stage.workspace);
    }
  }

  static #uncached({ inputTokens, cachedInputTokens }: Usage): number | null {
    return inputTokens !== null &&
      cachedInputTokens !== null &&
      cachedInputTokens <= inputTokens
      ? inputTokens - cachedInputTokens
      : null;
  }

  static #effort(stages: readonly StageObservation[]): Effort {
    const attempted = stages.filter(({ attempted: value }) => value);
    const usage = ResourceUsage.total(attempted.map(({ usage }) => usage));
    return {
      ...usage,
      uncachedInputTokens: this.#uncached(usage),
      attempts: attempted.length,
    };
  }

  static #difference(baseline: Effort, treatment: Effort) {
    const difference = (key: keyof Effort) => {
      const left = baseline[key];
      const right = treatment[key];
      return left === null ||
        left === undefined ||
        right === null ||
        right === undefined
        ? null
        : right - left;
    };
    return {
      durationMs: difference("durationMs"),
      inputTokens: difference("inputTokens"),
      cachedInputTokens: difference("cachedInputTokens"),
      uncachedInputTokens: difference("uncachedInputTokens"),
      outputTokens: difference("outputTokens"),
      toolCalls: difference("toolCalls"),
      commands: difference("commands"),
      costMicros: difference("costMicros"),
    };
  }
}
