import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { digest } from "../../../shared/identifiers.js";
import type {
  RunRecords,
  SecretRedaction,
  Stored,
} from "../../evidence/application/artifacts.port.js";
import { gradeSchema } from "../../execution/domain/records.schema.js";
import type {
  Attempt,
  Grade,
  TrialResult,
  Usage,
} from "../../execution/domain/records.schema.js";
import { ResourceUsage } from "../../execution/domain/usage.js";
import type {
  FrozenFile,
  Plan,
  PlannedTrial,
} from "../../experiment/domain/plan.schema.js";
import { SemanticAdmission } from "../../experiment/domain/semantic-policy.js";
import type { SemanticCriterion } from "../../experiment/domain/semantic-policy.js";
import type {
  SemanticPolicy,
  SemanticSettings,
} from "../../experiment/domain/semantic-policy.schema.js";
import {
  SemanticJudgment,
  semanticCompletionSchema,
  semanticIntentSchema,
} from "../domain/semantic-judgment.js";
import type {
  JudgeSeat,
  SemanticCompletion,
  SemanticIntent,
  SemanticJudge,
  SemanticPrompt,
  SemanticReply,
  SemanticResourceUsage,
  SemanticSubject,
} from "../domain/semantic-judgment.js";
import { SemanticPanel } from "../domain/semantic-panel.js";
import { TrialAssessment } from "../domain/assessment.js";
import { BlindedEvidence } from "./blinded-evidence.js";
import { SemanticAuthorization } from "./semantic-authorization.js";

const decisionSchema = z.strictObject({
  binding: digest,
  grade: gradeSchema,
  responses: z.array(digest.nullable()).max(9).optional(),
});
type Provenance = NonNullable<Grade["semantic"]>;
type Resolution = Provenance["resolution"];
type RequestState = {
  readonly started: SemanticIntent;
  complete: SemanticCompletion | null;
};
type Vote = {
  readonly answer: SemanticCompletion | null;
  readonly denied: boolean;
};
interface Contest {
  readonly binding: string;
  readonly subject: SemanticSubject;
  readonly criterion: SemanticCriterion;
  readonly prompt: SemanticPrompt;
  readonly evidenceDigest: string;
  readonly expectedModels: readonly string[];
  readonly signal?: AbortSignal;
  readonly dispatch?: JudgeDispatch;
  readonly replayBudgetExhausted?: boolean;
}
type JudgeDispatch = <T>(work: () => Promise<T>) => Promise<T>;

export class SemanticAssessments {
  readonly #judge: SemanticJudge;
  readonly #redactor: SecretRedaction;
  readonly #authorization: SemanticAuthorization;

  public constructor(
    judge: SemanticJudge,
    redactor: SecretRedaction,
    authorization = new SemanticAuthorization(undefined, undefined),
  ) {
    this.#judge = judge;
    this.#redactor = redactor;
    this.#authorization = authorization;
  }

  public authorize(settings: SemanticSettings, live: boolean): void {
    if (
      !this.#judge.available ||
      this.#judge.adapter !== settings.adapter ||
      (settings.adapter === "openai-responses" && !live)
    )
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_JUDGE_UNAVAILABLE",
        "Responses judges require --live and a separate EVAL_JUDGE_API_KEY",
      );
  }

  public async authorizePolicy(
    plan: Plan,
    policy: SemanticPolicy,
    live: boolean,
  ): Promise<void> {
    SemanticAdmission.requireProtocol(policy);
    this.authorize(policy.judges[0], live);
    if (policy.judges[0].adapter === "openai-responses")
      await this.approve(plan, policy);
  }

  public async approve(plan: Plan, policy: SemanticPolicy): Promise<void> {
    SemanticAdmission.requireProtocol(policy);
    await this.#authorization.policy(plan, policy);
  }

  public async authorizeCalibration(
    calibration: string,
    settings: SemanticSettings,
    live: boolean,
  ) {
    this.authorize(settings, live);
    return settings.adapter === "openai-responses"
      ? await this.#authorization.calibration(calibration)
      : null;
  }

  public async open(
    records: RunRecords,
    plan: Plan,
    live?: boolean,
  ): Promise<SemanticRun | null> {
    if (!plan.semantic) return null;
    if (live !== undefined)
      await this.authorizePolicy(plan, plan.semantic, live);
    return await SemanticRun.load(records, plan, plan.semantic, this);
  }

  public permitted(
    prompt: SemanticPrompt,
    plan: Plan,
    identities: readonly string[],
  ): boolean {
    return BlindedEvidence.permitted(
      prompt.messages,
      plan,
      this.#redactor,
      identities,
    );
  }

  public async request(
    prompt: SemanticPrompt,
    settings: SemanticSettings,
    signal: AbortSignal,
  ): Promise<SemanticReply> {
    const started = Date.now();
    try {
      const reply = await this.#judge.request(prompt, settings, signal);
      return {
        ...reply,
        rawResponse:
          reply.rawResponse === null
            ? null
            : this.#redactor.clean(reply.rawResponse),
        failure: reply.failure
          ? {
              ...reply.failure,
              message: this.#redactor.clean(reply.failure.message),
            }
          : null,
      };
    } catch (error) {
      const fault = EvaluationFault.from(
        error,
        new EvaluationFault(
          "provider",
          "JUDGE_REQUEST_FAILED",
          "Judge request did not complete",
          true,
        ),
      );
      return {
        responseId: null,
        effectiveModel: null,
        effectiveReasoning: null,
        rawResponse: null,
        usage: {
          ...ResourceUsage.empty(),
          durationMs: Date.now() - started,
        },
        failure: {
          category: fault.category,
          code: fault.code,
          message: this.#redactor.clean(fault.message),
          retryable: fault.retryable,
        },
      };
    }
  }
}

