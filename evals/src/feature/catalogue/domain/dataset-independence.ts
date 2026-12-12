import { EvaluationFault } from "../../../shared/fault.js";
import type { ResolvedCase } from "../../experiment/domain/plan.schema.js";
import type { DatasetDefinition } from "./case.schema.js";

type Fingerprint = {
  readonly entry: ResolvedCase;
  readonly task: ReadonlySet<string>;
  readonly fixture: ReadonlySet<string>;
};

export class DatasetIndependence {
  private constructor() {}

  public static validate(
    dataset: DatasetDefinition,
    cases: readonly ResolvedCase[],
  ): void {
    const { selection } = dataset;
    if (!selection && dataset.category !== "validation") return;
    if (!selection)
      throw new EvaluationFault(
        "dataset",
        "VALIDATION_PROVENANCE_REQUIRED",
        "Validation requires a frozen selection and exclusion register",
      );
    const candidates = new Map(
      selection.candidates.map((entry) => [entry.case, entry]),
    );
    const included = selection.candidates.filter(
      ({ disposition }) => disposition === "included",
    );
    if (
      candidates.size !== selection.candidates.length ||
      included.length !== dataset.cases.length ||
      included.some(({ case: id }) => !dataset.cases.includes(id)) ||
      cases.some(({ definition, digest }) => {
        const selected = candidates.get(definition.id);
        return (
          selected?.disposition !== "included" ||
          selected.family !== definition.family ||
          selected.digest !== digest ||
          (dataset.category === "validation" &&
            selected.exposure !== "unexposed")
        );
      }) ||
      (dataset.category === "validation" &&
        dataset.review.status === "reviewed" &&
        (!dataset.review.reviewer ||
          dataset.review.reviewer === dataset.owner ||
          dataset.review.reviewer === selection.custodian))
    )
      throw new EvaluationFault(
        "dataset",
        "DATASET_SELECTION_MISMATCH",
        "Dataset membership, versions, prior exposure and independent review must match its frozen selection",
      );
  }

  public static quarantine(
    development: readonly ResolvedCase[],
    validation: readonly ResolvedCase[],
  ): void {
    const seen = development.map(this.#fingerprint);
    for (const candidate of validation.map(this.#fingerprint)) {
      const overlap = seen.find((source) => this.#overlap(source, candidate));
      if (overlap)
        throw new EvaluationFault(
          "dataset",
          "VALIDATION_OVERLAP",
          "Quarantine validation case " +
            candidate.entry.definition.id +
            " pending lineage review against " +
            overlap.entry.definition.id,
        );
    }
  }

  static #fingerprint(entry: ResolvedCase): Fingerprint {
    const words =
      [entry.task, ...(entry.followUps ?? []).map(({ task }) => task)]
        .join(" ")
        .normalize("NFC")
        .toLowerCase()
        .match(/[\p{L}\p{N}_]+/gu) ?? [];
    const span = Math.min(5, words.length);
    const task = new Set(
      span
        ? Array.from({ length: words.length - span + 1 }, (_, index) =>
            words.slice(index, index + span).join(" "),
          )
        : [],
    );
    const fixture = new Set(
      entry.fixture
        .filter(({ bytes }) => bytes > 0)
        .map(({ sha256 }) => sha256),
    );
    return { entry, task, fixture };
  }

  static #overlap(before: Fingerprint, after: Fingerprint): boolean {
    const a = before.entry.definition;
    const b = after.entry.definition;
    if (
      a.family === b.family ||
      a.id === b.id ||
      a.lineage?.some((source) => b.lineage?.includes(source))
    )
      return true;
    const fixtureSimilarity = this.#similarity(before.fixture, after.fixture);
    const taskSimilarity = this.#similarity(before.task, after.task);
    return (
      fixtureSimilarity === 1 ||
      taskSimilarity >= 0.9 ||
      (fixtureSimilarity >= 0.5 && taskSimilarity >= 0.5)
    );
  }

  static #similarity(
    left: ReadonlySet<string>,
    right: ReadonlySet<string>,
  ): number {
    if (!left.size || !right.size) return 0;
    const shared = [...left].filter((value) => right.has(value)).length;
    return shared / (left.size + right.size - shared);
  }
}
