import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { trialId } from "../../../shared/identifiers.js";
import type { Catalogue } from "../../catalogue/domain/catalogue.js";
import type { CaseDefinition } from "../../catalogue/domain/case.schema.js";
import { ExperimentPlan } from "../domain/experiment-plan.js";
import { TrialExposure } from "../domain/trial-exposure.js";
import { MatchedOrder } from "../domain/matched-order.js";
import { experimentSchema } from "../domain/profile.schema.js";
import type {
  Experiment,
  Profile,
  VariantDefinition,
} from "../domain/profile.schema.js";
import type { PlannedTrial, SkillSnapshot } from "../domain/plan.schema.js";

export interface SkillRevisionSource {
  revision(current: SkillSnapshot, selector: string): Promise<SkillSnapshot>;
}

export interface Selection {
  readonly longitudinal?: boolean;
  readonly case?: string;
  readonly cases?: readonly string[];
  readonly skill?: string;
  readonly dataset?: string;
  readonly level?: CaseDefinition["level"];
  readonly tags?: readonly string[];
  readonly variants?: readonly string[];
  readonly repetitions?: number;
  readonly seed?: number;
}

export class Planner {
  readonly #revisions: SkillRevisionSource;

  public constructor(revisions: SkillRevisionSource) {
    this.#revisions = revisions;
  }

  public static defaultExperiment(controlled: boolean): Experiment {
    return experimentSchema.parse({
      schemaVersion: 1,
      id: controlled ? "standards-contribution" : "individual-evaluation",
      objective: controlled
        ? "Measure the contribution of the target skills"
        : "Evaluate the selected skill or composition",
      design: controlled ? "specialist" : "absolute",
      treatmentAxes: controlled ? ["skill-presence", "routing"] : [],
      variants: [
        ...(controlled
          ? [
              {
                id: "baseline",
                routing: "case",
                selection: "prerequisites",
                intervention: "Prerequisite skills only",
              },
            ]
          : []),
        {
          id: "treatment",
          routing: "case",
          selection: "targets",
          intervention: "Prerequisites and target skills",
        },
      ],
      ...(controlled ? { repetitions: 3 } : {}),
    });
  }

