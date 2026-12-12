import { dirname, join, relative, resolve, sep } from "node:path";
import type { z } from "zod";
import { SafeFiles } from "../shared/safe-files.js";
import { EvaluationFault } from "../shared/fault.js";
import type { RunId } from "../feature/execution/application/ports.js";
import { identifier } from "../shared/identifiers.js";
import { SkillCatalogue } from "../feature/catalogue/infrastructure/skill-catalogue.js";
import { EvaluationCatalogue } from "../feature/catalogue/infrastructure/evaluation-catalogue.js";
import { FeedbackFile } from "../feature/catalogue/infrastructure/feedback-file.js";
import { Configuration } from "../feature/experiment/application/configuration.js";
import { Planner } from "../feature/experiment/application/planner.js";
import type { Selection } from "../feature/experiment/application/planner.js";
import {
  experimentSchema,
  profileLayer,
  repositorySchema,
} from "../feature/experiment/domain/profile.schema.js";
import type { ProfileLayer } from "../feature/experiment/domain/profile.schema.js";
import { ArtifactStore } from "../feature/evidence/infrastructure/artifact-store.js";
import { Redactor } from "../feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../feature/execution/infrastructure/managed-process.js";
import { EvaluationEnvironment } from "../feature/execution/infrastructure/environment.js";
import { ScriptedAgent } from "../feature/execution/infrastructure/scripted-agent.js";
import { CodexAgent } from "../feature/execution/infrastructure/codex-agent.js";
import { CodexMacAgent } from "../feature/execution/infrastructure/codex-mac-agent.js";
import { OciSandbox } from "../feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../feature/execution/infrastructure/workspaces.js";
import { Coordinator } from "../feature/execution/application/coordinator.js";
import { LongitudinalExecution } from "../feature/execution/application/longitudinal.js";
import { LongitudinalPlan } from "../feature/experiment/domain/longitudinal-plan.js";
import { GradingEngine } from "../feature/grading/application/grading-engine.js";
import { IsolatedVerifier } from "../feature/grading/infrastructure/isolated-verifier.js";
import { SemanticAuthorization } from "../feature/grading/application/semantic-authorization.js";
import { SemanticAssessments } from "../feature/grading/application/semantic-assessments.js";
import { PromptfooJudge } from "../feature/grading/infrastructure/promptfoo-judge.js";
import { HistoricalAssessments } from "../feature/grading/application/historical-assessments.js";
import { LongitudinalReviews } from "../feature/grading/application/longitudinal-reviews.js";

export interface PlanRequest {
  readonly profile?: string;
  readonly experiment?: string;
  readonly controlled: boolean;
  readonly overrides: ProfileLayer;
  readonly selection: Selection;
  readonly holdout?: string;
}

export class Harness {
  readonly #package: string;
  readonly #workspaces: Workspaces;
  readonly #config: z.output<typeof repositorySchema>;
  public readonly environment: EvaluationEnvironment;
  public readonly coordinator: Coordinator;
  public readonly semantic: SemanticAssessments;
  public readonly historical: HistoricalAssessments;
  public readonly longitudinal: LongitudinalExecution;
  public readonly longitudinalReviews: LongitudinalReviews;
  public readonly credentials: {
    readonly codexConfigured: boolean;
    readonly judgeConfigured: boolean;
  };
  public readonly redactor: Redactor;

