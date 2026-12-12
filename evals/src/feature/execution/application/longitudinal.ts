import { z } from "zod";
import type {
  RunRecords,
  RunStore,
  Stored,
} from "../../evidence/application/artifacts.port.js";
import {
  LongitudinalPlan,
  stages,
} from "../../experiment/domain/longitudinal-plan.js";
import type {
  Predecessor,
  Stage,
} from "../../experiment/domain/longitudinal-plan.js";
import type { ExperimentPlan } from "../../experiment/domain/experiment-plan.js";
import type {
  FrozenFile,
  Plan,
  PlannedTrial,
  ResolvedCase,
} from "../../experiment/domain/plan.schema.js";
import type { HistoricalAssessments } from "../../grading/application/historical-assessments.js";
import { blindedReviewReceipt } from "../../grading/application/longitudinal-reviews.js";
import { SemanticRun } from "../../grading/application/semantic-assessments.js";
import type { SemanticAssessments } from "../../grading/application/semantic-assessments.js";
import { TrialAssessment } from "../../grading/domain/assessment.js";
import { RecordedRun } from "../../reporting/application/recorded-run.js";
import { LongitudinalReport } from "../../reporting/domain/longitudinal-report.js";
import type {
  StageObservation,
  TrajectoryObservation,
} from "../../reporting/domain/longitudinal-report.js";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { digest, runId } from "../../../shared/identifiers.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import { Budget } from "../domain/budget.js";
import type { Manifest } from "../domain/records.schema.js";
import { environmentSchema, failureSchema } from "../domain/records.schema.js";
import { ResourceUsage } from "../domain/usage.js";
import type { Coordinator } from "./coordinator.js";
import type { RunId } from "./ports.js";

type Store = RunStore & { get(id: string): Promise<RunRecords> };
interface Options {
  readonly live: boolean;
  readonly signal: AbortSignal;
  readonly reviews?: ReadonlyMap<string, readonly string[]>;
}
const intentSchema = z.strictObject({ run: runId, plan: digest });
const approvalSchema = z.strictObject({
  attempt: digest,
  reviews: z.array(digest).min(1),
});
const admissionSchema = z.tuple([digest, digest]);

interface Subject {
  readonly parent: RunRecords;
  readonly store: Store;
  readonly manifest: Manifest;
  readonly plan: Plan;
  readonly trial: PlannedTrial;
  readonly entry: ResolvedCase;
}

export class LongitudinalExecution {
  public constructor(
    private readonly coordinator: Coordinator,
    private readonly historical: HistoricalAssessments,
    private readonly semantic?: SemanticAssessments,
  ) {}

  public async start(plan: ExperimentPlan, store: Store, options: Options) {
    LongitudinalPlan.validate(plan.data);
    if (plan.data.longitudinal?.version !== 2)
      throw new EvaluationFault(
        "configuration",
        "LONGITUDINAL_PLAN_VERSION_REQUIRED",
        "Freeze a current longitudinal plan before starting a new programme",
      );
    await this.#authorizeSemantic(plan.data, options.live);
    const { artifacts, manifest } = await this.coordinator.register(
      plan,
      store,
      options,
    );
    await artifacts.write(
      "longitudinal/environment.json",
      manifest.environment,
    );
    return await this.resume(store, artifacts, options);
  }

