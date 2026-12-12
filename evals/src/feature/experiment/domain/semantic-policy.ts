import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import type {
  GraderDefinition,
  Rubric,
} from "../../catalogue/domain/case.schema.js";
import type { FrozenFile, Plan } from "./plan.schema.js";
import { semanticProtocol } from "../../grading/domain/semantic-protocol.js";
import type {
  QualificationReceipt,
  SemanticPolicy,
  SemanticScope,
} from "./semantic-policy.schema.js";
import { ExecutionPolicy } from "./execution-policy.js";

export type SemanticGrader = Extract<
  GraderDefinition,
  { kind: "human" | "rubric" }
>;
export interface SemanticCriterion {
  readonly scope: SemanticScope;
  readonly grader: SemanticGrader;
  readonly rubric: Rubric;
  readonly task: string;
  readonly contracts: readonly FrozenFile[];
}

export class SemanticAdmission {
  private constructor() {}

  public static key(
    scope: Pick<SemanticScope, "case" | "stage" | "criterion">,
  ): string {
    return CanonicalJson.digest([scope.case, scope.stage, scope.criterion]);
  }

  public static criterion(plan: Plan, scope: SemanticScope): SemanticCriterion {
    const entry = plan.cases.find(
      ({ definition }) => definition.id === scope.case,
    );
    const longitudinal = Boolean(entry?.followUps);
    const followUp =
      scope.stage >= 2 ? entry?.followUps?.[scope.stage - 2] : undefined;
    const source = scope.stage >= 2 ? followUp : entry;
    const definition =
      scope.stage >= 2
        ? entry?.definition.followUps?.[scope.stage - 2]
        : entry?.definition;
    const grader = definition?.graders.find(({ id }) => id === scope.criterion);
    const rubric = source?.rubrics[scope.criterion];
    if (
      !entry ||
      !source ||
      !rubric ||
      rubric.criterion !== scope.criterion ||
      (scope.stage === 0) === longitudinal ||
      (scope.includePredecessor && scope.stage < 2) ||
      (grader?.kind !== "human" && grader?.kind !== "rubric") ||
      grader.evidence.includes("trace") !== Boolean(scope.traceCommands) ||
      grader.evidence.some(
        (ref) =>
          ref !== "files" &&
          ref !== "trace" &&
          !grader.paths.some((path) => ref === "file/" + path),
      ) ||
      (scope.traceCommands &&
        new Set(scope.traceCommands).size !== scope.traceCommands.length)
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_SCOPE_INVALID",
        "The scope must select a frozen semantic rubric and declare the exact public commands for required trace evidence",
      );
    const contracts = scope.publicContracts.map((path) => {
      const file = entry.fixture.find((item) => item.path === path);
      if (!file)
        throw new EvaluationFault(
          "configuration",
          "SEMANTIC_CONTRACT_MISSING",
          "Public contract is absent from the initial fixture: " + path,
        );
      return file;
    });
    for (const paths of [
      scope.publicContracts,
      scope.supportingPaths,
      scope.requiredPaths ?? [],
      scope.requiredPredecessorPaths ?? [],
      scope.citationPaths ?? [],
      grader.paths,
    ]) {
      if (
        new Set(paths).size !== paths.length ||
        paths.some((path) => !ExecutionPolicy.fixturePath(path))
      )
        throw new EvaluationFault(
          "configuration",
          "SEMANTIC_PATH_INVALID",
          "Semantic scope contains duplicate or ineligible evidence paths",
        );
    }
    if (
      (!scope.includePredecessor && scope.requiredPredecessorPaths?.length) ||
      scope.citationPaths?.some(
        (path) =>
          !grader.paths.includes(path) && !scope.requiredPaths?.includes(path),
      )
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_SCOPE_INVALID",
        "Citation anchors must be essential current files and predecessor paths require predecessor evidence",
      );
    return { scope, grader, rubric, task: source.task, contracts };
  }

  public static digest(criterion: SemanticCriterion): string {
    return CanonicalJson.digest(criterion);
  }