  private constructor(path: string, config: z.output<typeof repositorySchema>) {
    this.#package = path;
    this.#config = config;
    const processRunner = new ManagedProcess();
    const sandbox = new OciSandbox(processRunner);
    const agent = process.env["EVAL_CODEX_API_KEY"];
    const judge = process.env["EVAL_JUDGE_API_KEY"];
    if (agent && judge && agent === judge)
      throw new EvaluationFault(
        "configuration",
        "SHARED_CREDENTIAL",
        "Use separate agent and judge credentials",
      );
    this.redactor = new Redactor([agent, judge, process.env["OPENAI_API_KEY"]]);
    const workspaces = new Workspaces(this.redactor);
    this.#workspaces = workspaces;
    this.credentials = {
      codexConfigured: Boolean(agent),
      judgeConfigured: Boolean(judge),
    };
    const codex = new CodexAgent(sandbox, agent, this.redactor, workspaces);
    const verifier = new IsolatedVerifier(
      workspaces,
      processRunner,
      sandbox,
      this.redactor,
    );
    this.environment = new EvaluationEnvironment(
      dirname(path),
      path,
      processRunner,
      sandbox,
      codex,
      new CodexMacAgent(processRunner, workspaces, this.redactor, verifier),
      new ScriptedAgent(processRunner),
      Boolean(judge),
      verifier,
    );
    const promptfoo = new PromptfooJudge(
      processRunner,
      workspaces,
      judge,
      this.redactor,
      join(path, "dist/feature/grading/infrastructure/promptfoo-worker.js"),
    );
    this.semantic = new SemanticAssessments(
      promptfoo,
      this.redactor,
      new SemanticAuthorization(
        process.env["EVAL_SEMANTIC_APPROVALS"],
        process.env["EVAL_SEMANTIC_TRUST_KEY"],
      ),
    );
    const grading = new GradingEngine(verifier, promptfoo);
    this.coordinator = new Coordinator(
      this.environment,
      workspaces,
      grading,
      this.redactor,
      this.semantic,
    );
    this.historical = new HistoricalAssessments(grading);
    this.longitudinal = new LongitudinalExecution(
      this.coordinator,
      this.historical,
      this.semantic,
    );
    this.longitudinalReviews = new LongitudinalReviews(
      this.longitudinal,
      this.historical,
    );
  }

  public static async open(path: string): Promise<Harness> {
    const directory = await SafeFiles.root(path);
    const config = repositorySchema.parse(
      SafeFiles.json(await SafeFiles.read(directory, "config.json", 65536)),
    );
    return new Harness(directory, config);
  }

  public async cleanWorkspaces(id: RunId): Promise<void> {
    await this.#workspaces.reap(id);
  }

  public async validateFeedback(path: string) {
    const { observation, contentDigest } = await FeedbackFile.load(path);
    if (this.redactor.clean(observation.id) !== observation.id) {
      throw new EvaluationFault(
        "configuration",
        "FEEDBACK_ID_SENSITIVE",
        "The feedback identifier contains sensitive material",
      );
    }
    return {
      schemaVersion: 1,
      record: "feedback-valid",
      observation: {
        id: observation.id,
        schemaVersion: observation.schema_version,
        contentDigest,
      },
      captureMode: observation.capture_mode,
      reviewStatus: observation.status,
    };
  }