export class SemanticRun {
  readonly #records: RunRecords;
  readonly #plan: Plan;
  readonly #policy: SemanticPolicy;
  readonly #digest: string;
  readonly #service: SemanticAssessments | undefined;
  readonly #requests = new Map<string, RequestState>();
  #charge = 0;

  private constructor(
    records: RunRecords,
    plan: Plan,
    policy: SemanticPolicy,
    service?: SemanticAssessments,
  ) {
    this.#records = records;
    this.#plan = plan;
    this.#policy = policy;
    this.#digest = CanonicalJson.digest(policy);
    this.#service = service;
  }

  public static async load(
    records: RunRecords,
    plan: Plan,
    policy: SemanticPolicy,
    service?: SemanticAssessments,
  ): Promise<SemanticRun> {
    const run = new SemanticRun(records, plan, policy, service);
    const files = await records.files("semantic");
    const receiptIds = new Set<string>();
    for (const name of files.filter((file) => file.endsWith(".started.json"))) {
      const { value: started } = await records.read(
        "semantic/" + name,
        semanticIntentSchema,
      );
      const { execution } = started;
      const complete =
        (
          await records.optional(
            "semantic/" + execution + ".response.json",
            semanticCompletionSchema,
          )
        )?.value ?? null;
      if (
        started.policy !== run.#digest ||
        name !== execution + ".started.json" ||
        (complete &&
          (complete.execution !== execution ||
            Boolean(complete.output) === Boolean(complete.failure)))
      )
        throw SemanticRun.#mismatch();
      if (complete) receiptIds.add(execution + ".response.json");
      run.#requests.set(execution, { started, complete });
      run.#charge +=
        complete?.usage.costMicros ?? policy.budget.reserveUsdMicros;
    }
    if (
      files.some(
        (name) => name.endsWith(".response.json") && !receiptIds.has(name),
      ) ||
      run.#requests.size > policy.budget.maxRequests
    )
      throw SemanticRun.#mismatch();
    return run;
  }

