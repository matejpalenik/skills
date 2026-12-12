import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { runId } from "../../../shared/identifiers.js";
import type {
  RunRecords,
  RunStore,
  SecretRedaction,
} from "../../evidence/application/artifacts.port.js";
import type { ExperimentPlan } from "../../experiment/domain/experiment-plan.js";
import type {
  Plan,
  PlannedTrial,
  ResolvedCase,
} from "../../experiment/domain/plan.schema.js";
import { SemanticRun } from "../../grading/application/semantic-assessments.js";
import type { SemanticAssessments } from "../../grading/application/semantic-assessments.js";
import { TrialAssessment } from "../../grading/domain/assessment.js";
import { GradingEngine } from "../../grading/application/grading-engine.js";
import { Reporting } from "../../reporting/application/reporting.js";
import { RunReport } from "../../reporting/domain/run-report.js";
import type { Summary } from "../../reporting/domain/run-report.js";
import { Budget } from "../domain/budget.js";
import { BudgetAdmission } from "./budget-admission.js";
import { Lifecycle } from "../domain/lifecycle.js";
import type {
  AgentResult,
  Attempt,
  Change,
  Environment,
  Failure,
  Manifest,
  TrialResult,
  TrialStage,
} from "../domain/records.schema.js";
import {
  attemptSchema,
  timestamp,
  usageSchema,
} from "../domain/records.schema.js";
import { ResourceUsage } from "../domain/usage.js";
import type {
  AgentRunner,
  RunId,
  Workspace,
  WorkspaceManager,
} from "./ports.js";

const startSchema = z.strictObject({
  workspace: z.string(),
  started: timestamp,
});
const budgetRecord = z.strictObject({ usage: usageSchema });

interface ExecutionOptions {
  readonly live: boolean;
  readonly signal: AbortSignal;
  readonly stageRun?: RunId;
}

interface ExecutionContext {
  readonly run: RunId;
  readonly plan: Plan;
  readonly artifacts: RunRecords;
  readonly signal: AbortSignal;
  readonly dispatch: AbortSignal;
  readonly budget: BudgetAdmission;
  readonly grades: Permits;
  readonly environment: Environment;
  readonly semantic: SemanticRun | null;
}

interface RunOutput {
  readonly summary: Summary;
  readonly path: string;
}

class Permits {
  #available: number;
  readonly #waiting: Array<() => void> = [];

  public constructor(cap: number) {
    this.#available = cap;
  }

