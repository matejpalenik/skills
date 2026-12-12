import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import {
  digest,
  identifier,
  positive,
  relativePath,
  text,
} from "../../../shared/identifiers.js";
import type { RunRecords } from "../../evidence/application/artifacts.port.js";
import type { FrozenFile, Plan } from "../../experiment/domain/plan.schema.js";
import { ExperimentPlan } from "../../experiment/domain/experiment-plan.js";
import { LongitudinalPlan } from "../../experiment/domain/longitudinal-plan.js";
import { SemanticAdmission } from "../../experiment/domain/semantic-policy.js";
import {
  semanticAdjudicationSchema,
  semanticBudgetSchema,
  semanticPanelSchema,
  semanticPolicySchema,
  semanticScopeSchema,
} from "../../experiment/domain/semantic-policy.schema.js";
import type {
  QualificationReceipt,
  SemanticPolicy,
  SemanticSettings,
} from "../../experiment/domain/semantic-policy.schema.js";
import {
  SemanticJudgment,
  semanticCommandSchema,
  semanticCompletionSchema,
} from "../domain/semantic-judgment.js";
import type { SemanticPrompt } from "../domain/semantic-judgment.js";
import type { SemanticAssessments } from "./semantic-assessments.js";
import { BlindedEvidence } from "./blinded-evidence.js";

const controlFile = z.strictObject({ path: relativePath, content: z.string() });
const controlClass = z.enum([
  "positive",
  "defective",
  "alternative",
  "insufficient",
]);
const controlSchema = z.strictObject({
  id: identifier,
  class: controlClass,
  basis: text,
  files: z.array(controlFile).max(64),
  before: z.array(controlFile).max(64),
  execution: z.array(semanticCommandSchema).max(32).optional(),
});
const expected = {
  positive: "pass",
  defective: "fail",
  alternative: "pass",
  insufficient: "insufficient",
} as const;
const referenceSet = z.strictObject({
  custodian: identifier,
  frozenAt: z.iso.datetime(),
  entries: z
    .array(
      z.strictObject({
        scope: digest,
        control: identifier,
        family: identifier,
        unit: identifier,
        source: text,
        evidence: digest,
        previouslyExposed: z.boolean(),
        included: z.boolean(),
        reason: text,
        reviews: z
          .array(
            z.strictObject({
              reviewer: identifier,
              verdict: z.enum(["pass", "fail", "insufficient"]),
            }),
          )
          .max(16),
      }),
    )
    .min(4)
    .max(4096),
});
const suiteSchema = z.strictObject({
  version: z.literal(1),
  judges: semanticPanelSchema,
  repetitions: positive.min(2).max(5),
  calibration: semanticBudgetSchema,
  programme: semanticAdjudicationSchema,
  referenceSet: referenceSet.optional(),
  criteria: z
    .array(
      z.strictObject({
        scope: semanticScopeSchema,
        controls: z.array(controlSchema).min(4).max(32),
      }),
    )
    .min(1)
    .max(128),
});
const calibrationSchema = z.strictObject({
  version: z.literal(1),
  plan: digest,
  suite: suiteSchema,
  protocol: digest,
  plannedRequests: positive,
  digest,
});
const startSchema = z.strictObject({
  execution: digest,
  calibration: digest,
  scope: digest,
  settings: digest,
  model: text,
  control: identifier,
  repetition: positive,
  promptDigest: digest,
  evidenceDigest: digest,
  started: z.iso.datetime(),
});
const observationSchema = startSchema.extend({
  class: controlClass,
  judgment: semanticCompletionSchema,
});
const reportInput = z.object({
  version: z.literal(2),
  frozen: calibrationSchema,
  observations: z.array(observationSchema).max(10000),
  unconfirmed: z.number().int().nonnegative(),
});
type Control = z.output<typeof controlSchema>;
type Calibration = z.output<typeof calibrationSchema>;
type Start = z.output<typeof startSchema>;
type Observation = z.output<typeof observationSchema>;
interface Dispatch {
  readonly binding: Omit<Start, "started">;
  readonly criterion: ReturnType<typeof SemanticAdmission.criterion>;
  readonly control: Control;
  readonly settings: SemanticSettings;
  readonly prompt: SemanticPrompt;
}
interface Journal {
  readonly observations: Observation[];
  requests: number;
  chargedUsdMicros: number;
  unconfirmed: number;
}

