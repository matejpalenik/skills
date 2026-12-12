import { isUtf8 } from "node:buffer";
import { Ajv } from "ajv";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { SemanticJudgment } from "../domain/semantic-judgment.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import type {
  GraderDefinition,
  Rubric,
} from "../../catalogue/domain/case.schema.js";
import type { Attempt, Grade } from "../../execution/domain/records.schema.js";
import type { ResolvedCase } from "../../experiment/domain/plan.schema.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import type {
  CommandVerifier,
  ExecutableGrader,
  ModelJudge,
  ReviewEvidence,
  VerificationObservation,
} from "./grader-ports.js";

type Judgment = Pick<Grade, "verdict" | "score" | "rationale" | "evidence">;
type Context = {
  readonly entry: ResolvedCase;
  readonly attempt: Attempt;
  readonly profile: Profile;
  readonly signal: AbortSignal;
};

export class GradingEngine {
  readonly #verifier: CommandVerifier;
  readonly #judge: ModelJudge;

  public constructor(verifier: CommandVerifier, judge: ModelJudge) {
    this.#verifier = verifier;
    this.#judge = judge;
  }

  public static legacyJudgeEligible(grader: GraderDefinition): boolean {
    return grader.kind === "rubric" && !grader.required;
  }

  public static evidence(
    attempt: Pick<Attempt, "snapshot">,
    paths: readonly string[],
  ): readonly ReviewEvidence[] {
    return paths.flatMap((path) => {
      const file = attempt.snapshot?.find(
        (candidate) => candidate.path === path,
      );
      if (!file) return [];
      const bytes = SafeFiles.bytes(file);
      if (bytes.includes(0) || !isUtf8(bytes)) return [];
      const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return [{ ref: "file/" + path, content }];
    });
  }

  public static reviewEvidence(
    attempt: Attempt,
    grader: Pick<GraderDefinition, "evidence"> & {
      readonly paths: readonly string[];
    },
    supportingPaths: readonly string[],
  ) {
    const required = this.evidence(attempt, grader.paths);
    const available = this.references(attempt);
    const supporting = this.evidence(
      attempt,
      supportingPaths.filter((path) => !grader.paths.includes(path)),
    );
    return {
      complete:
        required.length === grader.paths.length &&
        grader.evidence.every((ref) => available.has(ref)),
      files: [...required, ...supporting],
    };
  }

  public static references(attempt: Attempt): Set<string> {
    return new Set([
      ...(attempt.snapshot
        ? ["files", ...attempt.snapshot.map((file) => "file/" + file.path)]
        : []),
      ...(attempt.changes ? ["changes"] : []),
      ...(attempt.agent.traceComplete ? ["trace"] : []),
      "usage",
    ]);
  }