  public async resume(store: Store, parent: RunRecords, options: Options) {
    const { plan, manifest } = await this.#programme(parent);
    if (manifest.integrity) return await this.report(store, parent);
    this.#checkReviews(plan, options.reviews);
    await this.#authorizeSemantic(plan, options.live);
    if (manifest.classification === "live" && !options.live)
      throw new EvaluationFault(
        "configuration",
        "LIVE_OPT_IN_REQUIRED",
        "Use --live to authorize live longitudinal execution",
      );
    const release = await parent.claim(true);
    try {
      const current = await parent.manifest();
      if (current.integrity) return await this.report(store, parent);
      const running: Manifest = {
        ...current,
        status: "running",
        started: current.started ?? new Date().toISOString(),
      };
      await parent.write("manifest.json", running, true);
      const semantic =
        (await this.semantic?.open(parent, plan, options.live)) ?? null;
      const subject = this.#subjects(parent, store, running, plan);
      const pairs = LongitudinalPlan.pairs(plan);
      const saved = await this.#observe(parent, store, running, plan, semantic);
      const known = new Map(
        saved.trajectories.flatMap(({ stages }) =>
          stages.flatMap((stage) =>
            stage.run && stage.attempted ? [[stage.run, stage] as const] : [],
          ),
        ),
      );
      for (const [run, ids] of options.reviews ?? []) {
        const stage = known.get(runId.parse(run));
        if (
          !stage?.run ||
          !stage.trial ||
          (stage.outcome !== "pending-assessment" &&
            !ids.every((id) => stage.reviews.includes(id)))
        )
          throw new EvaluationFault(
            "grading",
            "REVIEW_STAGE_UNKNOWN",
            "The selected human assessment does not belong to a pending stage",
          );
        await this.#approved(parent, await store.get(stage.run), stage, ids);
      }
      for (const [first, second] of pairs) {
        if (options.signal.aborted) break;
        const path = "longitudinal/admissions/" + first.id + ".json";
        const admission = await parent.optional(path, admissionSchema);
        if (!admission) {
          const report = await this.#observe(
            parent,
            store,
            running,
            plan,
            semantic,
          );
          const budget = this.#budget(plan, report.trajectories);
          if (!budget.reserve("agent", first.id)) continue;
          if (!budget.reserve("agent", second.id))
            throw new EvaluationFault(
              "budget",
              "LONGITUDINAL_RESERVATION",
              "A paired trajectory lost its reserved admission",
            );
          await parent.write(path, [first.id, second.id]);
        }
        await this.#trajectory(subject(first), true, semantic, options, known);
        if (!options.signal.aborted)
          await this.#trajectory(
            subject(second),
            true,
            semantic,
            options,
            known,
          );
      }
      const result = await this.#observe(
        parent,
        store,
        running,
        plan,
        plan.semantic
          ? await SemanticRun.load(parent, plan, plan.semantic)
          : null,
      );
      if (
        !options.signal.aborted &&
        result.trajectories.every(({ outcome }) => outcome !== "pending")
      ) {
        const paths = [
          "plan.json",
          "longitudinal/environment.json",
          ...(await this.#paths(parent, "admissions")),
          ...(await this.#paths(parent, "intents")),
          ...(await this.#paths(parent, "faults")),
          ...(await this.#paths(parent, "approvals")),
          ...(await this.#paths(parent, "blinded-reviews")),
          ...(semantic
            ? (await parent.files("semantic")).map((name) => "semantic/" + name)
            : []),
          "longitudinal.summary.json",
          "longitudinal.failures.json",
        ];
        await this.#writeOnce(parent, "longitudinal.summary.json", result);
        await this.#writeOnce(
          parent,
          "longitudinal.failures.json",
          result.trajectories.flatMap(({ stages }) =>
            stages.filter(
              ({ outcome }) =>
                outcome !== "passed" && outcome !== "not-reached",
            ),
          ),
        );
        const integrity = await parent.seal("completed", plan.digest, paths);
        await parent.write(
          "manifest.json",
          {
            ...running,
            status: "completed",
            ended: new Date().toISOString(),
            integrity,
          },
          true,
        );
      }
      return result;
    } finally {
      await release();
    }
  }

  public async report(
    store: Store,
    parent: RunRecords,
    reviews: ReadonlyMap<string, readonly string[]> = new Map(),
  ) {
    const { plan, manifest } = await this.#programme(parent);
    this.#checkReviews(plan, reviews);
    const semantic = plan.semantic
      ? await SemanticRun.load(parent, plan, plan.semantic)
      : null;
    const result = await this.#observe(parent, store, manifest, plan, semantic);
    if (manifest.integrity) {
      const saved = await parent.read("longitudinal.summary.json", z.json());
      if (saved.sha256 !== CanonicalJson.digest(result))
        throw new EvaluationFault(
          "evidence",
          "LONGITUDINAL_REPORT_MISMATCH",
          "Trajectory evidence differs from the sealed programme summary",
        );
    }
    if (!reviews.size) return result;
    const remaining = new Set(reviews.keys());
    const trajectories = [];
    for (const trajectory of result.trajectories) {
      const observed = [];
      for (const stage of trajectory.stages) {
        const selected = stage.run ? reviews.get(stage.run) : undefined;
        if (
          !selected ||
          !stage.run ||
          !stage.trial ||
          stage.outcome === "contaminated"
        ) {
          observed.push(stage);
          continue;
        }
        const ids = [...new Set([...stage.reviews, ...selected])];
        const grades = await this.#approved(
          parent,
          await store.get(stage.run),
          stage,
          ids,
        );
        if (
          CanonicalJson.digest(grades.filter(({ required }) => required)) !==
          CanonicalJson.digest(stage.grades.filter(({ required }) => required))
        )
          throw new EvaluationFault(
            "grading",
            "REVIEW_PROGRESSION_REQUIRED",
            "Use longitudinal resume to apply a mandatory progression assessment",
          );
        observed.push({ ...stage, grades, reviews: ids });
        remaining.delete(stage.run);
      }
      trajectories.push({ ...trajectory, stages: observed });
    }
    if (remaining.size)
      throw new EvaluationFault(
        "grading",
        "REVIEW_STAGE_UNKNOWN",
        "A selected human review refers to an unavailable stage",
      );
    return LongitudinalReport.build(
      manifest.run,
      plan,
      trajectories,
      this.#budget(plan, trajectories).status,
    );
  }

  async #authorizeSemantic(plan: Plan, live: boolean): Promise<void> {
    if (!plan.semantic) return;
    if (!this.semantic)
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_JUDGE_UNAVAILABLE",
        "Semantic execution requires an evaluator service",
      );
    await this.semantic.authorizePolicy(plan, plan.semantic, live);
  }

  #checkReviews(
    plan: Plan,
    reviews?: ReadonlyMap<string, readonly string[]>,
  ): void {
    if (plan.semantic && reviews?.size)
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_POLICY_FROZEN",
        "The frozen automated policy keeps its original progression decisions",
      );
  }

  async #programme(parent: RunRecords) {
    await parent.seals();
    const [resolved, manifest] = await Promise.all([
      parent.plan(),
      parent.manifest(),
    ]);
    const plan = resolved.data;
    LongitudinalPlan.validate(plan);
    if (manifest.plan !== plan.digest)
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_PLAN_MISMATCH",
        "The programme manifest and frozen plan differ",
      );
    const environment = await parent.read(
      "longitudinal/environment.json",
      environmentSchema,
    );
    if (CanonicalJson.digest(manifest.environment) !== environment.sha256)
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_ENVIRONMENT_CHANGED",
        "The programme environment differs from its frozen record",
      );
    return { plan, manifest };
  }

  #subjects(parent: RunRecords, store: Store, manifest: Manifest, plan: Plan) {
    return (trial: PlannedTrial): Subject => ({
      parent,
      store,
      manifest,
      plan,
      trial,
      entry: plan.cases.find(({ definition }) => definition.id === trial.case)!,
    });
  }

  async #observe(
    parent: RunRecords,
    store: Store,
    manifest: Manifest,
    plan: Plan,
    semantic: SemanticRun | null,
  ) {
    const subject = this.#subjects(parent, store, manifest, plan);
    const trajectories: TrajectoryObservation[] = [];
    for (const [first, second] of LongitudinalPlan.pairs(plan)) {
      const allocated = (
        await parent.optional(
          "longitudinal/admissions/" + first.id + ".json",
          admissionSchema,
        )
      )?.value;
      if (
        allocated &&
        (allocated[0] !== first.id || allocated[1] !== second.id)
      )
        throw new EvaluationFault(
          "evidence",
          "LONGITUDINAL_ADMISSION_MISMATCH",
          "The saved admission belongs to another pair",
        );
      for (const trial of [first, second]) {
        trajectories.push(
          await this.#trajectory(subject(trial), Boolean(allocated), semantic),
        );
      }
    }
    const budget = this.#budget(plan, trajectories);
    return LongitudinalReport.build(
      manifest.run,
      plan,
      trajectories,
      budget.status,
      semantic?.usage,
    );
  }

  #budget(plan: Plan, trajectories: readonly TrajectoryObservation[]): Budget {
    const estimate = plan.profile.budget;
    const planned =
      estimate.mode === "estimated"
        ? { ...estimate, perOperation: stages.length * estimate.perOperation }
        : undefined;
    const budget = new Budget(
      plan.trials.length,
      planned,
      LongitudinalPlan.pairs(plan).map(([first, second]) => [
        first.id,
        second.id,
      ]),
    );
    for (const trajectory of trajectories) {
      if (!trajectory.admitted) continue;
      const used = trajectory.stages.reduce(
        (sum, stage) =>
          sum +
          (stage.attempted
            ? (ResourceUsage.measured(stage.usage, estimate) ??
              (estimate.mode === "estimated" ? estimate.perOperation : 0))
            : 0),
        0,
      );
      const future =
        trajectory.outcome === "pending" && estimate.mode === "estimated"
          ? trajectory.stages.filter(
              ({ outcome, attempted }) =>
                !attempted &&
                (outcome === "not-reached" ||
                  outcome === "not-started" ||
                  outcome === "running"),
            ).length * estimate.perOperation
          : 0;
      budget.restore("agent", used + future, trajectory.id);
    }
    return budget;
  }

  async #trajectory(
    subject: Subject,
    admitted: boolean,
    semantic: SemanticRun | null,
    options?: Options,
    known?: Map<RunId, StageObservation>,
  ): Promise<TrajectoryObservation> {
    let fixture: readonly FrozenFile[] = subject.entry.fixture;
    let predecessor: Predecessor = null;
    const observed: StageObservation[] = [];
    for (const stage of stages) {
      if (!admitted || observed.some(({ outcome }) => outcome !== "passed")) {
        observed.push(
          LongitudinalReport.empty(
            stage,
            admitted ? "not-reached" : "not-started",
          ),
        );
        continue;
      }
      const value = await this.#stage(
        subject,
        stage,
        fixture,
        predecessor,
        semantic,
        options,
        known,
      );
      observed.push(value.observation);
      if (known && value.observation.run && value.observation.attempted) {
        known.set(value.observation.run, value.observation);
        LongitudinalReport.verifySessions([...known.values()], subject.plan);
      }
      if (value.snapshot) {
        const { run, seal, attempt } = value.observation;
        if (!run || !seal || !attempt)
          throw new Error("Missing stage evidence");
        predecessor = { run, seal, attempt };
        fixture = value.snapshot;
      }
    }
    return LongitudinalReport.trajectory(
      subject.trial,
      subject.entry.fixtureDigest,
      admitted,
      observed,
    );
  }

  async #stage(
    subject: Subject,
    stage: Stage,
    fixture: readonly FrozenFile[],
    predecessor: Predecessor,
    semantic: SemanticRun | null,
    options?: Options,
    known?: Map<RunId, StageObservation>,
  ): Promise<{
    observation: StageObservation;
    snapshot?: readonly FrozenFile[];
  }> {
    const { parent, store, manifest, plan, trial, entry } = subject;
    const run = LongitudinalPlan.childId(manifest.run, trial, stage);
    const frozen = LongitudinalPlan.child(
      plan,
      entry,
      trial,
      manifest.run,
      stage,
      fixture,
      predecessor,
    );
    const intentPath = "longitudinal/intents/" + run + ".json";
    const faultPath = "longitudinal/faults/" + run + ".json";
    const base = {
      ...LongitudinalReport.empty(stage, "not-started"),
      run,
      plan: frozen.data.digest,
      predecessor,
      inputSnapshot: CanonicalJson.digest(fixture),
    };
    const intent = (await parent.optional(intentPath, intentSchema))?.value;
    if (intent && (intent.run !== run || intent.plan !== frozen.data.digest))
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_CHILD_MISMATCH",
        "The dispatched stage no longer has the expected inputs",
      );
    let child = await this.#find(store, run);
    if (child && !intent)
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_UNOWNED_STAGE",
        "Stage evidence has no programme dispatch record",
      );
    if (!child && !intent && options && !options.signal.aborted) {
      await parent.write(intentPath, { run, plan: frozen.data.digest });
      const previous = predecessor
        ? await (await store.get(predecessor.run)).manifest()
        : manifest;
      try {
        await this.coordinator.run(
          frozen,
          store,
          { ...options, stageRun: run },
          previous,
        );
      } catch (error) {
        if (
          !(error instanceof EvaluationFault) ||
          ![
            "environment",
            "provider",
            "workspace",
            "agent",
            "cancellation",
          ].includes(error.category)
        )
          throw error;
        await parent.write(faultPath, {
          category: error.category,
          code: error.code,
          message: "Stage could not complete its native execution",
          retryable: false,
        });
        if (error.category === "environment") throw error;
      }
      child = await this.#find(store, run);
    }
    let fault = (await parent.optional(faultPath, failureSchema))?.value;
    if (!child) {
      if (intent && !fault && options && !options.signal.aborted) {
        fault = {
          category: "evidence",
          code: "LONGITUDINAL_DISPATCH_UNCONFIRMED",
          message:
            "Dispatch intent survives without a stage record. The attempt was not replayed.",
          retryable: false,
        };
        await parent.write(faultPath, fault);
      }
      return {
        observation: fault
          ? {
              ...base,
              outcome:
                fault.category === "evidence"
                  ? "missing-evidence"
                  : "infrastructure-failure",
              failure: fault,
            }
          : { ...base, outcome: intent ? "running" : "not-started" },
      };
    }
    let record = await RecordedRun.inspect(child);
    if (
      record.plan.digest !== frozen.data.digest ||
      record.manifest.run !== run ||
      record.manifest.sourceRun !== (predecessor?.run ?? manifest.run) ||
      CanonicalJson.digest(record.manifest.environment) !==
        CanonicalJson.digest(manifest.environment)
    )
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_CHILD_MISMATCH",
        "Stage evidence differs from its frozen plan, predecessor, or environment",
      );
    if (!record.finalization && options && !options.signal.aborted) {
      await this.coordinator.resume(child, { ...options, stageRun: run });
      record = await RecordedRun.inspect(child);
    }
    if (
      record.finalization &&
      CanonicalJson.digest(
        z.object({ environment: environmentSchema }).parse(record.summary)
          .environment,
      ) !== CanonicalJson.digest(manifest.environment)
    )
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_ENVIRONMENT_CHANGED",
        "The sealed stage summary uses a different runtime",
      );

    const planned = record.plan.trials[0]!;
    const attempts = record.attemptsByTrial.get(planned.id) ?? [];
    const result = record.results.get(planned.id);
    const attempt = attempts[0];
    const attemptDirectory = "trials/" + planned.id + "/attempts";
    const attempted =
      Boolean(attempt) ||
      (record.finalization
        ? record.finalization.records.some(
            (file) =>
              file.startsWith(attemptDirectory + "/") &&
              file.endsWith(".started.json"),
          )
        : (await child.files(attemptDirectory)).some((file) =>
            file.endsWith(".started.json"),
          ));
    const evidence = {
      ...base,
      ...(plan.longitudinal?.version === 2 && attempt
        ? { started: attempt.value.started, ended: attempt.value.ended }
        : {}),
      trial: planned.id,
      attempted,
      seal: record.manifest.integrity,
      failure: result?.failure ?? record.manifest.failure ?? fault ?? null,
    };
    if (!record.finalization && !fault && !record.manifest.failure)
      return {
        observation: LongitudinalReport.attempt(
          { ...evidence, outcome: "running" },
          attempt,
          planned,
        ),
      };
    if (
      !record.finalization ||
      !attempt ||
      !result ||
      result.status !== "succeeded"
    ) {
      return {
        observation: LongitudinalReport.attempt(
          {
            ...evidence,
            outcome: "infrastructure-failure",
            grades: result?.grades ?? [],
          },
          attempt,
          planned,
        ),
      };
    }
    if (
      attempts.length !== 1 ||
      attempt.value.initial !== base.inputSnapshot ||
      result.attemptDigests.length !== 1 ||
      result.attemptDigests[0] !== attempt.sha256
    ) {
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_ATTEMPT_MISMATCH",
        "The candidate does not match the finalized stage attempt",
      );
    }
    if (
      !attempt.value.agent.session ||
      (plan.profile.agent.adapter === "codex" &&
        (attempt.value.agent.effectiveModel !== plan.profile.agent.model ||
          attempt.value.agent.effectiveReasoning !==
            plan.profile.agent.reasoning))
    )
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_SESSION_MISMATCH",
        "The finalized stage cannot establish its session and model configuration",
      );
    const approvalPath = "longitudinal/approvals/" + run + ".json";
    const approved = (await parent.optional(approvalPath, approvalSchema))
      ?.value;
    if (approved && approved.attempt !== attempt.sha256)
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_REVIEW_MISMATCH",
        "A progression decision refers to different evidence",
      );
    const ids = approved?.reviews ?? options?.reviews?.get(run) ?? [];
    let grades = ids.length
      ? await this.#approved(
          parent,
          child,
          { run, trial: planned.id, attempt: attempt.sha256 },
          ids,
        )
      : result.grades;
    let observed = LongitudinalReport.attempt(
      { ...evidence, grades },
      attempt,
      planned,
    );
    const files = attempt.value.snapshot;
    if (!files || !attempt.value.changes)
      return { observation: { ...observed, outcome: "missing-evidence" } };
    try {
      LongitudinalPlan.checkSnapshot(
        plan,
        entry,
        files,
        [
          manifest.run,
          plan.digest,
          frozen.data.digest,
          run,
          planned.id,
          trial.id,
          ...(predecessor
            ? [predecessor.run, predecessor.seal, predecessor.attempt]
            : []),
        ],
        stage,
      );
    } catch (error) {
      if (
        !(error instanceof EvaluationFault) ||
        error.code !== "LONGITUDINAL_CONTAMINATION"
      )
        throw error;
      return {
        observation: {
          ...observed,
          outcome: "contaminated",
          failure: {
            category: "evidence",
            code: error.code,
            message: error.message,
            retryable: false,
          },
        },
      };
    }
    if (semantic) {
      // Verify this submission's independence and snapshot before any evaluator request.
      if (known)
        LongitudinalReport.verifySessions(
          [...[...known.values()].filter((item) => item.run !== run), observed],
          plan,
        );
      grades = await semantic.apply(
        trial,
        stage,
        attempt,
        fixture,
        grades,
        options?.signal,
      );
      observed = { ...observed, grades };
    }
    const verdict = TrialAssessment.verdict(result.status, grades);
    if (verdict === "indeterminate") {
      const unresolved = grades.filter(
        ({ required, verdict }) => required && verdict !== "pass",
      );
      return {
        observation: {
          ...observed,
          outcome:
            semantic &&
            unresolved.some(({ semantic: provenance }) => provenance)
              ? "indeterminate"
              : unresolved.some(({ verdict }) => verdict === "error")
                ? "grading-error"
                : unresolved.length > 0 &&
                    unresolved.every(
                      ({ kind, rationale }) =>
                        (kind === "human" &&
                          rationale === "Human assessment pending") ||
                        kind === "human-review" ||
                        (semantic &&
                          kind === "rubric" &&
                          rationale ===
                            "Independent model grading unavailable"),
                    )
                  ? "pending-assessment"
                  : "missing-evidence",
        },
      };
    }
    if (options && ids.length && !approved)
      await parent.write(approvalPath, {
        attempt: attempt.sha256,
        reviews: ids,
      });
    return verdict === "pass"
      ? {
          observation: { ...observed, outcome: "passed", reviews: [...ids] },
          snapshot: files,
        }
      : {
          observation: {
            ...observed,
            outcome: "engineering-failure",
            reviews: [...ids],
          },
        };
  }

  async #find(store: Store, run: RunId): Promise<RunRecords | null> {
    try {
      return await store.get(run);
    } catch (error) {
      if (SafeFiles.absent(error)) return null;
      throw error;
    }
  }

  async #approved(
    parent: RunRecords,
    child: RunRecords,
    stage: Pick<StageObservation, "run" | "trial" | "attempt">,
    ids: readonly string[],
  ) {
    for (const id of ids) {
      const receipt = await parent.optional(
        "longitudinal/blinded-reviews/" + digest.parse(id) + ".json",
        blindedReviewReceipt,
      );
      if (
        !receipt ||
        receipt.value.review !== id ||
        receipt.value.run !== stage.run ||
        receipt.value.trial !== stage.trial ||
        receipt.value.evidenceDigest !== stage.attempt
      )
        throw new EvaluationFault(
          "grading",
          "REVIEW_BLIND_RECEIPT_REQUIRED",
          "Select an assessment imported through the blinded programme review",
        );
    }
    return await this.historical.approvedGrades(
      child,
      z.string().parse(stage.trial),
      ids,
    );
  }

  async #paths(parent: RunRecords, directory: string) {
    const prefix = "longitudinal/" + directory;
    return (await parent.files(prefix)).map((file) => prefix + "/" + file);
  }

  async #writeOnce(
    parent: RunRecords,
    path: string,
    value: unknown,
  ): Promise<void> {
    const previous: Stored<unknown> | null = await parent.optional(
      path,
      z.json(),
    );
    if (!previous) await parent.write(path, value);
    else if (previous.sha256 !== CanonicalJson.digest(value))
      throw new EvaluationFault(
        "evidence",
        "LONGITUDINAL_REPORT_MISMATCH",
        "An existing immutable summary differs from the reconstructed results",
      );
  }
}
