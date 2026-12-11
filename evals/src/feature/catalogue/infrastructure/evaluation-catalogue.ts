import { lstat, readdir, realpath } from "node:fs/promises";
import { dirname, relative, sep } from "node:path";
import { Ajv } from "ajv";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import {
  caseSchema,
  datasetSchema,
  rubricSchema,
} from "../domain/case.schema.js";
import { ExecutionPolicy } from "../../experiment/domain/execution-policy.js";
import type { CaseDefinition, Rubric } from "../domain/case.schema.js";
import type { Catalogue, DatasetEntry } from "../domain/catalogue.js";
import type {
  FrozenFile,
  ResolvedCase,
  SkillSnapshot,
} from "../../experiment/domain/plan.schema.js";

export class EvaluationCatalogue {
  readonly #skills: readonly SkillSnapshot[];

  public constructor(skills: readonly SkillSnapshot[]) {
    this.#skills = skills;
  }

  public async discover(
    caseRoots: readonly string[],
    datasetRoot: string,
    protectedSource = false,
  ): Promise<Catalogue> {
    const cases: ResolvedCase[] = [];
    for (const root of caseRoots) {
      for (const path of await this.#find(root, "", "case.json")) {
        cases.push(await this.#loadCase(root, path));
      }
    }
    const datasets: DatasetEntry[] = [];
    for (const entry of await readdir(datasetRoot, { withFileTypes: true })) {
      if (!entry.name.endsWith(".json")) continue;
      if (!entry.isFile())
        throw new EvaluationFault(
          "dataset",
          "DATASET_ENTRY_INVALID",
          "Expected a regular dataset file",
        );
      const definition = datasetSchema.parse(
        SafeFiles.json(await SafeFiles.read(datasetRoot, entry.name, 131072)),
      );
      if ((definition.category === "protected-holdout") !== protectedSource) {
        throw new EvaluationFault(
          "dataset",
          "HOLDOUT_SOURCE_MISMATCH",
          "Protected datasets must use a separate source",
        );
      }
      if (
        definition.review.status === "reviewed" &&
        !definition.review.reviewer
      ) {
        throw new EvaluationFault(
          "dataset",
          "REVIEWER_REQUIRED",
          "Reviewed dataset must identify its reviewer",
        );
      }
      if (protectedSource && definition.review.status !== "reviewed") {
        throw new EvaluationFault(
          "dataset",
          "HOLDOUT_ADMISSION",
          "Protected datasets require human admission",
        );
      }
      this.#unique(definition.cases, "case in " + definition.id);
      datasets.push({ definition, digest: CanonicalJson.digest(definition) });
    }
    this.#unique(
      cases.map((entry) => entry.definition.id),
      "case",
    );
    this.#unique(
      cases.map((entry) =>
        CanonicalJson.digest([entry.task, entry.fixtureDigest]),
      ),
      "fixture/task pair",
    );
    this.#unique(
      datasets.map((entry) => entry.definition.id),
      "dataset",
    );
    for (const dataset of datasets) {
      for (const id of dataset.definition.cases) {
        const entry = cases.find((candidate) => candidate.definition.id === id);
        if (!entry?.definition.datasets.includes(dataset.definition.id)) {
          throw new EvaluationFault(
            "dataset",
            "MEMBERSHIP_MISMATCH",
            "Dataset membership is not reciprocal: " + id,
          );
        }
        if (protectedSource && entry.definition.review.status !== "reviewed") {
          throw new EvaluationFault(
            "dataset",
            "HOLDOUT_CASE_ADMISSION",
            "Protected cases require human review",
          );
        }
      }
    }
    for (const entry of cases) {
      for (const id of entry.definition.datasets) {
        if (
          !datasets.some(
            (dataset) =>
              dataset.definition.id === id &&
              dataset.definition.cases.includes(entry.definition.id),
          )
        ) {
          throw new EvaluationFault(
            "dataset",
            "MEMBERSHIP_MISMATCH",
            "Unknown membership: " + id,
          );
        }
      }
    }
    if (!cases.length || !datasets.length)
      throw new EvaluationFault(
        "dataset",
        "CATALOGUE_EMPTY",
        "Catalogue has no cases or datasets",
      );
    const validationFamilies = new Set(
      cases
        .filter((entry) =>
          datasets.some(
            (dataset) =>
              dataset.definition.category === "validation" &&
              entry.definition.datasets.includes(dataset.definition.id),
          ),
        )
        .map((entry) => entry.definition.family),
    );
    if (
      cases.some(
        (entry) =>
          validationFamilies.has(entry.definition.family) &&
          datasets.some(
            (dataset) =>
              dataset.definition.category === "development" &&
              entry.definition.datasets.includes(dataset.definition.id),
          ),
      )
    ) {
      throw new EvaluationFault(
        "dataset",
        "VALIDATION_OVERLAP",
        "Development and validation datasets share a case family",
      );
    }
    return {
      cases: cases.sort((a, b) =>
        CanonicalJson.compare(a.definition.id, b.definition.id),
      ),
      datasets: datasets.sort((a, b) =>
        CanonicalJson.compare(a.definition.id, b.definition.id),
      ),
    };
  }

  public async holdout(
    sourceInput: string,
    repository: string,
    publicCatalogue: Catalogue,
  ): Promise<Catalogue> {
    const source = await SafeFiles.root(sourceInput);
    const relation = relative(await realpath(repository), source);
    if (!relation || (!relation.startsWith(".." + sep) && relation !== "..")) {
      throw new EvaluationFault(
        "dataset",
        "HOLDOUT_IN_REPOSITORY",
        "Protected source must be outside the maintenance repository",
      );
    }
    if (((await lstat(source)).mode & 0o077) !== 0) {
      throw new EvaluationFault(
        "dataset",
        "HOLDOUT_SOURCE_NOT_PRIVATE",
        "Protected source must have a private access mode",
      );
    }
    const hidden = await this.discover(
      [await SafeFiles.existing(source, "cases")],
      await SafeFiles.existing(source, "datasets"),
      true,
    );
    for (const entry of hidden.cases) {
      if (
        publicCatalogue.cases.some(
          (candidate) =>
            candidate.definition.family === entry.definition.family ||
            candidate.definition.id === entry.definition.id ||
            candidate.fixtureDigest === entry.fixtureDigest ||
            candidate.task === entry.task,
        )
      ) {
        throw new EvaluationFault(
          "dataset",
          "HOLDOUT_OVERLAP",
          "Protected source overlaps public evaluation content",
        );
      }
    }
    return hidden;
  }

  async #loadCase(root: string, path: string): Promise<ResolvedCase> {
    const definition = caseSchema.parse(
      SafeFiles.json(await SafeFiles.read(root, path, 524288)),
    );
    const directory = dirname(await SafeFiles.existing(root, path));
    if (
      [definition.task, definition.fixture.path].some(
        (entry) => entry === "evaluation" || entry.startsWith("evaluation/"),
      )
    ) {
      throw new EvaluationFault(
        "dataset",
        "PRIVATE_INPUT_OVERLAP",
        "Agent-visible inputs must not overlap the evaluator directory",
      );
    }
    if (
      definition.review.status === "reviewed" &&
      !definition.review.reviewer
    ) {
      throw new EvaluationFault(
        "dataset",
        "REVIEWER_REQUIRED",
        "Reviewed case must identify its reviewer",
      );
    }
    this.#unique(definition.datasets, "dataset membership");
    this.#unique(definition.toolchain, "toolchain capability");
    this.#unique(
      [...definition.skills, ...definition.prerequisites],
      "case skill",
    );
    if (definition.level === "composition" && definition.skills.length < 2) {
      throw new EvaluationFault(
        "dataset",
        "COMPOSITION_SIZE",
        "Composition requires at least two skills",
      );
    }
    for (const id of [...definition.skills, ...definition.prerequisites]) {
      if (!this.#skills.some((skill) => skill.id === id))
        throw new EvaluationFault(
          "dataset",
          "CASE_SKILL_UNKNOWN",
          "Unknown skill: " + id,
        );
    }
    const references = new Set(
      definition.requirements.map((requirement) =>
        CanonicalJson.digest(requirement),
      ),
    );
    for (const reference of definition.requirements) {
      const skill = this.#skills.find(
        (candidate) => candidate.id === reference.skill,
      );
      if (!skill || !Object.hasOwn(skill.requirements, reference.requirement)) {
        throw new EvaluationFault(
          "dataset",
          "REQUIREMENT_UNKNOWN",
          "Unknown requirement: " +
            reference.skill +
            "/" +
            reference.requirement,
        );
      }
    }
    const fixture = await SafeFiles.capture(
      await SafeFiles.existing(directory, definition.fixture.path),
      8_388_608,
    );
    if (fixture.some((file) => !ExecutionPolicy.fixturePath(file.path))) {
      throw new EvaluationFault(
        "dataset",
        "FIXTURE_CONTAMINATION",
        "Fixture contains an undeclared instruction, state or credential directory",
      );
    }
    const first = await this.#stage(
      directory,
      definition,
      definition,
      fixture,
      references,
    );
    let followUps: ResolvedCase["followUps"];
    if (definition.followUps) {
      this.#unique(
        [definition.task, ...definition.followUps.map(({ task }) => task)],
        "stage task",
      );
      const [extension, revision] = definition.followUps;
      followUps = await Promise.all([
        this.#stage(directory, definition, extension, fixture, references),
        this.#stage(directory, definition, revision, fixture, references),
      ]);
    }
    const body = {
      definition,
      fixture,
      fixtureDigest: CanonicalJson.digest(fixture),
      ...first,
      ...(followUps ? { followUps } : {}),
    };
    return { ...body, digest: CanonicalJson.digest(body) };
  }

  async #stage(
    directory: string,
    definition: CaseDefinition,
    stage: Pick<CaseDefinition, "task" | "graders">,
    fixture: readonly FrozenFile[],
    references: ReadonlySet<string>,
  ) {
    if (
      stage.task.startsWith("evaluation/") ||
      (definition.followUps &&
        stage.task.startsWith(definition.fixture.path + "/"))
    ) {
      throw new EvaluationFault(
        "dataset",
        "PRIVATE_INPUT_OVERLAP",
        "Stage briefs must be separate from the inherited repository and private resources",
      );
    }
    this.#unique(
      stage.graders.map(({ id }) => id),
      "grader",
    );
    if (
      !stage.graders.some(
        ({ required, dimension }) => required && dimension === "outcome",
      )
    ) {
      throw new EvaluationFault(
        "dataset",
        "NO_OUTCOME_CRITERION",
        "A mandatory outcome is required: " + definition.id,
      );
    }
    const task = (await SafeFiles.read(directory, stage.task, 65536))
      .toString("utf8")
      .trim();
    if (
      !task ||
      (definition.routing === "automatic" &&
        this.#skills.some(
          (skill) => task.includes(skill.id) || task.includes(skill.name),
        ))
    ) {
      throw new EvaluationFault(
        "dataset",
        "TASK_ROUTING_INVALID",
        "Task is empty or discloses automatic routing: " + definition.id,
      );
    }
    const privateFiles = new Map<string, FrozenFile>();
    const rubrics = new Map<string, Rubric>();
    const addPrivate = async (path: string): Promise<Buffer> => {
      if (!path.startsWith("evaluation/"))
        throw new EvaluationFault(
          "dataset",
          "PRIVATE_ROOT",
          "Evaluator resources must be under evaluation/",
        );
      const bytes = await SafeFiles.read(directory, path, 2_097_152);
      privateFiles.set(path, SafeFiles.file(path, bytes));
      return bytes;
    };
    for (const grader of stage.graders) {
      if (
        grader.requirements.some(
          (reference) => !references.has(CanonicalJson.digest(reference)),
        )
      ) {
        throw new EvaluationFault(
          "dataset",
          "CRITERION_TRACEABILITY",
          "Grader requirement must be declared in the case",
        );
      }
      if (
        (grader.kind === "command" || grader.kind === "tests") &&
        !definition.toolchain.includes(grader.invocation.tool)
      ) {
        throw new EvaluationFault(
          "dataset",
          "VERIFIER_TOOL_UNDECLARED",
          "Declare the toolchain for executable criterion: " + grader.id,
        );
      }
      switch (grader.kind) {
        case "rubric":
        case "human": {
          const rubric = rubricSchema.parse(
            SafeFiles.json(await addPrivate(grader.rubric)),
          );
          if (
            rubric.criterion !== grader.id ||
            rubric.version !== grader.version ||
            new Set(rubric.calibration.map((sample) => sample.verdict)).size !==
              3
          ) {
            throw new EvaluationFault(
              "dataset",
              "RUBRIC_ALIGNMENT",
              "Rubric identity or calibration is invalid",
            );
          }
          rubrics.set(grader.id, rubric);
          break;
        }
        case "json": {
          const schema = z
            .union([z.boolean(), z.record(z.string(), z.json())])
            .parse(SafeFiles.json(await addPrivate(grader.schema)));
          try {
            new Ajv({ strict: true }).compile(schema);
          } catch {
            throw new EvaluationFault(
              "dataset",
              "INVALID_ASSERTION_SCHEMA",
              "Invalid structured outcome schema: " + grader.id,
            );
          }
          break;
        }
        case "command":
          if (grader.resources) {
            if (
              !["node", "python3"].includes(grader.invocation.tool) ||
              grader.invocation.args[0] !== "@resource/" + grader.resources
            ) {
              throw new EvaluationFault(
                "dataset",
                "VERIFIER_RESOURCE_SCOPE",
                "A command with a private resource must launch that evaluator-owned script",
              );
            }
            await addPrivate(grader.resources);
          }
          break;
        case "tests":
          this.#unique(
            grader.probes.map((probe) => probe.id),
            "test probe",
          );
          for (const probe of grader.probes) {
            this.#unique(
              probe.replacements.map(({ target }) => target),
              "test replacement",
            );
            for (const replacement of probe.replacements) {
              if (!fixture.some(({ path }) => path === replacement.target)) {
                throw new EvaluationFault(
                  "dataset",
                  "PROBE_REPLACEMENT_INVALID",
                  "Probe must replace a declared fixture path",
                );
              }
              await addPrivate(replacement.resource);
            }
          }
          break;
        case "trace":
          if (grader.maximum !== undefined && grader.minimum > grader.maximum) {
            throw new EvaluationFault(
              "dataset",
              "TRACE_RANGE",
              "Trace assertion bounds conflict",
            );
          }
          if (
            grader.skill &&
            !this.#skills.some((skill) => skill.id === grader.skill)
          ) {
            throw new EvaluationFault(
              "dataset",
              "TRACE_SKILL_UNKNOWN",
              "Trace grader references an unknown skill",
            );
          }
          break;
        case "files":
          if (
            grader.present.length + grader.absent.length === 0 ||
            grader.present.some((path) => grader.absent.includes(path))
          ) {
            throw new EvaluationFault(
              "dataset",
              "FILES_CRITERION_INVALID",
              "File assertions must be nonempty and consistent",
            );
          }
          break;
        case "changes":
        case "resource":
        case "artifact":
          break;
      }
    }
    return {
      task,
      privateFiles: [...privateFiles.values()].sort((a, b) =>
        CanonicalJson.compare(a.path, b.path),
      ),
      rubrics: Object.fromEntries(rubrics),
    };
  }

  async #find(root: string, prefix: string, name: string): Promise<string[]> {
    const location = prefix
      ? await SafeFiles.existing(root, prefix)
      : await SafeFiles.root(root);
    const entries = await readdir(location, { withFileTypes: true });
    if (entries.some((entry) => entry.name === name))
      return [prefix ? prefix + "/" + name : name];
    const found: string[] = [];
    for (const entry of entries) {
      if (entry.isSymbolicLink())
        throw new EvaluationFault(
          "dataset",
          "CASE_LINK",
          "Case catalogue contains link",
        );
      if (entry.isDirectory())
        found.push(
          ...(await this.#find(
            root,
            prefix ? prefix + "/" + entry.name : entry.name,
            name,
          )),
        );
    }
    return found;
  }

  #unique(keys: readonly string[], description: string): void {
    if (keys.length !== new Set(keys).size)
      throw new EvaluationFault(
        "dataset",
        "DUPLICATE_ID",
        "Duplicate " + description,
      );
  }
}