  public async use<T>(work: () => Promise<T>): Promise<T> {
    if (this.#available > 0) this.#available -= 1;
    else await new Promise<void>((ready) => this.#waiting.push(ready));
    try {
      return await work();
    } finally {
      const queued = this.#waiting.shift();
      if (queued) queued();
      else this.#available += 1;
    }
  }
}

export class Coordinator {
  readonly #agents: AgentRunner;
  readonly #workspaces: WorkspaceManager;
  readonly #grading: GradingEngine;
  readonly #redactor: SecretRedaction;
  readonly #semantic: SemanticAssessments | undefined;

  public constructor(
    agents: AgentRunner,
    workspaces: WorkspaceManager,
    grading: GradingEngine,
    redactor: SecretRedaction,
    semantic?: SemanticAssessments,
  ) {
    this.#agents = agents;
    this.#workspaces = workspaces;
    this.#grading = grading;
    this.#redactor = redactor;
    this.#semantic = semantic;
  }

  public async run(
    resolved: ExperimentPlan,
    store: RunStore,
    options: ExecutionOptions,
    previous?: Manifest,
  ): Promise<RunOutput> {
    if (
      resolved.data.cases.some(({ followUps }) => followUps) ||
      Boolean(resolved.data.stageOrigin) !== Boolean(options.stageRun)
    )
      throw new EvaluationFault(
        "configuration",
        "LONGITUDINAL_RUN_REQUIRED",
        "Execute longitudinal plans through the owning programme",
      );
    const { manifest, artifacts } = await this.register(
      resolved,
      store,
      options,
      previous,
    );
    const release = await artifacts.claim(false);
    try {
      return await this.#execute(manifest, resolved.data, artifacts, options);
    } finally {
      await release();
    }
  }

  public async register(
    resolved: ExperimentPlan,
    store: RunStore,
    options: ExecutionOptions,
    previous?: Manifest,
  ): Promise<{ manifest: Manifest; artifacts: RunRecords }> {
    const plan = resolved.data;
    if (!plan.longitudinal) await this.#authorizeSemantic(plan, options.live);
    const environment = await this.#agents.inspect(
      plan,
      options.live,
      options.signal,
    );
    if (options.signal.aborted)
      throw new EvaluationFault(
        "cancellation",
        "RUN_CANCELLED",
        "Run cancelled before dispatch",
      );
    const id = options.stageRun ?? runId.parse(randomUUID());
    const differences = previous
      ? this.#environmentDifferences(previous.environment, environment)
      : [];
    if (
      plan.stageOrigin &&
      previous &&
      CanonicalJson.digest(previous.environment) !==
        CanonicalJson.digest(environment)
    )
      throw new EvaluationFault(
        "environment",
        "LONGITUDINAL_ENVIRONMENT_CHANGED",
        "The stage runtime differs from its predecessor and cannot be dispatched",
      );
    const manifest: Manifest = {
      schemaVersion: 1,
      run: id,
      plan: plan.digest,
      profile: plan.profile.id,
      status: "planned",
      classification:
        plan.profile.agent.adapter === "scripted" ? "scripted" : "live",
      environment,
      visibility: plan.profile.artifacts.visibility,
      differences,
      inputs: {
        datasets: plan.datasets.map(({ digest }) => digest),
        cases: plan.cases.map(({ digest }) => digest),
        skills: plan.skills.map(({ digest }) => digest),
        settings: CanonicalJson.digest(
          plan.semantic ? [plan.profile, plan.semantic] : plan.profile,
        ),
      },
      sourceRun: previous?.run ?? null,
      created: this.#now(),
      started: null,
      ended: null,
      failure: null,
      integrity: null,
    };
    const artifact = await store.create(id, plan.profile.limit.artifactBytes, {
      plan,
      manifest,
    });
    return { manifest, artifacts: artifact };
  }

  public async resume(
    artifact: RunRecords,
    options: ExecutionOptions,
  ): Promise<RunOutput> {
    const data = (await artifact.plan()).data;
    if (
      data.cases.some(({ followUps }) => followUps) ||
      Boolean(data.stageOrigin) !== Boolean(options.stageRun) ||
      (options.stageRun && (await artifact.manifest()).run !== options.stageRun)
    )
      throw new EvaluationFault(
        "configuration",
        "LONGITUDINAL_RUN_REQUIRED",
        "Resume longitudinal execution through the owning programme",
      );
    const release = await artifact.claim(true);
    try {
      const plan = (await artifact.plan()).data;
      await artifact.seals();
      await this.#authorizeSemantic(plan, options.live);
      let previous = await artifact.manifest();
      if (previous.status === "completed")
        throw new EvaluationFault(
          "configuration",
          "RUN_ALREADY_COMPLETE",
          "Completed run cannot be resumed",
        );
      await this.#verifyResumeRecords(artifact, plan);
      await this.#agents.reconcile(
        previous.run,
        plan.profile,
        previous.environment,
      );
      await this.#workspaces.reap(previous.run);
      const environment = await this.#agents.inspect(
        plan,
        options.live,
        options.signal,
      );
      if (
        this.#environmentDifferences(previous.environment, environment).length
      ) {
        throw new EvaluationFault(
          "comparison",
          "RESUME_ENVIRONMENT_CHANGED",
          "Resume requires the original implementation, toolchain and environment",
        );
      }
      if (previous.status === "running" || previous.status === "finalizing") {
        Lifecycle.run(previous.status, "interrupted");
        previous = {
          ...previous,
          status: "interrupted",
          ended: this.#now(),
          integrity: null,
        };
        await artifact.write("manifest.json", previous, true);
      }
      return await this.#execute(previous, plan, artifact, options);
    } finally {
      await release();
    }
  }

  async #verifyResumeRecords(artifact: RunRecords, plan: Plan): Promise<void> {
    const finalized = await artifact.finalization();
    if (!finalized) return;
    const sealed = new Set(finalized.records);
    const directories = plan.semantic ? ["budget", "semantic"] : ["budget"];
    for (const { id } of plan.trials) {
      const base = "trials/" + id;
      if (
        !sealed.has(base + "/result.json") &&
        (await artifact.files(base)).includes("result.json")
      ) {
        throw new EvaluationFault(
          "evidence",
          "RESUME_UNSEALED_EVIDENCE",
          "An unsealed result would alter the finalized observation",
        );
      }
      directories.push(base + "/attempts");
    }
    for (const path of directories) {
      const files = await artifact.files(path);
      if (files.some((name) => !sealed.has(path + "/" + name))) {
        throw new EvaluationFault(
          "evidence",
          "RESUME_UNSEALED_EVIDENCE",
          "Unsealed records would alter the finalized attempt or budget history",
        );
      }
    }
  }

  async #authorizeSemantic(plan: Plan, live: boolean): Promise<void> {
    if (!plan.semantic) return;
    if (!this.#semantic)
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_JUDGE_UNAVAILABLE",
        "Semantic execution requires an evaluator service",
      );
    await this.#semantic.authorizePolicy(plan, plan.semantic, live);
  }

  async #execute(
    previous: Manifest,
    plan: Plan,
    artifacts: RunRecords,
    options: ExecutionOptions,
  ): Promise<RunOutput> {
    const { signal, live } = options;
    const semantic =
      (await this.#semantic?.open(artifacts, plan, live)) ?? null;
    Lifecycle.run(previous.status, "running");
    const started: Manifest = {
      ...previous,
      status: "running",
      started: previous.started ?? this.#now(),
      ended: null,
      integrity: null,
      failure: null,
    };
    await artifacts.write("manifest.json", started, true);
    const cap = plan.profile.budget;
    const budget = new BudgetAdmission(
      new Budget(
        plan.profile.limit.maxAttempts,
        cap.mode === "estimated" ? cap : undefined,
        Coordinator.#pairedTrials(plan),
      ),
    );
    const dispatch = new AbortController();
    const context: ExecutionContext = {
      run: started.run,
      plan,
      artifacts,
      signal,
      dispatch: AbortSignal.any([signal, dispatch.signal]),
      budget,
      grades: new Permits(plan.profile.limit.graderConcurrency),
      environment: started.environment,
      semantic,
    };
    const results = new Map<string, TrialResult>();
    const pending: PlannedTrial[] = [];
    let failure: Failure | null = null;
    const segment = randomUUID();
    try {
      for (const trial of plan.trials) {
        await this.#recoverAttempts(context, trial);
        const existing = await artifacts.result(trial);
        if (existing) {
          if (semantic)
            await semantic.verifyTrial(
              trial,
              await artifacts.attempts(trial),
              existing,
            );
          results.set(trial.id, existing);
        } else pending.push(trial);
      }
      for (const file of (await artifacts.files("budget")).filter((entry) =>
        entry.endsWith(".started.json"),
      )) {
        const name = file.slice(0, -".started.json".length);
        const recorded = await artifacts.optional(
          "budget/" + name + ".json",
          budgetRecord,
        );
        budget.restore(
          "judge",
          recorded
            ? ResourceUsage.measured(recorded.value.usage, plan.profile.budget)
            : null,
        );
      }
    } catch (error) {
      failure = this.#failure(
        error,
        "persistence",
        "RECOVERY_FAILED",
        "Could not safely reconcile existing run evidence",
      );
    }
    await artifacts.log({
      timestamp: this.#now(),
      run: started.run,
      type: "run-start",
      segment,
      pending: pending.length,
    });
    let cursor = 0;
    const work = async (): Promise<void> => {
      while (!signal.aborted && failure === null) {
        const trial = pending[cursor];
        cursor += 1;
        if (!trial) return;
        try {
          const result = await this.#trial(context, trial);
          const base = "trials/" + trial.id + "/";
          const file =
            result.status === "cancelled" ||
            result.status === "interrupted" ||
            result.status === "budget-exhausted"
              ? "partial/" + segment + ".json"
              : "result.json";
          await artifacts.write(base + file, result);
          results.set(trial.id, result);
          await this.#log(context, trial, "finalized", {
            status: result.status,
            verdict: result.verdict,
            record: base + file,
          });
        } catch (error) {
          failure = this.#failure(
            error,
            "persistence",
            "TRIAL_PERSISTENCE_FAILED",
            "Candidate observation could not be finalized",
          );
          dispatch.abort();
        }
      }
    };
    await Promise.all(
      Array.from(
        {
          length: Math.min(pending.length, plan.profile.limit.agentConcurrency),
        },
        work,
      ),
    );
    for (const trial of pending) {
      if (results.has(trial.id)) continue;
      const durable = await artifacts.result(trial);
      if (durable) {
        results.set(trial.id, durable);
        continue;
      }
      const outcome = this.#terminal(
        context,
        trial,
        signal.aborted ? "cancelled" : "interrupted",
        failure ?? {
          category: "cancellation",
          code: "NOT_DISPATCHED",
          message: "Dispatch stopped before observation started",
          retryable: false,
        },
        await artifacts.attempts(trial),
      );
      await artifacts.write(
        "trials/" + trial.id + "/partial/" + segment + ".json",
        outcome,
      );
      results.set(trial.id, outcome);
    }
    budget.releaseUnused();
    if (plan.semantic) {
      const replay = await SemanticRun.load(artifacts, plan, plan.semantic);
      for (const trial of plan.trials) {
        const result = results.get(trial.id);
        if (result)
          await replay.verifyTrial(
            trial,
            await artifacts.attempts(trial),
            result,
          );
      }
    }
    Lifecycle.run("running", "finalizing");
    await artifacts.write(
      "manifest.json",
      { ...started, status: "finalizing" },
      true,
    );
    const budgetFailure = [...results.values()].some(
      (result) =>
        result.status === "budget-exhausted" ||
        result.grades.some(
          (grade) =>
            grade.failure?.category === "budget" &&
            (!grade.semantic || grade.required),
        ),
    );
    if (
      budgetFailure ||
      budget.status.overshoot > 0 ||
      (semantic?.usage.overshootUsdMicros ?? 0) > 0
    )
      failure ??= {
        category: "budget",
        code: "RUN_BUDGET_EXHAUSTED",
        message: "Run did not fit its execution or estimated usage budget",
        retryable: false,
      };
    const terminal = signal.aborted
      ? "cancelled"
      : failure
        ? "failed"
        : "completed";
    Lifecycle.run("finalizing", terminal);
    const finalized: Manifest = {
      ...started,
      status: terminal,
      ended: this.#now(),
      failure,
    };
    const summary = RunReport.summarize(
      plan,
      finalized,
      results,
      budget.status,
      semantic?.usage,
    );
    const attemptNumbers = new Map<string, number>();
    const records = ["plan.json"];
    const directory = "finalizations/" + segment;
    for (const trial of plan.trials) {
      const base = "trials/" + trial.id;
      const attempts = await artifacts.files(base + "/attempts");
      attemptNumbers.set(
        trial.id,
        attempts.filter((name) => /^\d{5}\.json$/.test(name)).length,
      );
      records.push(...attempts.map((name) => base + "/attempts/" + name));
      const result = base + "/result.json";
      const partial = base + "/partial/" + segment + ".json";
      const outcomes = [
        (await artifacts.optional(result, z.json())) ? result : null,
        (await artifacts.optional(partial, z.json())) ? partial : null,
      ].filter((path) => path !== null);
      if (outcomes.length !== 1) {
        throw new EvaluationFault(
          "persistence",
          "TRIAL_OUTCOME_NOT_DURABLE",
          "Finalization requires one persisted outcome per planned trial",
        );
      }
      records.push(...outcomes);
    }
    await artifacts.write(directory + ".summary.json", summary);
    await artifacts.write(directory + ".report.json", {
      format: "markdown",
      body: Reporting.markdown(summary),
    });
    await artifacts.write(
      directory + ".failures.json",
      Reporting.failures(plan, finalized, results, attemptNumbers),
    );
    records.push(
      directory + ".summary.json",
      directory + ".report.json",
      directory + ".failures.json",
    );
    records.push(
      ...(await artifacts.files("budget")).map((name) => "budget/" + name),
    );
    if (semantic)
      records.push(
        ...(await artifacts.files("semantic")).map(
          (name) => "semantic/" + name,
        ),
      );
    const integrity = await artifacts.seal(terminal, plan.digest, records);
    await artifacts.write("manifest.json", { ...finalized, integrity }, true);
    await artifacts.log({
      timestamp: this.#now(),
      run: started.run,
      type: "run-finalized",
      status: terminal,
      segment,
      integrity,
      acceptance: summary.acceptance,
    });
    return { summary, path: artifacts.path };
  }

  async #trial(
    context: ExecutionContext,
    trial: PlannedTrial,
  ): Promise<TrialResult> {
    const entry = context.plan.cases.find(
      (candidate) => candidate.definition.id === trial.case,
    );
    if (!entry || entry.digest !== trial.caseDigest)
      throw new EvaluationFault(
        "evidence",
        "MISSING_PLANNED_CASE",
        "Trial references a different case revision",
      );
    const profile = {
      ...context.plan.profile,
      limit: {
        ...context.plan.profile.limit,
        agentMs: Math.min(
          context.plan.profile.limit.agentMs,
          entry.definition.limits.agentMs ?? Infinity,
        ),
        workspaceBytes: Math.min(
          context.plan.profile.limit.workspaceBytes,
          entry.definition.limits.workspaceBytes ?? Infinity,
        ),
      },
    };
    const skills = trial.skillDigests.map((digest) => {
      const selected = context.plan.skills.find(
        (skill) => skill.digest === digest,
      );
      if (!selected)
        throw new EvaluationFault(
          "evidence",
          "MISSING_PLANNED_SKILL",
          "A planned skill snapshot is unavailable",
        );
      return selected;
    });
    const attempts = await context.artifacts.attempts(trial);
    let status: TrialStage = "pending";
    const next = async (
      target: TrialStage,
      details: object = {},
    ): Promise<void> => {
      Lifecycle.trial(status, target);
      status = target;
      await this.#log(context, trial, target, details);
    };
    let latest = attempts.at(-1)?.value;
    let retryableFailures = attempts.filter(
      ({ value }) => value.agent.error?.retryable,
    ).length;
    const age = Date.now();
    // A prior completed execution with interrupted grading keeps its captured state.
    if (
      !latest ||
      latest.agent.status === "cancelled" ||
      latest.agent.status === "interrupted" ||
      (latest.agent.error?.retryable &&
        retryableFailures <= profile.limit.retries)
    ) {
      do {
        if (context.signal.aborted) break;
        const reservation = await context.budget.reserve(
          "agent",
          context.dispatch,
          trial.id,
        );
        if (!reservation) {
          if (context.dispatch.aborted) break;
          return this.#terminal(
            context,
            trial,
            "budget-exhausted",
            {
              category: "budget",
              code: "ATTEMPT_RESERVATION_DENIED",
              message: "No resources remain to start an attempt",
              retryable: false,
            },
            attempts,
          );
        }
        let measured: number | null = null;
        let retryable: boolean;
        try {
          const attempt = attempts.length + 1;
          await next("preparing", { attempt });
          const prefix = this.#attemptPath(trial, attempt);
          const name = Coordinator.workspaceName(context.run, trial, attempt);
          const started = this.#now();
          await context.artifacts.write(prefix + ".started.json", {
            workspace: name,
            started,
          });
          let workspace: Workspace | null = null;
          let quarantine = false;
          let result: AgentResult;
          let captured: {
            snapshot: Attempt["snapshot"];
            changes: Attempt["changes"];
            evidenceError: Failure | null;
          };
          const task =
            trial.routing === "explicit" && skills.length > 0
              ? entry.task +
                "\n\nUse these available skills for this task: " +
                skills.map((skill) => "$" + skill.id).join(", ") +
                "."
              : entry.task;
          try {
            workspace = await this.#workspaces.create(
              entry,
              skills,
              name,
              context.run,
            );
            await next("executing", { attempt });
            result = await this.#agents.run({
              run: context.run,
              trial,
              attempt,
              workspace,
              task,
              skills,
              profile,
              signal: context.signal,
            });
            measured = ResourceUsage.measured(result.usage, profile.budget);
            await next("collecting", {
              attempt,
              session: result.session,
              durationMs: result.usage.durationMs,
            });
            captured = await this.#capture(
              entry,
              workspace,
              profile.limit.workspaceBytes,
            );
          } catch (error) {
            const issue = this.#failure(
              error,
              workspace ? "agent" : "workspace",
              workspace ? "AGENT_FAILED" : "PREPARATION_FAILED",
              workspace
                ? "Agent execution or teardown failed"
                : "Fresh workspace could not be prepared",
            );
            if (issue.code === "OCI_TEARDOWN_UNCONFIRMED") {
              quarantine = true;
              throw new EvaluationFault(
                issue.category,
                issue.code,
                issue.message,
              );
            }
            result = this.#unavailable(
              context,
              context.signal.aborted ? "cancelled" : "failed",
              issue,
            );
            await next("collecting", { attempt, error: issue.code });
            captured = { snapshot: null, changes: null, evidenceError: issue };
          } finally {
            if (workspace && !quarantine)
              await this.#workspaces.remove(workspace);
          }
          const capturedAt = this.#now();
          const prompt = this.#redactor.clean(task);
          latest = {
            schemaVersion: 1,
            run: context.run,
            trial: trial.id,
            attempt,
            workspace: name,
            started,
            ended: capturedAt,
            agent: result,
            initial: entry.fixtureDigest,
            ...captured,
            prompt,
            evidence: [
              {
                id: "prompt",
                type: "prompt",
                source: "plan",
                sha256: CanonicalJson.hash(prompt),
                reference: "#prompt",
                collected: capturedAt,
                status: prompt === task ? "complete" : "redacted",
              },
              {
                id: "initial",
                type: "initial",
                source: "plan",
                sha256: entry.fixtureDigest,
                reference: "plan.json",
                collected: capturedAt,
                status: "complete",
              },
              {
                id: "files",
                type: "snapshot",
                source: "worker",
                sha256: captured.snapshot
                  ? CanonicalJson.digest(captured.snapshot)
                  : null,
                reference: "#snapshot",
                collected: capturedAt,
                status: captured.snapshot ? "complete" : "missing",
              },
              {
                id: "changes",
                type: "changes",
                source: "worker",
                sha256: captured.changes
                  ? CanonicalJson.digest(captured.changes)
                  : null,
                reference: "#changes",
                collected: capturedAt,
                status: captured.changes ? "complete" : "missing",
              },
              {
                id: "trace",
                type: "trace",
                source: "adapter",
                sha256: CanonicalJson.digest(result.events),
                reference: "#agent.events",
                collected: capturedAt,
                status: result.traceComplete ? "complete" : "incomplete",
              },
              {
                id: "stdout",
                type: "stdout",
                source: "adapter",
                sha256: CanonicalJson.hash(result.stdout),
                reference: "#agent.stdout",
                collected: capturedAt,
                status: result.redacted
                  ? "redacted"
                  : result.traceComplete
                    ? "complete"
                    : "incomplete",
              },
              {
                id: "stderr",
                type: "stderr",
                source: "adapter",
                sha256: CanonicalJson.hash(result.stderr),
                reference: "#agent.stderr",
                collected: capturedAt,
                status: result.redacted ? "redacted" : "complete",
              },
              {
                id: "response",
                type: "assertion",
                source: "agent-assertion",
                sha256:
                  result.finalResponse === null
                    ? null
                    : CanonicalJson.hash(result.finalResponse),
                reference: "#agent.finalResponse",
                collected: capturedAt,
                status:
                  result.finalResponse === null
                    ? "missing"
                    : result.redacted
                      ? "redacted"
                      : "complete",
              },
              {
                id: "usage",
                type: "usage",
                source: "adapter",
                sha256: CanonicalJson.digest(result.usage),
                reference: "#agent.usage",
                collected: capturedAt,
                status:
                  result.usage.inputTokens === null ? "incomplete" : "complete",
              },
            ],
          };
          const sha256 = await context.artifacts.write(
            prefix + ".json",
            latest,
          );
          attempts.push({ value: latest, sha256 });
          retryable = Boolean(result.error?.retryable);
        } finally {
          context.budget.reconcile(reservation, measured);
        }
        if (!retryable) break;
        retryableFailures += 1;
        if (retryableFailures > profile.limit.retries) break;
        await delay(
          profile.limit.backoffMs * Math.pow(2, retryableFailures - 1),
          undefined,
          { signal: context.signal },
        ).catch(() => undefined);
      } while (!context.signal.aborted);
    }
    if (context.signal.aborted) {
      return this.#terminal(
        context,
        trial,
        "cancelled",
        {
          category: "cancellation",
          code: "OPERATOR_CANCELLED",
          message: "Operator stopped execution",
          retryable: false,
        },
        attempts,
      );
    }
    if (!latest)
      return this.#terminal(context, trial, "interrupted", null, attempts);
    if (latest.agent.status !== "succeeded")
      return this.#terminal(
        context,
        trial,
        latest.agent.status,
        latest.agent.error,
        attempts,
      );
    if (status === "pending") {
      await next("preparing", { recoveredEvidence: true });
      await next("collecting", { recoveredEvidence: true });
    }
    await next("grading", { attempt: latest.attempt });
    const observation = latest;
    const assessed = await Promise.allSettled(
      entry.definition.graders.map((grader) =>
        context.grades.use(async () => {
          const judge =
            GradingEngine.legacyJudgeEligible(grader) &&
            profile.judge.mode === "promptfoo" &&
            !context.signal.aborted;
          const reservation = judge
            ? await context.budget.reserve("judge", context.signal)
            : undefined;
          const operation =
            "budget/" + trial.id + "-" + grader.id + "-" + randomUUID();
          let measured: number | null = null;
          try {
            if (reservation)
              await context.artifacts.write(operation + ".started.json", {
                kind: "judge",
                time: this.#now(),
              });
            const grade = await this.#grading.assess(
              grader,
              { entry, attempt: observation, profile, signal: context.signal },
              Boolean(reservation),
            );
            if (reservation) {
              const usage = grade.judge?.usage ?? ResourceUsage.empty();
              measured = ResourceUsage.measured(usage, profile.budget);
              await context.artifacts.write(operation + ".json", { usage });
            }
            if (judge && !reservation && !context.signal.aborted)
              return {
                ...grade,
                failure: {
                  category: "budget" as const,
                  code: "JUDGE_RESERVATION_DENIED",
                  message: "No resources remain for independent judge",
                  retryable: false,
                },
              };
            return grade;
          } finally {
            if (reservation) context.budget.reconcile(reservation, measured);
          }
        }),
      ),
    );
    let grades = assessed.map((result) => {
      if (result.status === "rejected") throw result.reason;
      return result.value;
    });
    const captured = attempts.at(-1);
    if (context.semantic && captured && !context.signal.aborted)
      grades = await context.semantic.apply(
        trial,
        0,
        captured,
        entry.fixture,
        grades,
        context.dispatch,
        (dispatch) => context.grades.use(dispatch),
      );
    if (context.signal.aborted)
      return this.#terminal(context, trial, "cancelled", null, attempts);
    const verdict = TrialAssessment.verdict("succeeded", grades);
    const provenance = entry.definition.provenance;
    return {
      schemaVersion: 1,
      run: context.run,
      trial: trial.id,
      status: "succeeded",
      verdict,
      ...(typeof provenance !== "string" ? { provenance } : {}),
      grades,
      failure:
        verdict === "fail"
          ? {
              category: "engineering",
              code: "MANDATORY_CRITERION_FAILED",
              message: "At least one mandatory criterion failed",
              retryable: false,
            }
          : observation.evidenceError,
      attemptDigests: attempts.map(({ sha256 }) => sha256),
      ageMs: Date.now() - age,
      evidenceComplete:
        observation.evidenceError === null && observation.agent.traceComplete,
      ...(observation.evidenceError?.code === "SENSITIVE_SNAPSHOT"
        ? { evidenceWithheld: true }
        : {}),
      usage: ResourceUsage.total(
        attempts.map(({ value }) => value.agent.usage),
      ),
      gradeUsage: ResourceUsage.total(
        grades.flatMap(({ judge, semantic }) =>
          judge
            ? [judge.usage]
            : semantic?.requests.length
              ? [semantic.usage]
              : [],
        ),
      ),
    };
  }

  async #recoverAttempts(
    context: ExecutionContext,
    trial: PlannedTrial,
  ): Promise<void> {
    const files = await context.artifacts.files(
      "trials/" + trial.id + "/attempts",
    );
    for (const file of files.filter((entry) =>
      /^\d{5}\.started\.json$/.test(entry),
    )) {
      const attempt = Number(file.slice(0, 5));
      const prefix = this.#attemptPath(trial, attempt);
      const existing = await context.artifacts.optional(
        prefix + ".json",
        attemptSchema,
      );
      if (existing) {
        context.budget.restore(
          "agent",
          ResourceUsage.measured(
            existing.value.agent.usage,
            context.plan.profile.budget,
          ),
          trial.id,
        );
        continue;
      }
      const started = await context.artifacts.read(
        prefix + ".started.json",
        startSchema,
      );
      await this.#agents.abandon(
        context.run,
        trial,
        attempt,
        context.plan.profile,
      );
      const issue = {
        category: "cancellation" as const,
        code: "STALE_ATTEMPT",
        message: "Previous owner exited before collecting evidence",
        retryable: false,
      };
      const entry = context.plan.cases.find(
        (entry) => entry.definition.id === trial.case,
      );
      if (!entry)
        throw new EvaluationFault(
          "evidence",
          "PLAN_CASE_UNAVAILABLE",
          "Cannot recover attempt without its planned case",
        );
      await context.artifacts.write(prefix + ".json", {
        schemaVersion: 1,
        run: context.run,
        trial: trial.id,
        attempt,
        workspace: started.value.workspace,
        started: started.value.started,
        ended: this.#now(),
        agent: this.#unavailable(context, "interrupted", issue),
        initial: entry.fixtureDigest,
        prompt: null,
        evidence: [],
        snapshot: null,
        changes: null,
        evidenceError: issue,
      });
      context.budget.restore("agent", null, trial.id);
    }
  }

  static #pairedTrials(plan: Plan): [string, string][] {
    const [left, right] = plan.experiment.variants;
    if (plan.experiment.variants.length !== 2 || !left || !right) return [];
    const key = (trial: PlannedTrial): string =>
      CanonicalJson.serialize([trial.case, trial.repetition]);
    const counterparts = new Map(
      plan.trials
        .filter(({ variant }) => variant === right.id)
        .map((trial) => [key(trial), trial.id]),
    );
    return plan.trials
      .filter(({ variant }) => variant === left.id)
      .flatMap((trial) => {
        const mate = counterparts.get(key(trial));
        return mate === undefined ? [] : [[trial.id, mate]];
      });
  }

  async #capture(entry: ResolvedCase, workspace: Workspace, limit: number) {
    try {
      const snapshot = await this.#workspaces.capture(workspace, limit);
      const before = new Map(entry.fixture.map((file) => [file.path, file]));
      const after = new Map(snapshot.map((file) => [file.path, file]));
      const paths = [...new Set([...before.keys(), ...after.keys()])].sort(
        CanonicalJson.compare,
      );
      const changes: Change[] = [];
      for (const path of paths) {
        const previous = before.get(path);
        const next = after.get(path);
        if (
          previous?.sha256 !== next?.sha256 ||
          previous?.executable !== next?.executable
        ) {
          changes.push({
            path,
            before: previous?.sha256 ?? null,
            after: next?.sha256 ?? null,
            kind: previous ? (next ? "modified" : "deleted") : "added",
          });
        }
      }
      return { snapshot, changes, evidenceError: null };
    } catch (error) {
      return {
        snapshot: null,
        changes: null,
        evidenceError: this.#failure(
          error,
          "evidence",
          "SNAPSHOT_INCOMPLETE",
          "Cannot safely capture complete workspace",
        ),
      };
    }
  }

  #terminal(
    context: ExecutionContext,
    trial: PlannedTrial,
    status: TrialResult["status"],
    failure: Failure | null,
    attempts: readonly {
      readonly value: Attempt;
      readonly sha256: string;
    }[] = [],
  ): TrialResult {
    const provenance = context.plan.cases.find(
      ({ definition }) => definition.id === trial.case,
    )?.definition.provenance;
    return {
      schemaVersion: 1,
      run: context.run,
      trial: trial.id,
      status,
      verdict: "not-evaluated",
      ...(provenance && typeof provenance !== "string" ? { provenance } : {}),
      attemptDigests: attempts.map(({ sha256 }) => sha256),
      grades: [],
      failure,
      ageMs: 0,
      evidenceComplete: false,
      ...(attempts.at(-1)?.value.evidenceError?.code === "SENSITIVE_SNAPSHOT"
        ? { evidenceWithheld: true }
        : {}),
      usage: ResourceUsage.total(
        attempts.map(({ value }) => value.agent.usage),
      ),
      gradeUsage: ResourceUsage.empty(),
    };
  }

  #unavailable(
    context: ExecutionContext,
    status: AgentResult["status"],
    issue: Failure,
  ): AgentResult {
    return {
      adapter: context.plan.profile.agent.adapter,
      version: context.environment.adapterVersion,
      status,
      termination: issue.code,
      error: issue,
      exit: null,
      signal: null,
      stdout: "",
      stderr: "",
      redacted: false,
      traceComplete: false,
      observability: "none",
      session: null,
      events: [],
      finalResponse: null,
      requestedModel: context.plan.profile.agent.model,
      effectiveModel: null,
      requestedReasoning: context.plan.profile.agent.reasoning,
      effectiveReasoning: null,
      usage: ResourceUsage.empty(),
    };
  }

  #failure(
    error: unknown,
    category: Failure["category"],
    code: string,
    message: string,
  ): Failure {
    const value = EvaluationFault.from(
      error,
      new EvaluationFault(category, code, message),
    );
    return {
      category: value.category,
      code: value.code,
      message: this.#redactor.clean(value.message),
      retryable: value.retryable,
    };
  }

  #now(): string {
    return new Date().toISOString();
  }

  #attemptPath(trial: PlannedTrial, attempt: number): string {
    return (
      "trials/" + trial.id + "/attempts/" + String(attempt).padStart(5, "0")
    );
  }

  async #log(
    context: ExecutionContext,
    trial: PlannedTrial,
    state: TrialStage,
    details: object,
  ): Promise<void> {
    await context.artifacts.log({
      timestamp: this.#now(),
      type: "trial-state",
      run: context.run,
      trial: trial.id,
      case: trial.case,
      variant: trial.variant,
      state,
      ...details,
    });
  }

  #environmentDifferences(before: Environment, after: Environment): string[] {
    return Object.entries(before)
      .filter(
        ([key, value]) =>
          CanonicalJson.digest(value) !==
          CanonicalJson.digest(
            Object.entries(after).find(([name]) => name === key)?.[1] ?? null,
          ),
      )
      .map(([key]) => key);
  }

  public static workspaceName(
    run: RunId,
    trial: PlannedTrial,
    attempt: number,
  ): string {
    return "eeh-" + run + "-" + trial.id.slice(0, 20) + "-" + String(attempt);
  }
}
