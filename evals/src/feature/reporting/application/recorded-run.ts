import { z } from "zod";
import { EvaluationFault } from "../../../shared/fault.js";
import { CanonicalJson } from "../../../shared/canonical.js";
import type { RunRecords } from "../../evidence/application/artifacts.port.js";
import type {
  Attempt,
  TrialResult,
} from "../../execution/domain/records.schema.js";
import type { Stored } from "../../evidence/application/artifacts.port.js";
import { SemanticRun } from "../../grading/application/semantic-assessments.js";

export class RecordedRun {
  private constructor() {}

  public static async inspect(artifacts: RunRecords) {
    await artifacts.seals();
    const [plan, manifest, finalization] = await Promise.all([
      artifacts.plan(),
      artifacts.manifest(),
      artifacts.finalization(),
    ]);
    if (manifest.status === "completed" && !finalization)
      throw new EvaluationFault(
        "evidence",
        "RUN_SEAL_REQUIRED",
        "Completed run is missing its evidence seal",
      );
    const results = new Map<string, TrialResult>();
    const semantic =
      plan.data.semantic && !plan.data.longitudinal
        ? await SemanticRun.load(artifacts, plan.data, plan.data.semantic)
        : null;
    const attemptsByTrial = new Map<string, readonly Stored<Attempt>[]>();
    const effectiveModels = new Set<string>();
    for (const trial of plan.data.trials) {
      const result = await artifacts.result(trial, finalization ?? undefined);
      const attempts = await artifacts.attempts(
        trial,
        finalization ?? undefined,
      );
      attemptsByTrial.set(trial.id, attempts);
      for (const { value } of attempts)
        if (value.agent.effectiveModel)
          effectiveModels.add(value.agent.effectiveModel);
      if (result) {
        if (semantic) await semantic.verifyTrial(trial, attempts, result);
        const source = plan.data.cases.find(
          ({ definition }) => definition.id === trial.case,
        )?.definition.provenance;
        if (
          typeof source !== "string" &&
          CanonicalJson.digest(source ?? null) !==
            CanonicalJson.digest(result.provenance ?? null)
        )
          throw new EvaluationFault(
            "evidence",
            "RESULT_PROVENANCE_MISMATCH",
            "Saved result and case provenance differ",
          );
        results.set(trial.id, result);
      }
    }
    const summary = finalization
      ? (await artifacts.read(finalization.summary, z.json())).value
      : null;
    return {
      plan: plan.data,
      manifest,
      results,
      effectiveModels: [...effectiveModels].sort(),
      attemptsByTrial,
      summary,
      finalization,
    };
  }
}

export type RunEvidence = Awaited<ReturnType<typeof RecordedRun.inspect>>;