export class SemanticQualification {
  readonly #service: SemanticAssessments;

  public constructor(service: SemanticAssessments) {
    this.#service = service;
  }

  public static prepare(plan: ExperimentPlan, input: unknown): Calibration {
    const suite = suiteSchema.parse(input);
    if (plan.data.longitudinal) LongitudinalPlan.validate(plan.data, "prepare");
    if (plan.data.semantic)
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_CALIBRATION_SCOPE",
        "Calibration requires an unmodified local base plan",
      );
    const diagnostic =
      suite.judges[0].adapter !== "scripted" && !suite.referenceSet;
    SemanticAdmission.validateConfiguration(
      plan.data,
      suite.judges,
      suite.programme.budget,
      suite.criteria.map(({ scope }) => scope),
      !diagnostic,
    );
    let requests = 0;
    for (const { scope, controls } of suite.criteria) {
      const criterion = SemanticAdmission.criterion(plan.data, scope);
      if (
        new Set(controls.map(({ id }) => id)).size !== controls.length ||
        new Set(
          controls.map(
            (control) => this.#packet(criterion, control).evidenceDigest,
          ),
        ).size !== controls.length ||
        Object.keys(expected).some(
          (label) => !controls.some((item) => item.class === label),
        )
      )
        throw new EvaluationFault(
          "configuration",
          "SEMANTIC_CONTROL_COVERAGE",
          "Each scope requires distinct eligible projections of all four classes",
        );
      if (suite.referenceSet)
        this.#verifyReferences(suite.referenceSet, criterion, controls);
      if (
        suite.judges[0].adapter !== "scripted" &&
        (!scope.citationPaths?.length ||
          (scope.includePredecessor && !scope.requiredPredecessorPaths?.length))
      )
        throw new EvaluationFault(
          "configuration",
          "SEMANTIC_CITATIONS_REQUIRED",
          "Live scopes require explicit citation anchors and exact paths for declared predecessor evidence",
        );
      requests +=
        (criterion.grader.required ? suite.judges.length : 1) *
        controls.length *
        suite.repetitions;
    }
    if (
      requests > suite.calibration.maxRequests ||
      requests * suite.calibration.reserveUsdMicros >
        suite.calibration.limitUsdMicros
    )
      throw new EvaluationFault(
        "budget",
        "SEMANTIC_CALIBRATION_BUDGET",
        "The declared budget cannot reserve the full calibration",
      );
    const body = {
      version: 1 as const,
      plan: plan.data.digest,
      suite,
      protocol: SemanticAdmission.protocol(),
      plannedRequests: requests,
    };
    return CanonicalJson.freeze({
      ...body,
      digest: CanonicalJson.digest(body),
    });
  }

  public async qualify(
    plan: ExperimentPlan,
    frozen: unknown,
    live: boolean,
    signal: AbortSignal,
  ) {
    const calibration = SemanticQualification.#check(plan, frozen);
    const { suite } = calibration;
    const authorization = await this.#service.authorizeCalibration(
      calibration.digest,
      suite.judges[0],
      live,
    );
    const models =
      authorization?.snapshots ?? suite.judges.map(({ model }) => model);
    const records = authorization?.journal;
    const dispatches = SemanticQualification.#dispatches(
      plan.data,
      calibration,
      models,
    );
    if (
      dispatches.some(
        ({ prompt }) => !this.#service.permitted(prompt, plan.data, []),
      )
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_CONTROL_INVALID",
        "A control contains withheld evidence",
      );
    const release = await records?.claim(true);
    try {
      const journal = await SemanticQualification.#restore(
        records,
        calibration,
        dispatches,
      );
      if (
        journal.unconfirmed === 0 &&
        (!records || SemanticQualification.#canContinue(journal.observations))
      )
        await this.#dispatch(records, calibration, dispatches, journal, signal);
      const { criteria, candidate } = SemanticQualification.#assess(
        plan.data,
        calibration,
        dispatches,
        journal.observations,
      );
      const complete =
        !signal.aborted &&
        journal.unconfirmed === 0 &&
        journal.requests === calibration.plannedRequests &&
        journal.chargedUsdMicros <= suite.calibration.limitUsdMicros &&
        candidate !== null;
      const scripted = suite.judges[0].adapter === "scripted";
      return {
        version: 2 as const,
        record: "semantic-qualification",
        calibration: calibration.digest,
        plan: plan.data.digest,
        frozen: calibration,
        admission: !complete
          ? "calibration-incomplete-or-failed"
          : scripted
            ? "qualified"
            : suite.referenceSet
              ? "independent-approval-required"
              : "diagnostic-complete",
        budget: {
          ...suite.calibration,
          plannedRequests: calibration.plannedRequests,
          requests: journal.requests,
          chargedUsdMicros: journal.chargedUsdMicros,
        },
        unconfirmed: journal.unconfirmed,
        criteria,
        observations: journal.observations,
        candidate:
          complete && !scripted && suite.referenceSet ? candidate : null,
        policy: complete && scripted ? candidate : null,
      };
    } finally {
      await release?.();
    }
  }

  public static verify(
    plan: Plan,
    policy: SemanticPolicy,
    input: unknown,
    references: string,
    models: readonly string[],
  ): void {
    const { digest, semantic, ...base } = plan;
    if (
      CanonicalJson.digest(semantic ? { ...base, semantic } : base) !==
        digest ||
      (semantic &&
        CanonicalJson.digest(semantic) !== CanonicalJson.digest(policy))
    )
      throw this.#mismatch();
    const report = reportInput.parse(input);
    const calibration = this.#check(ExperimentPlan.create(base), report.frozen);
    const { suite, plannedRequests } = calibration;
    const dispatches = this.#dispatches(plan, calibration, models);
    const byId = new Map(
      dispatches.map((dispatch) => [dispatch.binding.execution, dispatch]),
    );
    const requestCost = report.observations.reduce(
      (sum, { judgment }) =>
        sum + (judgment.usage.costMicros ?? suite.calibration.reserveUsdMicros),
      0,
    );
    if (
      !suite.referenceSet ||
      CanonicalJson.digest(suite.referenceSet) !== references ||
      report.unconfirmed !== 0 ||
      report.observations.length !== plannedRequests ||
      requestCost > suite.calibration.limitUsdMicros ||
      new Set(report.observations.map(({ execution }) => execution)).size !==
        plannedRequests ||
      report.observations.some((item) => {
        const dispatch = byId.get(item.execution);
        return (
          !dispatch ||
          !this.#valid(item, dispatch) ||
          Date.parse(item.started) <
            Date.parse(suite.referenceSet?.frozenAt ?? "")
        );
      })
    )
      throw this.#mismatch();
    const { candidate } = this.#assess(
      plan,
      calibration,
      dispatches,
      report.observations,
    );
    if (
      !candidate ||
      CanonicalJson.digest(candidate) !== CanonicalJson.digest(policy)
    )
      throw this.#mismatch();
  }

  static #check(plan: ExperimentPlan, frozen: unknown): Calibration {
    const calibration = calibrationSchema.parse(frozen);
    const prepared = this.prepare(plan, calibration.suite);
    if (CanonicalJson.digest(prepared) !== CanonicalJson.digest(calibration))
      throw this.#mismatch();
    return prepared;
  }

  static #verifyReferences(
    references: z.output<typeof referenceSet>,
    criterion: Dispatch["criterion"],
    controls: readonly Control[],
  ): void {
    const entries = references.entries.filter(
      ({ scope, included }) =>
        included && scope === SemanticAdmission.key(criterion.scope),
    );
    const controlsMatch = controls.every((control) =>
      entries.some(
        (entry) =>
          entry.control === control.id &&
          entry.evidence === this.#packet(criterion, control).evidenceDigest &&
          !entry.previouslyExposed &&
          new Set(entry.reviews.map(({ reviewer }) => reviewer)).size >= 2 &&
          entry.reviews.every(
            ({ verdict }) => verdict === expected[control.class],
          ),
      ),
    );
    if (
      entries.length !== controls.length ||
      !controlsMatch ||
      new Set(entries.map(({ unit }) => unit)).size !== controls.length
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_REFERENCE_SET_INVALID",
        "Every included calibration control requires separately reviewed, unexposed evidence in the frozen selection register",
      );
  }

  static #packet(criterion: Dispatch["criterion"], control: Control) {
    const { scope, grader } = criterion;
    const freeze = (files: Control["files"]): FrozenFile[] =>
      files.map(({ path, content }) => {
        const bytes = Buffer.from(content);
        return {
          path,
          sha256: CanonicalJson.hash(bytes),
          bytes: bytes.length,
          data: bytes.toString("base64"),
          executable: false,
        };
      });
    const files = freeze(control.files);
    const before = freeze(control.before);
    const commands = control.execution ?? [];
    const result = BlindedEvidence.project(
      criterion,
      files,
      before,
      new Set([
        "files",
        ...files.map(({ path }) => "file/" + path),
        ...(commands.length ? ["trace"] : []),
      ]),
      commands,
      true,
    );
    if (
      !result.complete ||
      new Set(files.map(({ path }) => path)).size !== files.length ||
      new Set(before.map(({ path }) => path)).size !== before.length ||
      result.packet.files.length !== files.length ||
      result.packet.before.length !== before.length ||
      commands.some(({ command }) => !scope.traceCommands?.includes(command)) ||
      grader.paths.length === 0
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_CONTROL_INVALID",
        "Calibration control cannot be sent by the production projection: " +
          control.id,
      );
    return {
      prompt: SemanticJudgment.prompt(criterion, result.packet),
      evidenceDigest: BlindedEvidence.digest(result.packet),
    };
  }

  static #dispatches(
    plan: Plan,
    calibration: Calibration,
    models: readonly string[],
  ): Dispatch[] {
    const { suite } = calibration;
    if (
      models.length !== suite.judges.length ||
      new Set(models).size !== models.length ||
      models.some((model) => model === plan.profile.agent.model)
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_MODEL_MAPPING_INVALID",
        "The authorized model identities must be distinct from each other and the candidate model",
      );
    const requests: Dispatch[] = [];
    for (const { scope, controls } of suite.criteria) {
      const criterion = SemanticAdmission.criterion(plan, scope);
      const judges = criterion.grader.required
        ? suite.judges
        : suite.judges.slice(0, 1);
      const packets = controls.map((control) => ({
        control,
        ...this.#packet(criterion, control),
      }));
      for (let repetition = 1; repetition <= suite.repetitions; repetition++) {
        const batch = judges.flatMap((settings, seat) =>
          packets.map(({ control, prompt, evidenceDigest }) => {
            const model = models[seat];
            if (
              !model ||
              Buffer.byteLength(prompt.messages) > settings.inputBytes
            )
              throw new EvaluationFault(
                "configuration",
                "SEMANTIC_CONTROL_INVALID",
                "A calibration projection exceeds its judge input limit",
              );
            const execution = CanonicalJson.digest([
              calibration.digest,
              scope,
              seat,
              control.id,
              repetition,
            ]);
            return {
              binding: {
                execution,
                calibration: calibration.digest,
                scope: SemanticAdmission.digest(criterion),
                settings: CanonicalJson.digest(settings),
                model,
                control: control.id,
                repetition,
                promptDigest: CanonicalJson.hash(prompt.messages),
                evidenceDigest,
              },
              criterion,
              control,
              settings,
              prompt,
            };
          }),
        );
        requests.push(
          ...batch.sort((a, b) =>
            CanonicalJson.compare(a.binding.execution, b.binding.execution),
          ),
        );
      }
    }
    return requests;
  }

  static async #restore(
    records: RunRecords | undefined,
    calibration: Calibration,
    dispatches: readonly Dispatch[],
  ): Promise<Journal> {
    const journal = {
      requests: 0,
      unconfirmed: 0,
      chargedUsdMicros: 0,
      observations: [] as Observation[],
    };
    if (!records) return journal;
    const expectedFiles = new Set<string>();
    for (const dispatch of dispatches) {
      const id = dispatch.binding.execution;
      const start = await records.optional(
        "requests/" + id + ".started.json",
        startSchema,
      );
      if (!start) continue;
      expectedFiles.add(id + ".started.json");
      if (
        CanonicalJson.digest(start.value) !==
        CanonicalJson.digest({
          ...dispatch.binding,
          started: start.value.started,
        })
      )
        throw this.#mismatch();
      const completed = await records.optional(
        "requests/" + id + ".response.json",
        observationSchema,
      );
      if (completed) {
        expectedFiles.add(id + ".response.json");
        if (
          completed.value.started !== start.value.started ||
          !this.#valid(completed.value, dispatch)
        )
          throw this.#mismatch();
        journal.observations.push(completed.value);
      } else {
        journal.unconfirmed++;
      }
      journal.requests++;
      journal.chargedUsdMicros +=
        completed?.value.judgment.usage.costMicros ??
        calibration.suite.calibration.reserveUsdMicros;
    }
    if (
      (await records.files("requests")).some((file) => !expectedFiles.has(file))
    )
      throw this.#mismatch();
    return journal;
  }

  async #dispatch(
    records: RunRecords | undefined,
    calibration: Calibration,
    dispatches: readonly Dispatch[],
    journal: Journal,
    signal: AbortSignal,
  ): Promise<void> {
    const seen = new Set(
      journal.observations.map(({ execution }) => execution),
    );
    const { reserveUsdMicros, limitUsdMicros, maxRequests } =
      calibration.suite.calibration;
    for (const item of dispatches) {
      if (seen.has(item.binding.execution)) continue;
      if (
        signal.aborted ||
        journal.requests >= maxRequests ||
        journal.chargedUsdMicros + reserveUsdMicros > limitUsdMicros
      )
        break;
      const start = { ...item.binding, started: new Date().toISOString() };
      await records?.write(
        "requests/" + start.execution + ".started.json",
        start,
      );
      journal.requests++;
      journal.chargedUsdMicros += reserveUsdMicros;
      if (signal.aborted) {
        journal.unconfirmed++;
        break;
      }
      const reply = await this.#service.request(
        item.prompt,
        item.settings,
        signal,
      );
      const judgment = SemanticJudgment.complete(
        start.execution,
        item.criterion,
        item.prompt,
        item.settings,
        reply,
        start.model,
      );
      const observation = { ...start, class: item.control.class, judgment };
      await records?.write(
        "requests/" + start.execution + ".response.json",
        observation,
      );
      journal.observations.push(observation);
      journal.chargedUsdMicros +=
        (judgment.usage.costMicros ?? reserveUsdMicros) - reserveUsdMicros;
      if (records && !SemanticQualification.#canContinue(journal.observations))
        break;
    }
  }

  static #canContinue(observations: readonly Observation[]): boolean {
    const seen = new Set<string>();
    for (const { class: label, judgment } of observations) {
      if (
        !judgment.responseId ||
        seen.has(judgment.responseId) ||
        judgment.output?.verdict !== expected[label]
      )
        return false;
      seen.add(judgment.responseId);
    }
    return true;
  }

  static #valid(
    item: Observation,
    { binding, criterion, control, settings, prompt }: Dispatch,
  ): boolean {
    const { class: label, judgment, started, ...identity } = item;
    if (
      label !== control.class ||
      CanonicalJson.digest(identity) !== CanonicalJson.digest(binding) ||
      judgment.execution !== binding.execution ||
      Date.parse(judgment.finished) < Date.parse(started) ||
      Boolean(judgment.output) === Boolean(judgment.failure)
    )
      return false;
    if (!judgment.output) return true;
    const {
      finished,
      execution,
      responseId,
      effectiveModel,
      effectiveReasoning,
      rawResponse,
      usage,
      failure,
    } = judgment;
    const rebuilt = SemanticJudgment.complete(
      execution,
      criterion,
      prompt,
      settings,
      {
        responseId,
        effectiveModel,
        effectiveReasoning,
        rawResponse,
        usage,
        failure,
      },
      binding.model,
    );
    return (
      CanonicalJson.digest(judgment) ===
      CanonicalJson.digest({ ...rebuilt, finished })
    );
  }

  static #assess(
    plan: Plan,
    calibration: Calibration,
    dispatches: readonly Dispatch[],
    observations: readonly Observation[],
  ) {
    const { suite } = calibration;
    const responses = observations.flatMap(({ judgment }) =>
      judgment.responseId ? [judgment.responseId] : [],
    );
    const independent =
      responses.length === observations.length &&
      new Set(responses).size === responses.length;
    const criteria = suite.criteria.map(({ scope }) => {
      const criterion = SemanticAdmission.criterion(plan, scope);
      const scopeDigest = SemanticAdmission.digest(criterion);
      const judges = criterion.grader.required
        ? suite.judges
        : suite.judges.slice(0, 1);
      const results = judges.map((settings) => {
        const settingDigest = CanonicalJson.digest(settings);
        const belongs = ({
          scope,
          settings,
        }: {
          scope: string;
          settings: string;
        }) => scope === scopeDigest && settings === settingDigest;
        const observed = observations
          .filter(belongs)
          .sort((a, b) => CanonicalJson.compare(a.execution, b.execution));
        const first = observed[0];
        const metrics = this.metrics(observed);
        const receipt: QualificationReceipt | null =
          independent &&
          first &&
          observed.length ===
            dispatches.filter(({ binding }) => belongs(binding)).length
            ? {
                suite: calibration.digest,
                scope: scopeDigest,
                settings: settingDigest,
                protocol: calibration.protocol,
                observations: CanonicalJson.digest(observed),
                effectiveModel: first.model,
                repetitions: suite.repetitions,
                metrics,
              }
            : null;
        return {
          settings,
          metrics,
          receipt,
          qualified: receipt !== null && SemanticAdmission.qualified(receipt),
        };
      });
      return { scope, results };
    });
    const complete = criteria.every(({ results }) =>
      results.every(({ qualified }) => qualified),
    );
    const candidate = complete
      ? semanticPolicySchema.parse({
          version: 1,
          protocol: calibration.protocol,
          judges: suite.judges,
          ...suite.programme,
          criteria: criteria.map(({ scope, results }) => ({
            scope,
            qualifications: results.flatMap(({ receipt }) =>
              receipt ? [receipt] : [],
            ),
          })),
        })
      : null;
    return { criteria, candidate };
  }

  public static metrics(observations: readonly Observation[]) {
    const counts = {
      positive: 0,
      defective: 0,
      alternative: 0,
      insufficient: 0,
      falsePasses: 0,
      falseFailures: 0,
      insufficientMisses: 0,
      incorrectInsufficient: 0,
      invalid: 0,
      inconsistent: 0,
    };
    const repeated = new Map<string, Set<string>>();
    for (const item of observations) {
      counts[item.class]++;
      const observed = item.judgment.output?.verdict;
      const reference = expected[item.class];
      if (!observed) counts.invalid++;
      if (observed === "pass" && reference !== "pass") counts.falsePasses++;
      if (observed === "fail" && reference === "pass") counts.falseFailures++;
      if (reference === "insufficient" && observed !== "insufficient")
        counts.insufficientMisses++;
      if (observed === "insufficient" && reference !== "insufficient")
        counts.incorrectInsufficient++;
      const outcomes = repeated.get(item.control) ?? new Set<string>();
      outcomes.add(observed ?? "invalid");
      repeated.set(item.control, outcomes);
    }
    counts.inconsistent = [...repeated.values()].filter(
      (value) => value.size > 1,
    ).length;
    return counts;
  }

  static #mismatch(): EvaluationFault {
    return new EvaluationFault(
      "evidence",
      "SEMANTIC_CALIBRATION_MISMATCH",
      "Calibration data differs from the frozen suite, reservations or approved observations",
    );
  }
}
