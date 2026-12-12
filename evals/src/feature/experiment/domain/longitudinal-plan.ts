import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { runId, trialId, variantId } from "../../../shared/identifiers.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import type { RunId } from "../../execution/application/ports.js";
import { ExecutionPolicy } from "./execution-policy.js";
import { ExperimentPlan } from "./experiment-plan.js";
import type {
  FrozenFile,
  Plan,
  PlannedTrial,
  ResolvedCase,
} from "./plan.schema.js";

export const stages = [1, 2, 3] as const;
export type Stage = (typeof stages)[number];
export type Predecessor = NonNullable<Plan["stageOrigin"]>["predecessor"];
const standards = "general-engineering-standards";

export class LongitudinalPlan {
  private constructor() {}

  public static arrange(root: ExperimentPlan): ExperimentPlan {
    const { schemaVersion, cases, datasets, experiment, profile, skills } =
      root.data;
    const subjects = [...cases].sort((a, b) =>
      CanonicalJson.compare(a.definition.id, b.definition.id),
    );
    const keys = new Map(
      subjects.map(({ definition }, index) => [definition.id, index]),
    );
    const trials = [...root.data.trials];
    if (root.data.ordering !== "matched")
      trials.sort((a, b) => {
        const byBlock =
          a.repetition - b.repetition || CanonicalJson.compare(a.case, b.case);
        if (byBlock !== 0) return byBlock;
        const offset = (keys.get(a.case) ?? 0) + a.repetition - 1;
        const first = offset % 2 === 0 ? "baseline" : "treatment";
        return Number(b.variant === first) - Number(a.variant === first);
      });
    const planned = ExperimentPlan.create({
      schemaVersion,
      cases,
      datasets,
      experiment,
      profile,
      skills,
      ordering: root.data.ordering === "matched" ? "matched" : "stable",
      longitudinal: { version: 2, advanceOn: "mandatory-pass" },
      trials: trials.map((trial, ordinal) => ({ ...trial, ordinal })),
    });
    this.validate(planned.data, "prepare");
    return planned;
  }

  public static validate(
    plan: Plan,
    phase: "prepare" | "execute" = "execute",
  ): void {
    const { profile } = plan;
    const scripted = profile.agent.adapter === "scripted";
    const native =
      profile.id === "real-macos" &&
      profile.agent.sandbox === "seatbelt" &&
      profile.agent.model === "gpt-6-luna" &&
      profile.agent.reasoning === "medium" &&
      profile.agent.network === "none";
    const count = plan.trials.length * stages.length;
    const skill = plan.skills[0];
    if (
      plan.stageOrigin ||
      !plan.longitudinal ||
      count > 24 ||
      count > profile.limit.maxAttempts ||
      (plan.longitudinal.version === 2 &&
        (plan.trials.length !==
          plan.cases.length * (plan.experiment.repetitions ?? 0) * 2 ||
          plan.trials.some(
            ({ repetition }) => repetition > (plan.experiment.repetitions ?? 0),
          ))) ||
      profile.limit.agentConcurrency !== 1 ||
      profile.limit.retries !== 0 ||
      profile.judge.mode !== "disabled" ||
      profile.artifacts.visibility !== "local" ||
      plan.datasets.some(
        ({ definition }) => definition.category !== "development",
      ) ||
      (!scripted &&
        (!native ||
          profile.budget.mode !== "estimated" ||
          profile.budget.unit !== "tokens")) ||
      plan.skills.length !== 1 ||
      skill?.id !== standards ||
      plan.experiment.variants.length !== 2 ||
      plan.cases.some(
        ({ definition, followUps }) =>
          !followUps ||
          definition.routing !== "explicit" ||
          definition.skills.length !== 1 ||
          definition.skills[0] !== standards ||
          definition.prerequisites.length !== 0 ||
          (scripted && !definition.tags.includes("harness-integration")) ||
          [
            definition.graders,
            ...(definition.followUps ?? []).map(({ graders }) => graders),
          ].some(
            (graders) =>
              !graders.some(
                ({ required, dimension }) =>
                  required && dimension === "outcome",
              ) ||
              !graders.some(
                ({ required, kind }) => required && kind === "changes",
              ) ||
              graders.some(
                ({ required, kind }) =>
                  phase === "execute" &&
                  !plan.semantic &&
                  required &&
                  kind === "rubric",
              ),
          ),
      )
    )
      throw new EvaluationFault(
        "configuration",
        "LONGITUDINAL_PLAN_INVALID",
        "Longitudinal execution requires bounded pairs, explicit standards and qualified programme-level grading",
      );

    const keys = new Set<string>();
    for (const [left, right] of this.pairs(plan)) {
      const key = CanonicalJson.serialize([left.case, left.repetition]);
      if (keys.has(key))
        throw new EvaluationFault(
          "configuration",
          "LONGITUDINAL_PAIR_DUPLICATE",
          "A case repetition must appear in only one pair",
        );
      keys.add(key);
      for (const trial of [left, right]) {
        const treatment = trial.variant === "treatment";
        const expected = treatment ? [skill.digest] : [];
        if (
          trial.routing !== (treatment ? "explicit" : "disabled") ||
          CanonicalJson.digest(trial.skillDigests) !==
            CanonicalJson.digest(expected)
        ) {
          throw new EvaluationFault(
            "configuration",
            "LONGITUDINAL_EXPOSURE",
            "The initial arms must differ only in explicit standards exposure",
          );
        }
      }
    }
    for (const entry of plan.cases) {
      this.checkSnapshot(plan, entry, entry.fixture, []);
    }
  }

