import type { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import type { SecretRedaction } from "../../evidence/application/artifacts.port.js";
import type { Attempt } from "../../execution/domain/records.schema.js";
import type { FrozenFile, Plan } from "../../experiment/domain/plan.schema.js";
import type { SemanticCriterion } from "../../experiment/domain/semantic-policy.js";
import {
  SemanticJudgment,
  semanticCommandSchema,
} from "../domain/semantic-judgment.js";
import type { BlindedPacket } from "../domain/semantic-judgment.js";
import { GradingEngine } from "./grading-engine.js";

export class BlindedEvidence {
  private constructor() {}

  public static capture(
    criterion: SemanticCriterion,
    attempt: Attempt,
    predecessor: readonly FrozenFile[],
  ): { packet: BlindedPacket; complete: boolean } {
    return this.project(
      criterion,
      attempt.snapshot ?? [],
      predecessor,
      GradingEngine.references(attempt),
      criterion.scope.traceCommands
        ? this.#trace(attempt, criterion.scope.traceCommands).commands
        : [],
      attempt.agent.traceComplete,
    );
  }

  public static project(
    criterion: SemanticCriterion,
    snapshot: readonly FrozenFile[],
    predecessor: readonly FrozenFile[],
    available: ReadonlySet<string>,
    commands: readonly z.output<typeof semanticCommandSchema>[],
    traceComplete: boolean,
  ): { packet: BlindedPacket; complete: boolean } {
    const { scope, grader, task, contracts } = criterion;
    const supports = (path: string) =>
      scope.supportingPaths.some(
        (allowed) => path === allowed || path.startsWith(allowed + "/"),
      );
    const normalized = Boolean(
      scope.requiredPaths ||
      scope.requiredPredecessorPaths ||
      scope.citationPaths,
    );
    const support = snapshot.map(({ path }) => path).filter(supports);
    const current = [
      ...new Set([...grader.paths, ...(scope.requiredPaths ?? []), ...support]),
    ];
    const inherited = scope.includePredecessor
      ? [
          ...new Set([
            ...(scope.requiredPredecessorPaths ?? []),
            ...predecessor
              .map(({ path }) => path)
              .filter((path) => supports(path) || grader.paths.includes(path)),
          ]),
        ]
      : [];
    const files = GradingEngine.evidence(
      { snapshot: [...snapshot] },
      normalized ? current.sort(CanonicalJson.compare) : current,
    );
    const before = GradingEngine.evidence(
      { snapshot: [...predecessor] },
      normalized ? inherited.sort(CanonicalJson.compare) : inherited,
    ).map(({ ref, content }) => ({ ref: "before/" + ref.slice(5), content }));
    const publicContracts = this.contracts(criterion);
    const trace = scope.traceCommands
      ? traceComplete &&
        scope.traceCommands.every((name) =>
          commands.some(({ command }) => command === name),
        )
      : true;
    const present = new Set(files.map(({ ref }) => ref));
    const passedPaths = normalized
      ? current.every((path) => present.has("file/" + path)) &&
        before.length === inherited.length
      : grader.paths.every((path) => present.has("file/" + path));
    return {
      packet: {
        task,
        publicContracts,
        before,
        files,
        ...(scope.traceCommands && trace
          ? { execution: this.execution(commands) }
          : {}),
      },
      complete:
        passedPaths &&
        grader.evidence.every(
          (ref) => available.has(ref) || present.has(ref),
        ) &&
        publicContracts.length === contracts.length &&
        (!scope.includePredecessor || before.length > 0) &&
        trace,
    };
  }

  public static contracts(criterion: SemanticCriterion) {
    return GradingEngine.evidence(
      { snapshot: [...criterion.contracts] },
      criterion.contracts.map(({ path }) => path),
    ).map(({ ref, content }) => ({ ref: "contract/" + ref.slice(5), content }));
  }

  public static permitted(
    text: string,
    plan: Plan,
    redactor: SecretRedaction,
    extra: readonly string[] = [],
  ): boolean {
    if (redactor.clean(text) !== text) return false;
    const forbidden = [
      ...plan.experiment.variants.flatMap(({ id, intervention }) => [
        id,
        intervention,
      ]),
      plan.experiment.objective,
      plan.profile.agent.model,
      plan.digest,
      ...extra,
    ];
    return !forbidden.some((value) => {
      if (!value) return false;
      const label = JSON.stringify(value)
        .slice(1, -1)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp("(?<![a-z0-9])" + label + "(?![a-z0-9])", "iu").test(
        text,
      );
    });
  }

  public static execution(
    commands: readonly z.output<typeof semanticCommandSchema>[],
  ) {
    return commands.length
      ? [{ ref: "trace", content: JSON.stringify(commands) }]
      : [];
  }

  static #trace(attempt: Attempt, allowed: readonly string[]) {
    const commands = (attempt.agent.events ?? []).flatMap(
      ({ kind, details }) => {
        if (kind !== "command" || typeof details["command"] !== "string")
          return [];
        const direct = SemanticJudgment.directCommand(details["command"]);
        if (!allowed.includes(direct)) return [];
        const commandRecord = semanticCommandSchema.safeParse({
          command: direct,
          exitCode: details["exit_code"],
          output: details["aggregated_output"],
        });
        return commandRecord.success ? [commandRecord.data] : [];
      },
    );
    return { commands };
  }

  public static digest(packet: BlindedPacket): string {
    return CanonicalJson.digest(packet);
  }
}
