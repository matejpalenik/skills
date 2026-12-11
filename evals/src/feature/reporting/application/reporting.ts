import { CanonicalJson } from "../../../shared/canonical.js";
import type { Plan } from "../../experiment/domain/plan.schema.js";
import type {
  Manifest,
  TrialResult,
} from "../../execution/domain/records.schema.js";
import type { Summary } from "../domain/run-report.js";

export class Reporting {
  private constructor() {}

  public static markdown(summary: Summary): string {
    const rates = (rate: number | null): string =>
      rate === null ? "unavailable" : (rate * 100).toFixed(1) + "%";
    const metrics = summary.metrics;
    return [
      "# Engineering evaluation",
      "",
      "Run " +
        summary.run +
        " · " +
        summary.classification +
        " · " +
        summary.status,
      "",
      "Acceptance **" +
        summary.acceptance.verdict +
        "** under " +
        summary.acceptance.policy +
        ".",
      ...summary.acceptance.reasons.map((reason) => "- " + reason),
      "",
      "| Variant | Planned | Executed | Pass | Fail | Evaluable | Planned pass rate |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
      ...summary.variants.map(({ id, metrics }) =>
        [
          id,
          metrics.planned,
          metrics.executed,
          metrics.passed,
          metrics.failed,
          metrics.evaluable,
          rates(metrics.plannedPassRate),
        ].join(" | "),
      ),
      "",
      "Planned pass rate " +
        rates(metrics.plannedPassRate) +
        ". Conditional pass rate " +
        rates(metrics.conditionalPassRate) +
        " over " +
        metrics.evaluable +
        " conclusive observations. Infrastructure failures " +
        metrics.infrastructure +
        ". Unexecuted observations " +
        metrics.unexecuted +
        ". Snapshots withheld " +
        metrics.evidenceWithheld +
        ".",
      "",
      summary.interpretation,
      "",
      ...summary.cases.flatMap(({ id, provenance }) =>
        provenance
          ? [
              "Engineering Feedback provenance for " + id,
              "",
              ...provenance.observations.map(
                (observation) =>
                  "- " +
                  observation.id +
                  " · schema " +
                  observation.schemaVersion +
                  " · submitted SHA-256 " +
                  observation.contentDigest,
              ),
              "",
            ]
          : [],
      ),
    ].join("\n");
  }

  public static failures(
    plan: Plan,
    manifest: Manifest,
    results: ReadonlyMap<string, TrialResult>,
    attemptNumbers: ReadonlyMap<string, number>,
  ) {
    return plan.trials.flatMap((trial) => {
      const result = results.get(trial.id);
      if (
        result?.verdict === "pass" &&
        result.grades.every(
          (grade) => grade.verdict !== "error" && grade.verdict !== "fail",
        )
      )
        return [];
      const problems =
        result?.grades.filter((grade) =>
          ["fail", "error", "insufficient"].includes(grade.verdict),
        ) ?? [];
      const definition = plan.cases.find(
        (entry) => entry.definition.id === trial.case,
      )?.definition;
      return [
        {
          schemaVersion: 1,
          id: CanonicalJson.digest([
            manifest.run,
            trial.id,
            result?.status ?? "unexecuted",
          ]),
          run: manifest.run,
          plan: plan.digest,
          case: trial.case,
          variant: trial.variant,
          trial: trial.id,
          attempt: attemptNumbers.get(trial.id) ?? null,
          skills: trial.skillDigests,
          model: manifest.environment.requestedModel,
          adapter: manifest.classification,
          environment: manifest.environment.implementation,
          family: definition?.family ?? null,
          expected: problems.length
            ? problems.map(
                ({ id }) =>
                  definition?.graders.find((grader) => grader.id === id)
                    ?.expected ?? id,
              )
            : [definition?.objective ?? "A completed engineering observation"],
          observed: problems.length
            ? problems.map((grade) => grade.rationale)
            : [
                result?.failure?.message ??
                  result?.status ??
                  "Planned observation was not executed",
              ],
          failedCriteria: problems.map(({ id, version, verdict }) => ({
            id,
            version,
            verdict,
          })),
          requirements:
            definition?.graders
              .filter(({ id }) => problems.some((grade) => grade.id === id))
              .flatMap((grader) => grader.requirements) ?? [],
          classification:
            result?.failure?.category ??
            (result?.verdict === "fail"
              ? "engineering"
              : problems.length
                ? "grading"
                : "evidence"),
          code:
            result?.failure?.code ??
            (result?.verdict === "fail"
              ? "CRITERION_FAILED"
              : "OBSERVATION_UNRESOLVED"),
          evidence: [
            ...problems.flatMap((grade) => grade.evidence),
            ...(result?.attemptDigests ?? []),
          ],
          impact: result?.verdict ?? "not-evaluated",
          rootCause: {
            status: "unknown",
            provisionalPattern:
              result?.verdict === "fail" ? "engineering outcome" : null,
          },
          candidateCorrection: null,
        },
      ];
    });
  }
}