  public static pairs(
    plan: Plan,
  ): Array<readonly [PlannedTrial, PlannedTrial]> {
    const pairs: Array<readonly [PlannedTrial, PlannedTrial]> = [];
    for (let index = 0; index < plan.trials.length; index += 2) {
      const left = plan.trials[index];
      const right = plan.trials[index + 1];
      if (
        !left ||
        !right ||
        left.case !== right.case ||
        left.repetition !== right.repetition ||
        [left.variant, right.variant].sort().join("/") !== "baseline/treatment"
      ) {
        throw new EvaluationFault(
          "configuration",
          "LONGITUDINAL_PAIR_INVALID",
          "Each ordered case repetition requires both adjacent arms",
        );
      }
      pairs.push([left, right]);
    }
    return pairs;
  }

  public static childId(
    programme: RunId,
    trajectory: PlannedTrial,
    stage: Stage,
  ): RunId {
    const hash = CanonicalJson.digest([programme, trajectory.id, stage]);
    return runId.parse(
      hash.slice(0, 8) +
        "-" +
        hash.slice(8, 12) +
        "-4" +
        hash.slice(13, 16) +
        "-8" +
        hash.slice(17, 20) +
        "-" +
        hash.slice(20, 32),
    );
  }

  public static child(
    plan: Plan,
    entry: ResolvedCase,
    trajectory: PlannedTrial,
    programme: RunId,
    stage: Stage,
    fixture: readonly FrozenFile[],
    predecessor: Predecessor,
  ): ExperimentPlan {
    const { followUps: authored, ...definition } = entry.definition;
    const { task, privateFiles, rubrics } =
      stage === 1 ? entry : entry.followUps![stage - 2]!;
    const childCase = {
      definition: {
        ...definition,
        ...(stage === 1 ? {} : authored![stage - 2]!),
      },
      task,
      fixture: [...fixture],
      fixtureDigest: CanonicalJson.digest(fixture),
      privateFiles,
      rubrics,
    };
    const selected =
      stage === 1 ? trajectory.variant : variantId.parse("baseline");
    const trial = {
      case: trajectory.case,
      variant: selected,
      caseDigest: CanonicalJson.digest(childCase),
      skillDigests: stage === 1 ? trajectory.skillDigests : [],
      routing: stage === 1 ? trajectory.routing : ("disabled" as const),
      repetition: trajectory.repetition,
    };
    return ExperimentPlan.create({
      schemaVersion: plan.schemaVersion,
      datasets: plan.datasets,
      ordering: plan.ordering,
      profile: {
        ...plan.profile,
        limit: { ...plan.profile.limit, maxTrials: 1, maxAttempts: 1 },
        budget: { mode: "none" },
      },
      experiment: {
        ...plan.experiment,
        design: "absolute",
        repetitions: trajectory.repetition,
        variants: plan.experiment.variants.filter(({ id }) => id === selected),
        treatmentAxes: [],
      },
      cases: [{ ...childCase, digest: trial.caseDigest }],
      skills: plan.skills.filter(({ digest }) =>
        trial.skillDigests.includes(digest),
      ),
      trials: [
        {
          ...trial,
          ordinal: 0,
          id: trialId.parse(CanonicalJson.digest(trial)),
        },
      ],
      stageOrigin: { programme, trajectory: trajectory.id, stage, predecessor },
    });
  }