  public async catalogue(holdout?: string) {
    const skillCatalogue = new SkillCatalogue(
      dirname(this.#package),
      this.#config.skillRoots,
    );
    const skills = await skillCatalogue.discover();
    const evaluationCatalogue = new EvaluationCatalogue(skills);
    const cases = await Promise.all(
      this.#config.caseRoots.map((root) =>
        SafeFiles.existing(this.#package, root),
      ),
    );
    const publicCatalogue = await evaluationCatalogue.discover(
      cases,
      await SafeFiles.existing(this.#package, this.#config.datasetRoot),
    );
    const catalogue = holdout
      ? await evaluationCatalogue.holdout(
          holdout,
          dirname(this.#package),
          publicCatalogue,
        )
      : publicCatalogue;
    return { skills, catalogue, skillCatalogue };
  }

  public async plan(request: PlanRequest) {
    const { skills, catalogue, skillCatalogue } = await this.catalogue(
      request.holdout,
    );
    const raw = await this.#named(
      this.#config.profileRoot,
      request.profile ?? "offline",
    );
    const layer = profileLayer.parse(raw);
    if (layer.id !== (request.profile ?? "offline"))
      throw new EvaluationFault(
        "configuration",
        "PROFILE_ID_MISMATCH",
        "Profile ID differs from its filename",
      );
    const profile = Configuration.profile(
      this.#config.defaults,
      layer,
      request.overrides,
    );
    const experiment = request.experiment
      ? experimentSchema.parse(
          await this.#named(this.#config.experimentRoot, request.experiment),
        )
      : Planner.defaultExperiment(request.controlled);
    if (request.experiment && experiment.id !== request.experiment) {
      throw new EvaluationFault(
        "configuration",
        "EXPERIMENT_ID_MISMATCH",
        "Experiment ID differs from its filename",
      );
    }
    if (request.holdout && !request.selection.dataset) {
      throw new EvaluationFault(
        "configuration",
        "HOLDOUT_SELECTION_REQUIRED",
        "Select the protected dataset explicitly",
      );
    }
    return await new Planner(skillCatalogue).plan(
      catalogue,
      skills,
      profile,
      experiment,
      request.selection,
    );
  }

  public async longitudinalPlan(
    cases?: readonly string[],
    repetitions = 2,
    seed?: number,
  ) {
    const plan = await this.plan({
      profile: "real-macos",
      controlled: true,
      overrides: {
        agent: { model: "gpt-6-luna", reasoning: "medium" },
        limit: {
          maxTrials: 8,
          maxAttempts: 24,
          agentConcurrency: 1,
          retries: 0,
        },
        judge: { mode: "disabled", model: null },
        budget: {
          mode: "estimated",
          unit: "tokens",
          limit: 4200000,
          perOperation: 175000,
        },
      },
      selection: {
        dataset: "development",
        longitudinal: true,
        repetitions,
        ...(cases?.length && { cases }),
        ...(seed !== undefined && { seed }),
      },
    });
    return LongitudinalPlan.arrange(plan);
  }

  public async store(
    path: string | undefined,
    create: boolean,
    restricted = false,
  ): Promise<ArtifactStore> {
    const target = path
      ? resolve(path)
      : SafeFiles.resolve(this.#package, this.#config.store);
    if (restricted) {
      const relation = relative(
        dirname(this.#package),
        await SafeFiles.root(dirname(target)),
      );
      if (
        !path ||
        !relation ||
        (!relation.startsWith(".." + sep) && relation !== "..")
      ) {
        throw new EvaluationFault(
          "configuration",
          "HOLDOUT_STORE_REQUIRED",
          "Protected runs require an explicit private store outside the repository",
        );
      }
    }
    return await ArtifactStore.open(target, create);
  }

  public async definitions() {
    const data = await this.catalogue();
    const profiles = await this.#loadGroup(
      this.#config.profileRoot,
      profileLayer,
    );
    const experiments = await this.#loadGroup(
      this.#config.experimentRoot,
      experimentSchema,
    );
    for (const [filename, profile] of profiles) {
      if (profile.id !== filename)
        throw new EvaluationFault(
          "configuration",
          "PROFILE_ID_MISMATCH",
          "Profile must match its file: " + filename,
        );
    }
    for (const [filename, experiment] of experiments) {
      if (experiment.id !== filename)
        throw new EvaluationFault(
          "configuration",
          "EXPERIMENT_ID_MISMATCH",
          "Experiment must match its file: " + filename,
        );
      if (
        new Set(experiment.variants.map((variant) => variant.id)).size !==
        experiment.variants.length
      ) {
        throw new EvaluationFault(
          "configuration",
          "DUPLICATE_VARIANT",
          "Experiment contains duplicate variants: " + filename,
        );
      }
      for (const variant of experiment.variants) {
        for (const skill of [
          ...variant.include.map(({ id }) => id),
          ...variant.exclude,
        ]) {
          if (!data.skills.some(({ id }) => id === skill))
            throw new EvaluationFault(
              "configuration",
              "VARIANT_SKILL_UNKNOWN",
              "Experiment uses an unknown skill: " + skill,
            );
        }
      }
    }
    return {
      ...data,
      profiles: [...profiles.values()],
      experiments: [...experiments.values()],
    };
  }

  async #named(directory: string, id: string): Promise<unknown> {
    return SafeFiles.json(
      await SafeFiles.read(
        this.#package,
        directory + "/" + identifier.parse(id) + ".json",
        524288,
      ),
    );
  }

  async #loadGroup<T extends z.ZodType>(
    directory: string,
    schema: T,
  ): Promise<Map<string, z.output<T>>> {
    const target = join(this.#package, directory);
    const files = await SafeFiles.capture(target, 2097152);
    return new Map(
      files
        .filter((file) => file.path.endsWith(".json"))
        .map((file) => [
          identifier.parse(file.path.slice(0, -5)),
          schema.parse(SafeFiles.json(SafeFiles.bytes(file))),
        ]),
    );
  }
}