  public static qualified(receipt: QualificationReceipt): boolean {
    const { metrics, repetitions } = receipt;
    return (
      [
        metrics.positive,
        metrics.defective,
        metrics.alternative,
        metrics.insufficient,
      ].every((count) => count >= repetitions && count % repetitions === 0) &&
      metrics.falsePasses === 0 &&
      metrics.falseFailures === 0 &&
      metrics.insufficientMisses === 0 &&
      metrics.incorrectInsufficient === 0 &&
      metrics.invalid === 0 &&
      metrics.inconsistent === 0
    );
  }

  public static protocol(): string {
    return semanticProtocol;
  }

  public static requireProtocol(policy: SemanticPolicy): void {
    if (policy.protocol !== this.protocol())
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_PROTOCOL_CHANGED",
        "Execution requires the prompt protocol used during qualification",
      );
  }

  public static validate(plan: Plan, policy: SemanticPolicy): void {
    this.validateConfiguration(
      plan,
      policy.judges,
      policy.budget,
      policy.criteria.map(({ scope }) => scope),
    );
    for (const { scope, qualifications } of policy.criteria) {
      const criterion = this.criterion(plan, scope);
      const judges = criterion.grader.required
        ? policy.judges
        : policy.judges.slice(0, 1);
      if (
        qualifications.length !== judges.length ||
        new Set(qualifications.map(({ effectiveModel }) => effectiveModel))
          .size !== judges.length ||
        qualifications.some(
          (receipt, index) =>
            receipt.effectiveModel === plan.profile.agent.model ||
            !this.qualified(receipt) ||
            receipt.protocol !== policy.protocol ||
            receipt.scope !== this.digest(criterion) ||
            receipt.settings !== CanonicalJson.digest(judges[index]),
        )
      )
        throw new EvaluationFault(
          "configuration",
          "SEMANTIC_QUALIFICATION_REQUIRED",
          "Every selected criterion requires matching qualification for its judge configuration: " +
            scope.criterion,
        );
    }
  }

  public static validateConfiguration(
    plan: Plan,
    judges: SemanticPolicy["judges"],
    budget: SemanticPolicy["budget"],
    scopes: readonly SemanticScope[],
    requireMandatory = true,
  ): void {
    const adapter =
      plan.profile.agent.adapter === "scripted"
        ? "scripted"
        : "openai-responses";
    if (
      plan.stageOrigin ||
      plan.profile.judge.mode !== "disabled" ||
      plan.profile.artifacts.visibility !== "local" ||
      plan.datasets.some(
        ({ definition }) => definition.category === "protected-holdout",
      ) ||
      judges.some(
        (judge) =>
          judge.adapter !== adapter || judge.model === plan.profile.agent.model,
      ) ||
      new Set(judges.map(({ model }) => model)).size !== judges.length ||
      budget.reserveUsdMicros > budget.limitUsdMicros
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_PROGRAMME_INVALID",
        "Semantic policies require permitted local evidence, a distinct judge panel and a bounded evaluator budget",
      );

    const keys = new Set<string>();
    for (const scope of scopes) {
      this.criterion(plan, scope);
      const key = this.key(scope);
      if (keys.has(key))
        throw new EvaluationFault(
          "configuration",
          "SEMANTIC_SCOPE_DUPLICATE",
          "A criterion may be configured only once",
        );
      keys.add(key);
    }

    if (!requireMandatory) return;
    for (const { definition } of plan.cases) {
      const lists = [
        definition.graders,
        ...(definition.followUps ?? []).map(({ graders }) => graders),
      ];
      for (const [index, graders] of lists.entries()) {
        const stage = definition.followUps ? ([1, 2, 3] as const)[index] : 0;
        if (stage === undefined) throw new RangeError("Invalid semantic stage");
        for (const { id, kind, required } of graders) {
          if (
            required &&
            (kind === "human" || kind === "rubric") &&
            !keys.has(this.key({ case: definition.id, stage, criterion: id }))
          )
            throw new EvaluationFault(
              "configuration",
              "SEMANTIC_MANDATORY_SCOPE_MISSING",
              "No qualified policy for required criterion: " + id,
            );
        }
      }
    }
  }
}