  public static checkSnapshot(
    plan: Plan,
    entry: ResolvedCase,
    files: readonly FrozenFile[],
    identities: readonly string[],
    stage: Stage | 0 = 0,
  ): void {
    const normalized = (text: string) =>
      text.normalize("NFC").replace(/\s+/gu, " ").trim();
    const privateFiles = [
      ...entry.privateFiles,
      ...(entry.followUps ?? []).flatMap((stage) => stage.privateFiles),
      ...plan.skills.flatMap((skill) => skill.files),
    ].filter(({ bytes }) => bytes > 0);
    const privateDigests = new Set(privateFiles.map(({ sha256 }) => sha256));
    const forbiddenText = [
      ...privateFiles
        .flatMap((file) => {
          const text = SafeFiles.bytes(file).toString("utf8");
          const body = text.replace(/^---\r?\n[\s\S]+?\r?\n---\r?\n/u, "");
          return body === text
            ? [normalized(text)]
            : [normalized(text), normalized(body)];
        })
        .filter((text) => text.length >= 100),
      ...(entry.followUps ?? []).map(({ task }) => normalized(task)),
      ...identities,
    ];
    const authored = entry.followUps ?? [];
    const next = Math.max(0, stage - 1);
    const future =
      plan.longitudinal?.version === 2
        ? authored.slice(next).flatMap(({ task }) => this.#fragments(task))
        : [];
    const shared = new Set([
      ...this.#fragments(entry.task),
      ...authored.slice(0, next).flatMap(({ task }) => this.#fragments(task)),
      ...(stage > 0
        ? entry.fixture.flatMap((file) =>
            this.#fragments(SafeFiles.bytes(file).toString("utf8")),
          )
        : []),
    ]);
    const distinctive = new Set(
      future.filter((fragment) => !shared.has(fragment)),
    );
    const paths = new Set<string>();
    for (const file of files) {
      const path = file.path.normalize("NFC").toLowerCase();
      const basename = path.split("/").at(-1);
      const text = normalized(SafeFiles.bytes(file).toString("utf8"));
      if (
        !ExecutionPolicy.fixturePath(path) ||
        paths.has(path) ||
        basename === "skill.md" ||
        basename === "agents.md" ||
        path.split("/").includes("evaluation") ||
        privateDigests.has(file.sha256) ||
        forbiddenText.some(
          (value) => value.length > 0 && text.includes(value),
        ) ||
        (distinctive.size > 0 &&
          this.#fragments(text).some((fragment) => distinctive.has(fragment)))
      ) {
        throw new EvaluationFault(
          "evidence",
          "LONGITUDINAL_CONTAMINATION",
          "Ineligible inherited path or private content: " + file.path,
        );
      }
      paths.add(path);
    }
  }

  static #fragments(text: string): string[] {
    const words =
      text
        .normalize("NFC")
        .toLowerCase()
        .match(/[\p{L}\p{N}_]+/gu) ?? [];
    const length = 20;
    return Array.from(
      { length: Math.max(0, words.length - length + 1) },
      (_, index) => words.slice(index, index + length).join(" "),
    );
  }
}