  public async plan(
    catalogue: Catalogue,
    skills: readonly SkillSnapshot[],
    profile: Profile,
    experiment: Experiment,
    selection: Selection,
  ): Promise<ExperimentPlan> {
    const dataset = selection.dataset ?? "development";
    const datasetEntry = catalogue.datasets.find(
      (entry) => entry.definition.id === dataset,
    );
    if (!datasetEntry)
      throw new EvaluationFault(
        "configuration",
        "DATASET_UNKNOWN",
        "Unknown dataset: " + dataset,
      );
    if (
      datasetEntry.definition.category === "protected-holdout" &&
      (profile.agent.adapter !== "codex" ||
        profile.agent.sandbox !== "oci" ||
        profile.artifacts.visibility !== "restricted")
    ) {
      throw new EvaluationFault(
        "configuration",
        "HOLDOUT_POLICY",
        "Protected execution requires restricted artifacts and isolated Codex",
      );
    }
    const cases = catalogue.cases.filter(
      ({ definition }) =>
        Boolean(definition.followUps) === (selection.longitudinal ?? false) &&
        definition.datasets.includes(datasetEntry.definition.id) &&
        (selection.case === undefined || definition.id === selection.case) &&
        (!selection.cases || selection.cases.includes(definition.id)) &&
        (selection.skill === undefined ||
          definition.skills.some((id) => id === selection.skill)) &&
        (selection.level === undefined ||
          definition.level === selection.level) &&
        (selection.tags ?? []).every((tag) =>
          definition.tags.some((value) => value === tag),
        ),
    );
    const variants = experiment.variants.filter(
      (variant) =>
        !selection.variants || selection.variants.includes(variant.id),
    );
    if (
      cases.length === 0 ||
      (selection.cases && cases.length !== selection.cases.length) ||
      variants.length === 0 ||
      (selection.variants &&
        variants.length !== new Set(selection.variants).size)
    ) {
      throw new EvaluationFault(
        "configuration",
        "SELECTION_EMPTY",
        "Selection is empty or contains an unknown variant",
      );
    }
    this.#validateExperiment(experiment, profile);
    const repetitions =
      selection.repetitions ?? experiment.repetitions ?? profile.repetitions;
    if (
      !Number.isSafeInteger(repetitions) ||
      repetitions < 1 ||
      repetitions > 50 ||
      cases.length * variants.length * repetitions > profile.limit.maxTrials
    ) {
      throw new EvaluationFault(
        "budget",
        "PLANNED_TRIAL_LIMIT",
        "Requested trials exceed repetition or plan limits",
      );
    }
    const snapshots = new Map<string, SkillSnapshot>();
    let trials: PlannedTrial[] = [];
    for (const entry of cases) {
      for (const variant of variants) {
        const exposed = await this.#resolveSkills(
          entry.definition,
          variant,
          skills,
        );
        for (const skill of exposed) snapshots.set(skill.digest, skill);
        const routing = TrialExposure.routing(
          entry.definition,
          variant,
          exposed.length > 0,
        );
        if (routing === "disabled" && exposed.length) {
          throw new EvaluationFault(
            "configuration",
            "DISABLED_SKILLS",
            "Disabled routing must expose zero skills",
          );
        }
        if (
          routing === "automatic" &&
          exposed.some(
            (skill) =>
              entry.task.includes(skill.id) || entry.task.includes(skill.name),
          )
        ) {
          throw new EvaluationFault(
            "configuration",
            "AUTOMATIC_ROUTING_DISCLOSURE",
            "Task names an automatically routed skill",
          );
        }
        for (let repetition = 1; repetition <= repetitions; repetition += 1) {
          const identity = {
            case: entry.definition.id,
            caseDigest: entry.digest,
            variant: variant.id,
            skillDigests: exposed.map((skill) => skill.digest),
            routing,
            repetition,
            ...(variant.scriptedOutcome
              ? { scriptedOutcome: variant.scriptedOutcome }
              : {}),
          };
          trials.push({
            ...identity,
            id: trialId.parse(CanonicalJson.digest(identity)),
            ordinal: 0,
          });
        }
      }
    }
    const seed = selection.seed ?? experiment.seed;
    const matched = seed !== undefined && variants.length === 2;
    if (matched) {
      trials = MatchedOrder.arrange(trials, cases, profile.agent.model, seed);
    } else if (seed !== undefined) {
      const key = (trial: PlannedTrial): string =>
        CanonicalJson.digest([seed, trial.id]);
      trials.sort((a, b) => CanonicalJson.compare(key(a), key(b)));
    }
    return ExperimentPlan.create({
      schemaVersion: 1,
      experiment: {
        ...experiment,
        variants,
        repetitions,
        ...(seed === undefined ? {} : { seed }),
      },
      profile,
      datasets: [datasetEntry],
      cases: [...cases],
      skills: [...snapshots.values()].sort((a, b) =>
        CanonicalJson.compare(a.digest, b.digest),
      ),
      trials: trials.map((trial, ordinal) => ({ ...trial, ordinal })),
      ordering: matched ? "matched" : seed === undefined ? "stable" : "seeded",
    });
  }

  #validateExperiment(experiment: Experiment, profile: Profile): void {
    if (
      new Set(experiment.variants.map((variant) => variant.id)).size !==
      experiment.variants.length
    ) {
      throw new EvaluationFault(
        "configuration",
        "DUPLICATE_VARIANT",
        "Experiment has duplicate variant identities",
      );
    }
    if (experiment.variants.length > 1 && !experiment.treatmentAxes.length) {
      throw new EvaluationFault(
        "configuration",
        "TREATMENT_NOT_DECLARED",
        "Declare the intentional treatment axes",
      );
    }
    for (const variant of experiment.variants) {
      if (
        new Set(variant.include.map((entry) => entry.id)).size !==
          variant.include.length ||
        variant.include.some(({ id }) => variant.exclude.includes(id))
      ) {
        throw new EvaluationFault(
          "configuration",
          "VARIANT_SKILL_CONFLICT",
          "Variant includes duplicate or excluded skills",
        );
      }
      if (variant.scriptedOutcome && profile.agent.adapter !== "scripted") {
        throw new EvaluationFault(
          "configuration",
          "SCRIPTED_LIVE_CONFLICT",
          "A live variant cannot specify a scripted outcome",
        );
      }
    }
  }

  async #resolveSkills(
    entry: CaseDefinition,
    variant: VariantDefinition,
    catalogue: readonly SkillSnapshot[],
  ): Promise<SkillSnapshot[]> {
    const selections = TrialExposure.roots(entry, variant);
    for (const id of variant.exclude) {
      if (!catalogue.some((skill) => skill.id === id))
        throw new EvaluationFault(
          "configuration",
          "SKILL_UNKNOWN",
          "Unknown excluded skill: " + id,
        );
    }
    const resolved = new Map<string, SkillSnapshot>();
    const visiting = new Set<string>();
    const visit = async (id: string): Promise<void> => {
      if (resolved.has(id)) return;
      if (
        visiting.has(id) ||
        variant.exclude.some((excluded) => excluded === id)
      ) {
        throw new EvaluationFault(
          "configuration",
          "SKILL_DEPENDENCY_CONFLICT",
          "Cyclic or excluded dependency: " + id,
        );
      }
      visiting.add(id);
      const current = catalogue.find((skill) => skill.id === id);
      if (!current)
        throw new EvaluationFault(
          "configuration",
          "SKILL_UNKNOWN",
          "Unknown skill: " + id,
        );
      const selector = selections.get(id);
      const snapshot = selector
        ? await this.#revisions.revision(current, selector)
        : current;
      for (const dependency of snapshot.dependencies) await visit(dependency);
      visiting.delete(id);
      resolved.set(id, snapshot);
    };
    for (const id of selections.keys()) await visit(id);
    return [...resolved.values()].sort((a, b) =>
      CanonicalJson.compare(a.id, b.id),
    );
  }
}