  public async verifyTrial(
    trial: PlannedTrial,
    attempts: readonly Stored<Attempt>[],
    result: TrialResult,
  ): Promise<void> {
    if (
      CanonicalJson.digest(attempts.map(({ sha256 }) => sha256)) !==
      CanonicalJson.digest(result.attemptDigests)
    )
      throw SemanticRun.#mismatch();
    const attempt = attempts.at(-1);
    if (result.status !== "succeeded") {
      if (
        result.verdict !== "not-evaluated" ||
        result.grades.length ||
        ((result.status === "failed" || result.status === "timeout") &&
          result.status !== attempt?.value.agent.status)
      )
        throw SemanticRun.#mismatch();
      return;
    }
    if (attempt?.value.agent.status !== "succeeded")
      throw SemanticRun.#mismatch();
    const entry = this.#plan.cases.find(
      ({ definition }) => definition.id === trial.case,
    );
    if (
      !entry ||
      entry.definition.graders.length !== result.grades.length ||
      entry.definition.graders.some((grader, index) => {
        const grade = result.grades[index];
        const panel = this.#policy.criteria.some(
          ({ scope }) =>
            scope.case === trial.case &&
            scope.stage === 0 &&
            scope.criterion === grader.id,
        );
        return (
          !grade ||
          grade.id !== grader.id ||
          grade.version !== grader.version ||
          grade.required !== grader.required ||
          grade.dimension !== grader.dimension ||
          grade.weight !== grader.weight ||
          grade.kind !== (panel ? "model-review" : grader.kind)
        );
      })
    )
      throw SemanticRun.#mismatch();
    const reproduced = await this.apply(
      trial,
      0,
      attempt,
      entry.fixture,
      result.grades,
    );
    if (
      CanonicalJson.digest(reproduced) !==
        CanonicalJson.digest(result.grades) ||
      TrialAssessment.verdict(result.status, reproduced) !== result.verdict
    )
      throw SemanticRun.#mismatch();
  }

  public get usage(): SemanticResourceUsage {
    const { maxRequests, limitUsdMicros, reserveUsdMicros } =
      this.#policy.budget;
    const states = [...this.#requests.values()];
    return {
      ...ResourceUsage.total(
        states.map(({ complete }) => complete?.usage ?? ResourceUsage.empty()),
      ),
      requests: states.length,
      unconfirmed: states.filter(({ complete }) => complete === null).length,
      maxRequests,
      limitUsdMicros,
      reserveUsdMicros,
      chargedUsdMicros: this.#charge,
      overshootUsdMicros: Math.max(0, this.#charge - limitUsdMicros),
    };
  }

  public async apply(
    trial: PlannedTrial,
    stage: 0 | 1 | 2 | 3,
    attempt: Stored<Attempt>,
    predecessor: readonly FrozenFile[],
    grades: readonly Grade[],
    signal?: AbortSignal,
    dispatch?: JudgeDispatch,
  ): Promise<Grade[]> {
    const assessed = [...grades];
    for (const { scope, qualifications } of this.#policy.criteria) {
      if (scope.case !== trial.case || scope.stage !== stage) continue;
      const index = assessed.findIndex(({ id }) => id === scope.criterion);
      const base = assessed[index];
      if (!base) throw SemanticRun.#mismatch();
      const criterion = SemanticAdmission.criterion(this.#plan, scope);
      const subject = {
        run: attempt.value.run,
        trial: attempt.value.trial,
        attempt: attempt.sha256,
      };
      const { packet, complete } = BlindedEvidence.capture(
        criterion,
        attempt.value,
        predecessor,
      );
      const evidenceDigest = BlindedEvidence.digest(packet);
      const binding = CanonicalJson.digest([
        this.#digest,
        subject,
        SemanticAdmission.digest(criterion),
        evidenceDigest,
      ]);
      const path = "semantic/" + binding + ".decision.json";
      const saved = await this.#records.optional(path, decisionSchema);
      if (!saved && (!signal || signal.aborted)) {
        if (base.semantic || (stage === 0 && !signal))
          throw SemanticRun.#mismatch();
        continue;
      }
      const skipped = (resolution: Resolution): Grade =>
        this.#grade(criterion, evidenceDigest, [], resolution, []);
      let grade: Grade;
      if (!complete) grade = skipped("evidence-incomplete");
      else if (attempt.value.evidenceError)
        grade = skipped("evidence-withheld");
      else {
        const candidate = SemanticRun.#prompt(criterion, packet);
        const limit = Math.min(
          ...this.#policy.judges
            .slice(0, qualifications.length)
            .map(({ inputBytes }) => inputBytes),
        );
        if (!candidate || Buffer.byteLength(candidate.messages) > limit)
          grade = skipped("input-limit");
        else if (
          qualifications.some(
            ({ effectiveModel }) =>
              effectiveModel === attempt.value.agent.effectiveModel,
          ) ||
          (saved?.value.grade.semantic?.resolution === "evidence-withheld" &&
            !saved.value.grade.semantic.requests.length) ||
          (this.#service &&
            !saved &&
            !this.#service.permitted(candidate, this.#plan, [
              subject.run,
              subject.trial,
              subject.attempt,
              attempt.value.agent.effectiveModel ?? "",
            ]))
        )
          grade = skipped("evidence-withheld");
        else
          grade = await this.#decision({
            binding,
            subject,
            criterion,
            prompt: candidate,
            evidenceDigest,
            expectedModels: qualifications.map(
              ({ effectiveModel }) => effectiveModel,
            ),
            ...(saved
              ? {
                  replayBudgetExhausted:
                    saved.value.grade.semantic?.resolution ===
                    "budget-exhausted",
                }
              : { ...(signal && { signal }), ...(dispatch && { dispatch }) }),
          });
      }
      const requestIds = grade.semantic?.requests ?? [];
      const responses = requestIds.map((id) => {
        const complete = this.#requests.get(id)?.complete;
        return complete ? CanonicalJson.digest(complete) : null;
      });
      if (saved) {
        const requestsForScope = [...this.#requests.values()].filter(
          ({ started }) =>
            started.scope === SemanticAdmission.digest(criterion) &&
            CanonicalJson.digest(started.subject) ===
              CanonicalJson.digest(subject),
        );
        if (
          saved.value.binding !== binding ||
          requestsForScope.some(
            ({ started }) => !requestIds.includes(started.execution),
          ) ||
          (saved.value.responses &&
            CanonicalJson.digest(responses) !==
              CanonicalJson.digest(saved.value.responses)) ||
          CanonicalJson.digest(grade) !==
            CanonicalJson.digest(saved.value.grade)
        )
          throw SemanticRun.#mismatch();
      } else {
        if (signal?.aborted) break;
        await this.#records.write(path, { binding, grade, responses });
      }
      assessed[index] = grade;
    }
    return assessed;
  }

  static #prompt(
    criterion: SemanticCriterion,
    packet: Parameters<typeof SemanticJudgment.prompt>[1],
  ): SemanticPrompt | null {
    try {
      return SemanticJudgment.prompt(criterion, packet);
    } catch (error) {
      if (
        !(error instanceof EvaluationFault) ||
        error.code !== "SEMANTIC_REFERENCE_LIMIT"
      )
        throw error;
      return null;
    }
  }

  async #decision(contest: Contest): Promise<Grade> {
    const executions: string[] = [];
    const first = await this.#vote(contest, 0, executions);
    const others: Vote[] = [];
    const required = contest.criterion.grader.required;
    if (required) {
      const second = await this.#vote(contest, 1, executions);
      others.push(second);
      if (SemanticPanel.needsAdjudication(first.answer, second.answer))
        others.push(await this.#vote(contest, 2, executions));
    }
    const agree = [first, ...others].map(({ answer }) => answer);
    const lacksBinaryConsensus =
      others.length === 2 &&
      this.#policy.disagreement === "third-binary-majority" &&
      agree.some((vote) => vote?.output?.verdict === "insufficient");
    const agreed = lacksBinaryConsensus
      ? []
      : SemanticPanel.agree(first.answer, agree.slice(1));
    const resolution = agreed.length
      ? !required
        ? "single"
        : others.length === 2
          ? "adjudicated"
          : "agreement"
      : [first, ...others].some(({ denied }) => denied)
        ? "budget-exhausted"
        : "indeterminate";
    return this.#grade(
      contest.criterion,
      contest.evidenceDigest,
      executions,
      resolution,
      agreed,
    );
  }

  async #vote(
    contest: Contest,
    seat: JudgeSeat,
    executions: string[],
  ): Promise<Vote> {
    const settings = this.#policy.judges[seat];
    for (
      let attempt = 1;
      attempt <= this.#policy.operationalRetries + 1;
      attempt++
    ) {
      const execution = CanonicalJson.digest([contest.binding, seat, attempt]);
      const binding = {
        version: 1 as const,
        execution,
        policy: this.#digest,
        subject: contest.subject,
        scope: SemanticAdmission.digest(contest.criterion),
        rubricVersion: contest.criterion.rubric.version,
        promptDigest: CanonicalJson.hash(contest.prompt.messages),
        evidenceDigest: contest.evidenceDigest,
        seat,
        attempt,
        settings,
      };
      const existing = this.#requests.get(execution);
      if (existing) {
        const { started, complete } = existing;
        if (
          CanonicalJson.digest({ ...binding, started: started.started }) !==
          CanonicalJson.digest(started)
        )
          throw SemanticRun.#mismatch();
        if (complete) this.#verifyCompletion(contest, started, complete);
        executions.push(execution);
        if (complete?.output || complete?.failure?.retryable === false)
          return { answer: complete, denied: false };
        // A start with no response remains charged. Recovery can use only a remaining retry.
        continue;
      }
      const { signal, dispatch } = contest;
      if (!signal)
        return { answer: null, denied: contest.replayBudgetExhausted ?? false };
      if (signal.aborted) break;
      if (attempt > 1 && !(await this.#waitForRetry(signal))) break;
      const start = () => this.#send(contest, binding, executions, signal);
      const vote = dispatch ? await dispatch(start) : await start();
      if (
        vote.denied ||
        vote.answer?.output ||
        vote.answer?.failure?.retryable === false
      )
        return vote;
    }
    return { answer: null, denied: false };
  }

  #verifyCompletion(
    contest: Contest,
    started: SemanticIntent,
    complete: SemanticCompletion,
  ): void {
    if (!complete.output) return;
    const rebuilt = SemanticJudgment.complete(
      started.execution,
      contest.criterion,
      contest.prompt,
      started.settings,
      {
        responseId: complete.responseId,
        effectiveModel: complete.effectiveModel,
        effectiveReasoning: complete.effectiveReasoning,
        rawResponse: complete.rawResponse,
        usage: complete.usage,
        failure: null,
      },
      contest.expectedModels[started.seat],
    );
    if (
      complete.finished < started.started ||
      CanonicalJson.digest({ ...rebuilt, finished: complete.finished }) !==
        CanonicalJson.digest(complete)
    )
      throw SemanticRun.#mismatch();
  }

  async #send(
    contest: Contest,
    binding: Omit<SemanticIntent, "started">,
    executions: string[],
    signal: AbortSignal,
  ): Promise<Vote> {
    if (signal.aborted) return { answer: null, denied: false };
    if (!this.#service) throw SemanticRun.#mismatch();
    const { execution, settings, seat } = binding;
    const budget = this.#policy.budget;
    if (
      this.#requests.size >= budget.maxRequests ||
      this.#charge + budget.reserveUsdMicros > budget.limitUsdMicros
    )
      return { answer: null, denied: true };
    const started = { ...binding, started: new Date().toISOString() };
    const state: RequestState = { started, complete: null };
    this.#requests.set(execution, state);
    this.#charge += budget.reserveUsdMicros;
    await this.#records.write(
      "semantic/" + execution + ".started.json",
      started,
    );
    executions.push(execution);
    if (signal.aborted) return { answer: null, denied: false };
    const reply = await this.#service.request(contest.prompt, settings, signal);
    const complete = SemanticJudgment.complete(
      execution,
      contest.criterion,
      contest.prompt,
      settings,
      reply,
      contest.expectedModels[seat],
    );
    await this.#records.write(
      "semantic/" + execution + ".response.json",
      complete,
    );
    state.complete = complete;
    this.#charge +=
      (complete.usage.costMicros ?? budget.reserveUsdMicros) -
      budget.reserveUsdMicros;
    return { answer: complete, denied: false };
  }

  async #waitForRetry(signal: AbortSignal): Promise<boolean> {
    try {
      await delay(this.#plan.profile.limit.backoffMs, undefined, { signal });
      return true;
    } catch (issue) {
      if (!signal.aborted) throw issue;
      return false;
    }
  }

  #grade(
    criterion: SemanticCriterion,
    evidenceDigest: string,
    requests: string[],
    resolution: Resolution,
    agreed: ReturnType<typeof SemanticPanel.agree>,
  ): Grade {
    const states = requests.map((id) => this.#requests.get(id)?.complete);
    const usage: Usage = ResourceUsage.total(
      states.map((value) => value?.usage ?? ResourceUsage.empty()),
    );
    const rationale: Record<Resolution, string> = {
      single: "Qualified independent assessment",
      agreement: "Initial independent judges agree",
      adjudicated: "A third independent judge resolved the disagreement",
      indeterminate:
        "Independent judges could not establish a conclusive verdict",
      "budget-exhausted": "No judge request reservation remained",
      "evidence-incomplete": "Required evidence is incomplete",
      "evidence-withheld":
        "Blinding or confidentiality checks withheld evidence",
      "input-limit":
        "The complete evidence exceeds the qualified judge input limit",
    };
    const outcome = agreed[0]?.verdict ?? "insufficient";
    const { grader } = criterion;
    return {
      schemaVersion: 1,
      id: grader.id,
      version: grader.version,
      dimension: grader.dimension,
      weight: grader.weight,
      required: grader.required,
      verifier: [],
      kind: "model-review",
      verdict: outcome,
      judge: null,
      score:
        outcome === "insufficient"
          ? null
          : Math.min(
              ...agreed.flatMap(({ score }) => (score === null ? [] : [score])),
            ),
      evidence: [...new Set(agreed.flatMap(({ evidence }) => evidence))],
      rationale: [
        rationale[resolution],
        ...new Set(agreed.map(({ rationale: reason }) => reason)),
      ].join(". "),
      failure:
        resolution === "budget-exhausted"
          ? {
              category: "budget",
              code: "SEMANTIC_BUDGET_EXHAUSTED",
              message: rationale[resolution],
              retryable: false,
            }
          : null,
      semantic: {
        source: states.some((value) => value?.output)
          ? "model"
          : "automated-policy",
        policy: this.#digest,
        rubricVersion: criterion.rubric.version,
        evidenceDigest,
        requests,
        resolution,
        usage,
      },
    };
  }

  static #mismatch(): EvaluationFault {
    return new EvaluationFault(
      "evidence",
      "SEMANTIC_BINDING_MISMATCH",
      "Saved assessment does not match the frozen evidence and policy",
    );
  }
}
