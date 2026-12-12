import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { planSchema } from "./plan.schema.js";
import type { FrozenFile, Plan, PlanBody } from "./plan.schema.js";
import { ExecutionPolicy } from "./execution-policy.js";
import { TrialExposure } from "./trial-exposure.js";
import { MatchedOrder } from "./matched-order.js";
import { DatasetIndependence } from "../../catalogue/domain/dataset-independence.js";
import { SkillManifest } from "../../catalogue/domain/skill-manifest.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import { SemanticAdmission } from "./semantic-policy.js";
import type { SemanticPolicy } from "./semantic-policy.schema.js";

export class ExperimentPlan {
  readonly #plan: Plan;

  private constructor(plan: Plan) {
    this.#plan = CanonicalJson.freeze(plan);
  }

  public static create(body: PlanBody): ExperimentPlan {
    return this.restore({ ...body, digest: CanonicalJson.digest(body) });
  }

  public static restore(input: unknown): ExperimentPlan {
    const plan = planSchema.parse(input);
    const { digest, ...body } = plan;
    this.#check(
      CanonicalJson.digest(body) === digest,
      "PLAN_DIGEST_MISMATCH",
      "Execution plan content differs from its digest",
    );
    ExecutionPolicy.validate(plan.profile);
    if (
      plan.datasets.some(
        ({ definition }) => definition.category === "protected-holdout",
      )
    ) {
      this.#check(
        plan.datasets.every(
          ({ definition }) =>
            definition.category === "protected-holdout" &&
            definition.review.status === "reviewed",
        ) &&
          plan.cases.every(
            ({ definition }) => definition.review.status === "reviewed",
          ) &&
          plan.profile.agent.adapter === "codex" &&
          plan.profile.agent.sandbox === "oci" &&
          plan.profile.artifacts.visibility === "restricted",
        "HOLDOUT_POLICY",
        "Protected execution requires independently reviewed inputs, a restricted store and isolated Codex",
      );
    }
    this.#unique(plan.cases.map(({ definition }) => definition.id));
    this.#unique(plan.datasets.map(({ definition }) => definition.id));
    this.#unique(plan.skills.map((skill) => skill.digest));
    this.#unique(plan.experiment.variants.map((variant) => variant.id));
    this.#unique(plan.trials.map((trial) => trial.id));
    this.#check(
      plan.trials.length <= plan.profile.limit.maxTrials,
      "PLAN_TRIAL_LIMIT",
      "Plan exceeds configured trial limit",
    );
    for (const dataset of plan.datasets) {
      this.#check(
        CanonicalJson.digest(dataset.definition) === dataset.digest,
        "DATASET_DIGEST_MISMATCH",
        "Frozen dataset changed",
      );
    }
    for (const entry of plan.cases) {
      const { digest: expected, ...contents } = entry;
      this.#check(
        CanonicalJson.digest(contents) === expected &&
          CanonicalJson.digest(entry.fixture) === entry.fixtureDigest,
        "CASE_DIGEST_MISMATCH",
        "Frozen case or fixture changed",
      );
      this.#check(
        plan.datasets.some(
          ({ definition }) =>
            definition.cases.includes(entry.definition.id) &&
            entry.definition.datasets.includes(definition.id),
        ),
        "CASE_MEMBERSHIP",
        "Case is outside the planned datasets",
      );
      this.#check(
        entry.fixture.every(({ path }) => ExecutionPolicy.fixturePath(path)),
        "FIXTURE_CONTAMINATION",
        "Frozen fixture includes undeclared state or instructions",
      );
      this.#files(entry.fixture);
      this.#files(entry.privateFiles);
      this.#check(
        Boolean(entry.followUps) === Boolean(entry.definition.followUps),
        "PLAN_STAGE_MISMATCH",
        "Frozen briefs do not match the longitudinal contract",
      );
      for (const stage of entry.followUps ?? [])
        this.#files(stage.privateFiles);
    }
    for (const skill of plan.skills) {
      this.#files(skill.files);
      const source = skill.files.find(({ path }) => path === "SKILL.md");
      const metadata = source
        ? SkillManifest.parse(
            SafeFiles.bytes(source).toString("utf8"),
            skill.manifest,
          )
        : null;
      this.#check(
        metadata?.id === skill.id &&
          metadata.name === skill.name &&
          CanonicalJson.digest(metadata.dependencies) ===
            CanonicalJson.digest(skill.dependencies) &&
          CanonicalJson.digest(
            skill.files.map(({ path, sha256, executable }) => ({
              path,
              sha256,
              executable,
            })),
          ) === skill.digest,
        "SKILL_DIGEST_MISMATCH",
        "Frozen skill manifest, dependencies or bundle changed",
      );
    }
    for (const [ordinal, trial] of plan.trials.entries()) {
      const { id, ordinal: order, ...identity } = trial;
      const entry = plan.cases.find(
        ({ definition }) => definition.id === trial.case,
      );
      const variant = plan.experiment.variants.find(
        ({ id }) => id === trial.variant,
      );
      const selected = trial.skillDigests.map((digest) =>
        plan.skills.find((skill) => skill.digest === digest),
      );
      this.#check(
        CanonicalJson.digest(identity) === id &&
          ordinal === order &&
          entry?.digest === trial.caseDigest &&
          variant !== undefined,
        "TRIAL_IDENTITY_MISMATCH",
        "Trial differs from its planned identity, case or variant",
      );
      this.#check(
        selected.every((skill) => skill !== undefined) &&
          new Set(selected.map((skill) => skill?.id)).size ===
            selected.length &&
          (trial.routing === "disabled") === (selected.length === 0) &&
          (plan.stageOrigin !== undefined ||
            (entry !== undefined &&
              variant !== undefined &&
              TrialExposure.matches(
                entry.definition,
                variant,
                trial,
                plan.skills,
              ))) &&
          (trial.scriptedOutcome === undefined ||
            plan.profile.agent.adapter === "scripted"),
        "INVALID_TRIAL_EXPOSURE",
        "Trial has unresolved skills or an invalid adapter treatment",
      );
    }
    if (plan.ordering === "matched" && !plan.stageOrigin) {
      const { seed, variants } = plan.experiment;
      this.#check(
        seed !== undefined &&
          variants.length === 2 &&
          plan.trials.length ===
            plan.cases.length *
              (plan.experiment.repetitions ?? 0) *
              variants.length &&
          new Set(
            plan.trials.map(({ case: id, variant, repetition }) =>
              CanonicalJson.serialize([id, variant, repetition]),
            ),
          ).size === plan.trials.length &&
          plan.trials.every(
            ({ repetition }) =>
              repetition <= (plan.experiment.repetitions ?? 0),
          ) &&
          MatchedOrder.arrange(
            plan.trials,
            plan.cases,
            plan.profile.agent.model,
            seed,
          ).every((trial, index) => trial.id === plan.trials[index]?.id) &&
          plan.trials.length % 2 === 0 &&
          plan.trials.every((trial, index) => {
            const adjacent = plan.trials[index ^ 1];
            return (
              adjacent?.case === trial.case &&
              adjacent.repetition === trial.repetition &&
              adjacent.variant !== trial.variant
            );
          }),
        "MATCHED_ASSIGNMENT_MISMATCH",
        "Matched arms must be adjacent and follow the frozen block assignment",
      );
    }
    if (plan.experiment.study && !plan.stageOrigin) {
      const { window, familyWeights } = plan.experiment.study;
      const families = new Set(
        plan.cases.map(({ definition }) => definition.family),
      );
      this.#check(
        plan.ordering === "matched" &&
          Date.parse(window.starts) < Date.parse(window.ends) &&
          (!familyWeights ||
            (Object.keys(familyWeights).length === families.size &&
              Object.keys(familyWeights).every((family) =>
                families.has(family),
              ))),
        "STUDY_DESIGN_MISMATCH",
        "The frozen study requires matched assignment, an ordered time window and weights for its selected families",
      );
      for (const { definition } of plan.datasets)
        DatasetIndependence.validate(
          definition,
          plan.cases.filter((entry) =>
            definition.cases.includes(entry.definition.id),
          ),
        );
    }
    if (plan.semantic) SemanticAdmission.validate(plan, plan.semantic);
    return new ExperimentPlan(plan);
  }

  public withSemantic(semantic: SemanticPolicy): ExperimentPlan {
    SemanticAdmission.requireProtocol(semantic);
    const { digest, ...body } = this.#plan;
    const qualified = ExperimentPlan.create({ ...body, semantic });
    return qualified.data.digest === digest ? this : qualified;
  }

  public get data(): Plan {
    return this.#plan;
  }

  static #unique(values: readonly string[]): void {
    this.#check(
      values.length === new Set(values).size,
      "PLAN_DUPLICATE_ID",
      "Frozen plan contains duplicate identities",
    );
  }

  static #files(files: readonly FrozenFile[]): void {
    this.#unique(files.map((file) => file.path));
    for (const file of files) {
      const value = Buffer.from(file.data, "base64");
      this.#check(
        value.length === file.bytes &&
          value.toString("base64") === file.data &&
          CanonicalJson.hash(value) === file.sha256,
        "PLAN_BLOB_MISMATCH",
        "A frozen resource fails its content digest",
      );
    }
  }

  static #check(condition: boolean, code: string, message: string): void {
    if (!condition) throw new EvaluationFault("evidence", code, message);
  }
}