  public async assess(
    grader: GraderDefinition,
    context: Context,
    judgeAllowed: boolean,
  ): Promise<Grade> {
    const { attempt } = context;
    const base = {
      schemaVersion: 1 as const,
      id: grader.id,
      version: grader.version,
      kind: grader.kind,
      dimension: grader.dimension,
      weight: grader.weight,
      required: grader.required,
      failure: null,
      verifier: [],
      judge: null,
    };
    const available = GradingEngine.references(attempt);
    const needed =
      grader.kind === "trace"
        ? "trace"
        : grader.kind === "resource"
          ? "usage"
          : grader.kind === "changes"
            ? "changes"
            : "files";
    const missing = [...new Set([...grader.evidence, needed])].filter(
      (name) => !available.has(name),
    );
    if (missing.length) {
      return {
        ...base,
        verdict: "insufficient",
        score: null,
        rationale: "Missing evidence: " + missing.join(", "),
        evidence: [],
      };
    }
    const verifier: VerificationObservation[] = [];
    try {
      if (context.signal.aborted)
        throw new EvaluationFault(
          "cancellation",
          "GRADING_CANCELLED",
          "Grading was cancelled",
        );
      if (grader.kind === "human" || grader.kind === "rubric") {
        const rubric = context.entry.rubrics[grader.id];
        if (!rubric)
          throw new EvaluationFault(
            "grading",
            "RUBRIC_MISSING",
            "Planned rubric is missing",
          );
        const evidence = GradingEngine.evidence(attempt, grader.paths);
        if (evidence.length !== grader.paths.length) {
          return {
            ...base,
            verdict: "insufficient",
            score: null,
            rationale: "Rubric evidence is incomplete",
            evidence: evidence.map((item) => item.ref),
          };
        }
        if (!GradingEngine.legacyJudgeEligible(grader) || !judgeAllowed) {
          return {
            ...base,
            verdict: "insufficient",
            score: null,
            rationale:
              grader.kind === "human"
                ? "Human assessment pending"
                : grader.required
                  ? "Mandatory rubric requires qualified panel agreement or an authorized human review"
                  : "Independent model grading unavailable",
            evidence: evidence.map((item) => item.ref),
          };
        }
        return await this.#assessRubric(
          base,
          rubric,
          context,
          evidence,
          grader.threshold,
        );
      }
      const judgment =
        grader.kind === "command" || grader.kind === "tests"
          ? await this.#execute(grader, context, verifier)
          : this.#deterministic(grader, context);
      return { ...base, ...judgment, verifier };
    } catch (error) {
      if (
        error instanceof EvaluationFault &&
        error.code === "OCI_TEARDOWN_UNCONFIRMED"
      )
        throw error;
      const issue = EvaluationFault.from(
        error,
        new EvaluationFault(
          "grading",
          "GRADER_FAILED",
          "Grader could not complete its evaluation",
        ),
      );
      return {
        ...base,
        verdict: "error",
        score: null,
        rationale: issue.message,
        evidence: [],
        verifier,
        failure: {
          category: issue.category,
          code: issue.code,
          message: issue.message,
          retryable: issue.retryable,
        },
      };
    }
  }

  async #assessRubric(
    base: Pick<
      Grade,
      | "schemaVersion"
      | "id"
      | "version"
      | "kind"
      | "dimension"
      | "weight"
      | "required"
      | "failure"
      | "verifier"
    >,
    rubric: Rubric,
    context: Context,
    evidence: readonly ReviewEvidence[],
    threshold: number,
  ): Promise<Grade> {
    const result = await this.#judge.assess({
      ...context,
      owner: context.attempt.run,
      rubric,
      evidence,
    });
    if (result.failure) {
      return {
        ...base,
        verdict: "error",
        score: null,
        rationale: result.failure.message,
        evidence: [],
        judge: result.configuration,
        failure: result.failure,
      };
    }
    const output = result.output;
    const verdict =
      output.verdict === "pass" && (output.score ?? 0) < threshold
        ? "fail"
        : output.verdict;
    return {
      ...base,
      verdict,
      score: output.score,
      rationale: output.rationale,
      evidence: output.evidence,
      judge: result.configuration,
    };
  }

  #deterministic(
    grader: Exclude<
      GraderDefinition,
      { kind: "command" | "tests" | "human" | "rubric" }
    >,
    context: Context,
  ): Judgment {
    const { attempt, entry } = context;
    const success = (
      passed: boolean,
      evidence: string[],
      rationale?: string,
    ): Judgment => ({
      verdict: passed ? "pass" : "fail",
      score: passed ? 1 : 0,
      rationale: rationale ?? (passed ? grader.expected : grader.failure),
      evidence,
    });
    const insufficient = (reason: string): Judgment => ({
      verdict: "insufficient",
      score: null,
      rationale: reason,
      evidence: [],
    });
    const matches = (file: string, scope: string): boolean =>
      file === scope || file.startsWith(scope + "/");
    switch (grader.kind) {
      case "files": {
        const files = new Set(attempt.snapshot?.map((file) => file.path));
        return success(
          grader.present.every((file) => files.has(file)) &&
            grader.absent.every((file) => !files.has(file)),
          ["files"],
        );
      }
      case "changes": {
        const changes = attempt.changes ?? [];
        const bad = changes.filter(
          ({ path }) =>
            grader.forbidden.some((scope) => matches(path, scope)) ||
            (grader.allowed.length !== 0 &&
              !grader.allowed.some((scope) => matches(path, scope))),
        );
        const missing = grader.requiredPaths.filter(
          (path) => !changes.some((change) => matches(change.path, path)),
        );
        return success(
          !bad.length && !missing.length,
          ["changes"],
          bad.length || missing.length
            ? "Out-of-scope paths: " +
                bad.map(({ path }) => path).join(", ") +
                "; missing required edits: " +
                missing.join(", ")
            : undefined,
        );
      }
      case "json": {
        const file = attempt.snapshot?.find(({ path }) => path === grader.path);
        const schema = entry.privateFiles.find(
          ({ path }) => path === grader.schema,
        );
        if (!schema)
          throw new EvaluationFault(
            "grading",
            "SCHEMA_MISSING",
            "Planned JSON schema is missing",
          );
        if (!file)
          return insufficient(
            "Structured document unavailable: " + grader.path,
          );
        const schemaDocument = z
          .union([z.boolean(), z.record(z.string(), z.json())])
          .parse(SafeFiles.json(SafeFiles.bytes(schema)));
        let document: unknown;
        try {
          document = SafeFiles.json(SafeFiles.bytes(file));
        } catch {
          return success(
            false,
            ["file/" + grader.path],
            "Invalid JSON document",
          );
        }
        // Separate Ajv instances prevent one criterion's local schema IDs affecting another.
        const schemaValidator = new Ajv({ strict: true });
        const validate = schemaValidator.compile(schemaDocument);
        const valid = validate(document);
        const rationale = valid
          ? undefined
          : schemaValidator.errorsText(validate.errors, { separator: ", " });
        return success(valid, ["file/" + grader.path], rationale);
      }
      case "trace": {
        const commands =
          typeof grader.command === "string"
            ? [grader.command]
            : (grader.command ?? []);
        const events = attempt.agent.events.filter((event) => {
          const command = event.details["command"];
          return (
            event.kind === grader.event &&
            (grader.skill === undefined ||
              event.details["skill"] === grader.skill) &&
            (grader.tool === undefined ||
              event.details["type"] === grader.tool) &&
            (!grader.completedTests ||
              GradingEngine.#completedTests(
                command,
                event.details["exit_code"],
                event.details["aggregated_output"],
              )) &&
            (commands.length === 0 ||
              (typeof command === "string" &&
                commands.some((pattern) => command.includes(pattern))))
          );
        });
        if (
          grader.event === "skill-access" &&
          events.length === 0 &&
          grader.onUnobservable === "insufficient"
        ) {
          return insufficient(
            "Skill instruction access is not authoritatively observable",
          );
        }
        return success(
          events.length >= grader.minimum &&
            (grader.maximum === undefined || events.length <= grader.maximum),
          ["trace"],
          "Observed matching events: " + events.length,
        );
      }
      case "resource": {
        const usage = attempt.agent.usage[grader.metric];
        return usage === null
          ? insufficient("Metric unavailable: " + grader.metric)
          : success(
              usage <= grader.maximum,
              ["usage"],
              grader.metric +
                " observed " +
                usage +
                " with maximum " +
                grader.maximum,
            );
      }
      case "artifact": {
        const file = attempt.snapshot?.find(({ path }) => path === grader.path);
        if (!file)
          return insufficient("Expected artifact is missing: " + grader.path);
        return success(
          file.bytes >= grader.minimumBytes &&
            (grader.sha256 === undefined || file.sha256 === grader.sha256),
          ["file/" + grader.path],
        );
      }
    }
  }

  async #execute(
    grader: ExecutableGrader,
    context: Context,
    verifier: VerificationObservation[],
  ): Promise<Judgment> {
    const files = context.attempt.snapshot;
    if (!files)
      return {
        verdict: "insufficient",
        score: null,
        rationale: "Workspace snapshot missing",
        evidence: [],
      };
    const resource = grader.resources;
    const resources = context.entry.privateFiles.find(
      ({ path }) => path === resource,
    );
    if (resource && !resources) {
      throw new EvaluationFault(
        "grading",
        "VERIFIER_RESOURCE_MISSING",
        "Verification resource is missing",
      );
    }
    const signal = AbortSignal.any([
      context.signal,
      AbortSignal.timeout(context.profile.limit.graderMs),
    ]);
    const invoke = async (
      args: readonly string[],
      input: string,
      captured = files,
    ): Promise<VerificationObservation> => {
      const result = await this.#verifier.invoke({
        profile: context.profile,
        owner: context.attempt.run,
        files: captured,
        resources,
        invocation: {
          tool: grader.invocation.tool,
          args: [...grader.invocation.args, ...args],
        },
        input,
        signal,
      });
      verifier.push(result);
      if (
        result.status !== "exited" ||
        result.redacted ||
        result.exit === 125 ||
        result.exit === 126 ||
        result.exit === 127
      ) {
        throw new EvaluationFault(
          "grading",
          "VERIFIER_INCOMPLETE",
          "Verification subprocess could not provide complete independent evidence",
        );
      }
      return result;
    };
    let failed: string | null = null;
    if (grader.kind === "command") {
      const output = await invoke([], grader.input ?? "");
      if (
        output.exit !== grader.exit ||
        (grader.stdout !== undefined &&
          output.stdout.trim() !== grader.stdout.trim())
      )
        failed = grader.failure;
    } else {
      for (const probe of grader.probes) {
        const replacements = new Map(
          probe.replacements.map(({ target, resource }) => {
            const file = context.entry.privateFiles.find(
              ({ path }) => path === resource,
            );
            if (!file)
              throw new EvaluationFault(
                "grading",
                "REPLACEMENT_MISSING",
                "Planned test replacement is missing",
              );
            return [target, { ...file, path: target }];
          }),
        );
        const output = await invoke(
          probe.args,
          probe.input,
          files.map((file) => replacements.get(file.path) ?? file),
        );
        try {
          if (
            output.exit !== probe.exit ||
            (probe.tap === "nonempty-pass" &&
              !/^# pass [1-9]\d*[ \t]*$/mu.test(output.stdout)) ||
            (probe.tap === "assertion-failure" &&
              !/^[ \t]+code: 'ERR_ASSERTION'[ \t]*$/mu.test(output.stdout)) ||
            (probe.expected !== undefined &&
              CanonicalJson.digest(JSON.parse(output.stdout)) !==
                CanonicalJson.digest(probe.expected))
          )
            failed = probe.id;
        } catch {
          failed = probe.id;
        }
        if (failed) break;
      }
    }
    const evidence = verifier.map(
      (_, index) => "verify/" + grader.id + "/" + String(index + 1),
    );
    return failed
      ? {
          verdict: "fail",
          score: 0,
          rationale: "Independent check failed: " + failed,
          evidence,
        }
      : { verdict: "pass", score: 1, rationale: grader.expected, evidence };
  }

  static #completedTests(
    command: unknown,
    exit: unknown,
    output: unknown,
  ): boolean {
    if (typeof command !== "string" || exit !== 0 || typeof output !== "string")
      return false;
    const direct = SemanticJudgment.directCommand(command);
    const tokens = direct.split(/\s+/u);
    return (
      /^(?:\/[\w./+-]+\/)?node$/u.test(tokens[0] ?? "") &&
      tokens.every((token) => /^[\w./@=,+-]+$/u.test(token)) &&
      (tokens.includes("--test") ||
        tokens
          .slice(1)
          .some((token) =>
            /^(?:@project\/|\.\/)?tests?\/[\w./-]+\.(?:test|spec)\.[cm]?js$/u.test(
              token,
            ),
          )) &&
      /^(?:#|ℹ) pass [1-9]\d*[ \t]*$/mu.test(output) &&
      /^(?:#|ℹ) fail 0[ \t]*$/mu.test(output)
    );
  }
}
