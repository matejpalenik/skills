import { lstat, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { ParseArgsOptionDescriptor } from "node:util";
import { z } from "zod";
import { Harness } from "../bootstrap/harness.js";
import type { PlanRequest } from "../bootstrap/harness.js";
import { CanonicalJson } from "../shared/canonical.js";
import { EvaluationFault } from "../shared/fault.js";
import { digest, natural, positive, runId } from "../shared/identifiers.js";
import { SafeFiles } from "../shared/safe-files.js";
import { level } from "../feature/catalogue/domain/case.schema.js";
import { RequirementCoverage } from "../feature/catalogue/domain/coverage.js";
import { ExperimentPlan } from "../feature/experiment/domain/experiment-plan.js";
import { semanticPolicySchema } from "../feature/experiment/domain/semantic-policy.schema.js";
import { LongitudinalPlan } from "../feature/experiment/domain/longitudinal-plan.js";
import {
  experimentSchema,
  profileSchema,
} from "../feature/experiment/domain/profile.schema.js";
import type { ProfileLayer } from "../feature/experiment/domain/profile.schema.js";
import { Comparison } from "../feature/reporting/domain/comparison.js";
import { RecordedRun } from "../feature/reporting/application/recorded-run.js";
import { Reporting } from "../feature/reporting/application/reporting.js";
import type {
  PolicyDecision,
  Summary,
} from "../feature/reporting/domain/run-report.js";
import { SemanticQualification } from "../feature/grading/application/semantic-qualification.js";
import { Schemas } from "./schemas.js";

interface Answer {
  readonly value: unknown;
  readonly exit?: number;
  readonly display?: string;
  readonly privateOutput?: boolean;
}

type Arguments = Readonly<
  Record<string, string | boolean | (string | boolean)[] | undefined>
>;

const planOptions = [
  "case",
  "skill",
  "dataset",
  "level",
  "tag",
  "profile",
  "experiment",
  "variant",
  "repetitions",
  "seed",
  "control",
  "model",
  "reasoning",
  "image",
  "judge-model",
  "jobs",
  "timeout-ms",
  "max-attempts",
  "holdout-root",
  "sandbox",
  "oci-runtime",
] as const;
const destinations = ["store", "out", "live", "restricted"] as const;
const commands = {
  doctor: {
    flags: [...planOptions],
    positional: 0,
    info: "Check the selected worker, prerequisites and credential availability.",
  },
  list: {
    flags: ["kind", "store"],
    positional: 0,
    info: "List skills, cases, datasets, profiles, experiments or saved runs.",
  },
  validate: {
    flags: ["holdout-root", "feedback"],
    positional: 0,
    info: "Validate evaluation definitions or an explicitly submitted Engineering Feedback YAML record.",
  },
  coverage: {
    flags: ["run", "store"],
    positional: 0,
    info: "Report evaluated, uncovered and provisional requirement coverage.",
  },
  plan: {
    flags: [...planOptions, "out"],
    positional: 0,
    info: "Resolve a frozen plan without executing agents.",
  },
  run: {
    flags: [...planOptions, ...destinations, "plan"],
    positional: 0,
    info: "Execute a selected experiment or a frozen plan.",
  },
  resume: {
    flags: [...destinations],
    positional: 1,
    info: "Recover unfinished observations in a saved run.",
  },
  status: {
    flags: ["store", "restricted"],
    positional: 1,
    info: "Inspect saved run, trial and attempt state.",
  },
  report: {
    flags: ["store", "restricted", "trial", "failures", "out"],
    positional: 1,
    info: "Read a summary, failure records or trial evidence.",
  },
  compare: {
    flags: [
      "store",
      "restricted",
      "baseline-variant",
      "candidate-variant",
      "descriptive",
      "treatment",
      "out",
    ],
    positional: 2,
    info: "Compare two runs or two variants in one run.",
  },
  regrade: {
    flags: [
      "store",
      "restricted",
      "trial",
      "criterion",
      "judge-model",
      "live",
      "human-review",
      "out",
    ],
    positional: 1,
    info: "Grade preserved trial evidence without launching the subject.",
  },
  reproduce: {
    flags: [...destinations],
    positional: 1,
    info: "Run again from a verified saved plan and record environment differences.",
  },
  "review export": {
    flags: ["store", "restricted", "trial", "out"],
    positional: 1,
    info: "Export a blinded human assessment package.",
  },
  "review import": {
    flags: ["store", "restricted", "input", "out"],
    positional: 1,
    info: "Record a human assessment without replacing the original grade.",
  },
  "longitudinal plan": {
    flags: ["case", "repetitions", "seed", "out"],
    positional: 0,
    info: "Freeze the paired native maintainability pilot without starting agents.",
  },
  "longitudinal doctor": {
    flags: ["plan"],
    positional: 0,
    info: "Check the native runtime and verifier for a frozen longitudinal pilot.",
  },
  "longitudinal run": {
    flags: ["plan", "store", "live", "out"],
    positional: 0,
    info: "Execute a frozen longitudinal pilot after live authorization.",
  },
  "longitudinal resume": {
    flags: ["store", "live", "human-review", "out"],
    positional: 1,
    info: "Continue undispatched stages and apply explicitly selected human assessments.",
  },
  "longitudinal report": {
    flags: ["store", "human-review", "out"],
    positional: 1,
    info: "Verify and compare saved stage and trajectory evidence.",
  },
  "longitudinal review-export": {
    flags: ["store", "out", "index"],
    positional: 1,
    info: "Export randomized review packets and a separate private address index.",
  },
  "longitudinal review-import": {
    flags: ["store", "input", "index", "out"],
    positional: 1,
    info: "Import authorized human assessments via the private address index.",
  },
  "semantic prepare": {
    flags: ["plan", "suite", "out"],
    positional: 0,
    info: "Freeze the independent controls, judge panel and calibration limits without calling a model.",
  },
  "semantic qualify": {
    flags: ["plan", "calibration", "qualified-plan", "out", "live"],
    positional: 0,
    info: "Measure a frozen calibration against the judge panel.",
  },
  "semantic admit": {
    flags: ["plan", "report", "out"],
    positional: 0,
    info: "Attach a policy with an independently signed approval and replayable qualification report.",
  },
  calibrate: {
    flags: ["store", "restricted", "out"],
    positional: 1,
    info: "Compare grades with recorded human assessments.",
  },
  clean: {
    flags: ["store", "restricted", "delete", "dry-run"],
    positional: 1,
    info: "Inspect or remove one managed run after its retention period.",
  },
  schemas: {
    flags: ["check"],
    positional: 0,
    info: "Generate or check JSON Schemas from runtime contracts.",
  },
} as const;

type Command = keyof typeof commands;
const booleanFlags = new Set([
  "control",
  "live",
  "descriptive",
  "failures",
  "delete",
  "dry-run",
  "check",
  "json",
  "help",
  "restricted",
]);
const repeatFlags = new Set(["tag", "variant", "treatment", "human-review"]);

class Cli {
  readonly #package: string;

  public constructor(directory: string) {
    this.#package = directory;
  }

  public async start(raw: string[], signal: AbortSignal): Promise<number> {
    const [first, second] = raw;
    if (!first || first === "--help" || first === "-h") {
      process.stdout.write(this.#help());
      return 0;
    }
    const grouped =
      first === "review" || first === "longitudinal" || first === "semantic";
    const label = grouped ? first + " " + (second ?? "") : first;
    const command = z
      .enum(Object.keys(commands) as [Command, ...Command[]])
      .parse(label);
    const definition = commands[command];
    const args = raw.slice(grouped ? 2 : 1);
    const descriptors: Record<string, ParseArgsOptionDescriptor> = {};
    for (const flag of [...definition.flags, "json", "help"]) {
      descriptors[flag] = {
        type: booleanFlags.has(flag) ? "boolean" : "string",
        multiple:
          repeatFlags.has(flag) ||
          (command === "longitudinal plan" && flag === "case"),
      };
    }
    const parsed = parseArgs({
      args,
      options: descriptors,
      strict: true,
      allowPositionals: true,
    });
    if (parsed.values["help"]) {
      process.stdout.write(this.#help(command));
      return 0;
    }
    const count = parsed.positionals.length;
    if (
      (command === "compare" && (count < 1 || count > 2)) ||
      (command !== "compare" && count !== definition.positional)
    ) {
      throw new EvaluationFault(
        "configuration",
        "ARGUMENT_COUNT",
        "Wrong number of positional arguments for " + command,
      );
    }
    const result =
      command === "schemas"
        ? {
            value: {
              schemas: await Schemas.publish(
                join(this.#package, "schemas"),
                this.#flag(parsed.values, "check"),
              ),
            },
          }
        : await this.#execute(
            await Harness.open(this.#package),
            command,
            parsed.positionals,
            parsed.values,
            signal,
          );
    const output = this.#string(parsed.values, "out");
    if (result.privateOutput) {
      if (!output)
        throw new EvaluationFault(
          "configuration",
          "RESTRICTED_EXPORT_REQUIRED",
          "Specify a private --out path for protected evidence",
        );
      await this.#privateExport(output);
      await this.#write(output, result.value);
      process.stdout.write(
        JSON.stringify({
          schemaVersion: 1,
          saved: resolve(output),
          visibility: "restricted",
        }) + "\n",
      );
      return result.exit ?? 0;
    }
    if (
      output &&
      command !== "plan" &&
      command !== "longitudinal plan" &&
      command !== "longitudinal review-export" &&
      command !== "semantic prepare" &&
      command !== "semantic qualify" &&
      command !== "semantic admit"
    )
      await this.#write(output, result.value);
    process.stdout.write(
      !parsed.values["json"] && result.display
        ? result.display
        : JSON.stringify(result.value, null, 2) + "\n",
    );
    return result.exit ?? 0;
  }

  async #execute(
    harness: Harness,
    command: Exclude<Command, "schemas">,
    positionals: readonly string[],
    args: Arguments,
    signal: AbortSignal,
  ): Promise<Answer> {
    const run = positionals[0] ?? "";
    const storePath = this.#string(args, "store");
    const live = this.#flag(args, "live");
    if (
      command === "semantic prepare" ||
      command === "semantic qualify" ||
      command === "semantic admit"
    ) {
      const plan = ExperimentPlan.restore(
        await this.#read(this.#required(args, "plan"), 134217728),
      );
      const out = resolve(this.#required(args, "out"));
      if (command === "semantic admit") {
        const { candidate } = z
          .object({ candidate: semanticPolicySchema })
          .parse(await this.#read(this.#required(args, "report"), 134217728));
        const admitted = plan.withSemantic(candidate);
        await harness.semantic.approve(admitted.data, candidate);
        await this.#write(out, admitted.data, true);
        return { value: { path: out, digest: admitted.data.digest } };
      }
      if (command === "semantic prepare") {
        const frozen = SemanticQualification.prepare(
          plan,
          await this.#read(this.#required(args, "suite"), 8388608),
        );
        await this.#write(out, frozen, true);
        return {
          value: {
            path: out,
            digest: frozen.digest,
            plannedRequests: frozen.plannedRequests,
          },
        };
      }
      const requestedPath = this.#string(args, "qualified-plan");
      const qualified = requestedPath ? resolve(requestedPath) : null;
      if (qualified === out)
        throw new EvaluationFault(
          "configuration",
          "SEMANTIC_OUTPUT_CONFLICT",
          "The qualification report and plan need distinct paths",
        );
      // Check output paths before authorized inference. Writes still use exclusive creation.
      await Promise.all(
        [out, ...(qualified ? [qualified] : [])].map(async (path) => {
          await SafeFiles.root(dirname(path));
          if (
            await lstat(path).then(
              () => true,
              (error: unknown) => {
                if (!SafeFiles.absent(error)) throw error;
                return false;
              },
            )
          )
            throw new EvaluationFault(
              "persistence",
              "SEMANTIC_OUTPUT_EXISTS",
              "Use a fresh destination for qualification evidence",
            );
        }),
      );
      const result = await new SemanticQualification(harness.semantic).qualify(
        plan,
        await this.#read(this.#required(args, "calibration"), 8388608),
        live,
        signal,
      );
      await this.#write(out, result, true);
      if (result.policy && qualified)
        await this.#write(
          qualified,
          plan.withSemantic(result.policy).data,
          true,
        );
      return {
        value: {
          admission: result.admission,
          report: out,
          plan: result.policy ? qualified : null,
          budget: result.budget,
        },
        exit: result.admission === "calibration-incomplete-or-failed" ? 5 : 0,
      };
    }
    if (command === "longitudinal plan") {
      const repetitions = this.#string(args, "repetitions");
      const seed = this.#string(args, "seed");
      const { data } = await harness.longitudinalPlan(
        this.#many(args, "case"),
        repetitions ? this.#number(repetitions) : undefined,
        seed ? natural.parse(Number(seed)) : undefined,
      );
      const path = resolve(this.#required(args, "out"));
      await this.#write(path, data, true);
      return {
        value: {
          schemaVersion: 1,
          path,
          digest: data.digest,
          pairs: LongitudinalPlan.pairs(data).length,
          maxAgentAttempts: data.profile.limit.maxAttempts,
        },
      };
    }
    if (command === "longitudinal doctor" || command === "longitudinal run") {
      const frozen = this.#required(args, "plan");
      const plan = ExperimentPlan.restore(await this.#read(frozen, 134217728));
      LongitudinalPlan.validate(plan.data);
      if (command === "longitudinal doctor") {
        if (plan.data.semantic)
          await harness.semantic.authorizePolicy(
            plan.data,
            plan.data.semantic,
            true,
          );
        return {
          value: {
            schemaVersion: 1,
            status: "ready",
            plan: plan.data.digest,
            environment: await harness.environment.inspect(
              plan.data,
              true,
              signal,
            ),
          },
        };
      }
      if (plan.data.profile.agent.adapter === "codex" && !live)
        throw new EvaluationFault(
          "configuration",
          "LIVE_OPT_IN_REQUIRED",
          "Use --live to authorize live longitudinal execution",
        );
      const store = await harness.store(storePath, true);
      return {
        value: await harness.longitudinal.start(plan, store, { live, signal }),
      };
    }
    if (
      command === "longitudinal review-export" ||
      command === "longitudinal review-import"
    ) {
      const store = await harness.store(storePath, false);
      const parent = await store.get(runId.parse(run));
      const index = this.#required(args, "index");
      if (command === "longitudinal review-import")
        return {
          value: await harness.longitudinalReviews.import(
            store,
            parent,
            await this.#read(index, 1048576),
            await this.#read(this.#required(args, "input"), 4194304),
          ),
        };
      const destination = this.#required(args, "out");
      if (resolve(destination) === resolve(index))
        throw new EvaluationFault(
          "configuration",
          "REVIEW_PATH_CONFLICT",
          "The blinded pack and private index need distinct paths",
        );
      const outputs = await harness.longitudinalReviews.export(store, parent);
      await this.#write(index, outputs.index);
      await this.#write(destination, outputs.review);
      return {
        value: {
          path: resolve(destination),
          packets: outputs.review.packets.length,
        },
      };
    }
    if (
      command === "longitudinal report" ||
      command === "longitudinal resume"
    ) {
      const store = await harness.store(storePath, false);
      const parent = await store.get(runId.parse(run));
      const reviews = new Map<string, string[]>();
      for (const reference of this.#many(args, "human-review")) {
        const [stage, review] = z
          .tuple([runId, digest])
          .parse(reference.split("/"));
        reviews.set(stage, [...(reviews.get(stage) ?? []), review]);
      }
      if (command === "longitudinal report")
        return {
          value: await harness.longitudinal.report(store, parent, reviews),
        };
      return {
        value: await harness.longitudinal.resume(store, parent, {
          live,
          signal,
          reviews,
        }),
      };
    }
    const feedback = this.#string(args, "feedback");
    if (command === "validate" && feedback) {
      if (this.#string(args, "holdout-root")) {
        throw new EvaluationFault(
          "configuration",
          "VALIDATION_SELECTION_CONFLICT",
          "Select feedback or a holdout catalogue for validation",
        );
      }
      return { value: await harness.validateFeedback(feedback) };
    }
    if (
      command === "validate" ||
      command === "coverage" ||
      (command === "list" && this.#string(args, "kind") !== "runs")
    ) {
      const definitions = await harness.definitions();
      if (command === "coverage") {
        const reference = this.#string(args, "run");
        const observed = reference
          ? await RecordedRun.inspect(
              await (
                await harness.store(storePath, false)
              ).get(runId.parse(reference)),
            )
          : null;
        if (observed?.manifest.visibility === "restricted")
          throw new EvaluationFault(
            "configuration",
            "RESTRICTED_COVERAGE",
            "Public coverage cannot summarize protected holdout observations",
          );
        return {
          value: RequirementCoverage.report(
            definitions.skills,
            definitions.catalogue.cases,
            observed?.plan.trials.flatMap((trial) =>
              observed.attemptsByTrial
                .get(trial.id)
                ?.some(({ value }) => value.agent.session !== null)
                ? [
                    {
                      caseDigest: trial.caseDigest,
                      skillDigests: trial.skillDigests,
                      kind: observed.manifest.classification,
                    },
                  ]
                : [],
            ),
          ),
        };
      }
      if (command === "validate") {
        const protectedRoot = this.#string(args, "holdout-root");
        const catalogue = protectedRoot
          ? (await harness.catalogue(protectedRoot)).catalogue
          : definitions.catalogue;
        return {
          value: {
            schemaVersion: 1,
            skills: definitions.skills.length,
            cases: catalogue.cases.length,
            datasets: catalogue.datasets.length,
            experiments: definitions.experiments.length,
            profiles: definitions.profiles.length,
            record: "definitions-valid",
          },
        };
      }
      switch (this.#string(args, "kind") ?? "skills") {
        case "skills":
          return {
            value: definitions.skills.map(
              ({ id, name, description, revision, digest, dirty }) => ({
                id,
                name,
                description,
                revision,
                digest,
                dirty,
              }),
            ),
          };
        case "cases":
          return {
            value: definitions.catalogue.cases.map(
              ({ definition, digest }) => ({
                id: definition.id,
                title: definition.title,
                level: definition.level,
                skills: definition.skills,
                tags: definition.tags,
                datasets: definition.datasets,
                review: definition.review.status,
                ...(typeof definition.provenance !== "string"
                  ? { provenance: definition.provenance }
                  : {}),
                digest,
              }),
            ),
          };
        case "datasets":
          return { value: definitions.catalogue.datasets };
        case "profiles":
          return { value: definitions.profiles };
        case "experiments":
          return { value: definitions.experiments };
        default:
          throw new EvaluationFault(
            "configuration",
            "LIST_KIND_UNKNOWN",
            "Unknown list kind",
          );
      }
    }
    if (command === "doctor" || command === "plan" || command === "run") {
      const frozen = this.#string(args, "plan");
      if (frozen && planOptions.some((flag) => args[flag] !== undefined)) {
        throw new EvaluationFault(
          "configuration",
          "FROZEN_PLAN_OVERRIDE",
          "A saved plan cannot be changed through selection options",
        );
      }
      const plan = frozen
        ? ExperimentPlan.restore(await this.#read(frozen, 134217728))
        : await harness.plan(this.#planRequest(args, command === "doctor"));
      if (command === "doctor") {
        const environment = await harness.environment.inspect(
          plan.data,
          true,
          signal,
        );
        return {
          value: {
            schemaVersion: 1,
            status: "ready",
            environment,
            credentials: {
              ...harness.credentials,
              codexConfigured:
                harness.credentials.codexConfigured ||
                environment.tools["codexAuth"] === "chatgpt-login-cache",
            },
          },
        };
      }
      if (command === "plan") {
        const protectedPlan =
          plan.data.profile.artifacts.visibility === "restricted";
        if (protectedPlan)
          await this.#privateExport(this.#required(args, "out"));
        const destination =
          this.#string(args, "out") ??
          "plan-" + plan.data.digest.slice(0, 12) + ".json";
        await this.#write(destination, plan.data, true);
        return {
          value: {
            schemaVersion: 1,
            digest: plan.data.digest,
            path: resolve(destination),
            trials: plan.data.trials.length,
            cases: plan.data.cases.map(({ definition }) => definition.id),
            variants: plan.data.experiment.variants,
            skills: plan.data.skills.map(({ id, digest, revision, dirty }) => ({
              id,
              digest,
              revision,
              dirty,
            })),
            plannedGraders: plan.data.trials.reduce(
              (sum, trial) =>
                sum +
                (plan.data.cases.find(
                  ({ definition }) => definition.id === trial.case,
                )?.definition.graders.length ?? 0),
              0,
            ),
            limits: plan.data.profile.limit,
          },
        };
      }
      const store = await harness.store(
        storePath,
        true,
        plan.data.profile.artifacts.visibility === "restricted",
      );
      const result = await harness.coordinator.run(plan, store, {
        live,
        signal,
      });
      return this.#runResult(result.summary, result.path);
    }
    if (command === "list") {
      try {
        return { value: await (await harness.store(storePath, false)).list() };
      } catch (error) {
        if (SafeFiles.absent(error)) return { value: [] };
        throw error;
      }
    }
    const store = await harness.store(storePath, false);
    const artifacts = await store.get(run);
    const restricted = (await artifacts.manifest()).visibility === "restricted";
    if (restricted) {
      if (!this.#flag(args, "restricted") || !storePath) {
        throw new EvaluationFault(
          "configuration",
          "RESTRICTED_STORE_OPT_IN",
          "Select the protected run explicitly with --store and --restricted",
        );
      }
      await harness.store(storePath, false, true);
      const exported = [
        "report",
        "review export",
        "review import",
        "calibrate",
        "compare",
        "regrade",
      ].some((name) => command === name);
      if (exported) await this.#privateExport(this.#required(args, "out"));
    }
    switch (command) {
      case "resume": {
        const result = await harness.coordinator.resume(artifacts, {
          live,
          signal,
        });
        return this.#runResult(result.summary, result.path);
      }
      case "reproduce": {
        await artifacts.seals();
        const manifest = await artifacts.manifest();
        const result = await harness.coordinator.run(
          await artifacts.plan(),
          store,
          { live, signal },
          manifest,
        );
        return this.#runResult(result.summary, result.path);
      }
      case "status": {
        const [manifest, plan, finalization] = await Promise.all([
          artifacts.manifest(),
          artifacts.plan(),
          artifacts.finalization(),
        ]);
        const events = await SafeFiles.read(
          artifacts.path,
          "events.jsonl",
          33554432,
        )
          .then((value) => value.toString("utf8"))
          .catch((error: unknown) => {
            if (SafeFiles.absent(error)) return "";
            throw error;
          });
        return {
          value: {
            manifest,
            finalization,
            planned: plan.data.trials.length,
            events: events
              .trim()
              .split("\n")
              .filter(Boolean)
              .map((line) => CanonicalJson.parse(line)),
          },
        };
      }
      case "report": {
        const recorded = await RecordedRun.inspect(artifacts);
        const subject = this.#string(args, "trial");
        if (subject) {
          const trial = recorded.plan.trials.find(({ id }) => id === subject);
          if (!trial)
            throw new EvaluationFault(
              "configuration",
              "TRIAL_UNKNOWN",
              "Unknown trial",
            );
          return {
            privateOutput: restricted,
            value: {
              trial,
              attempts: recorded.attemptsByTrial.get(trial.id) ?? [],
              result: recorded.results.get(trial.id) ?? null,
            },
          };
        }
        if (this.#flag(args, "failures"))
          return {
            privateOutput: restricted,
            value: recorded.finalization
              ? (await artifacts.read(recorded.finalization.failures, z.json()))
                  .value
              : [],
          };
        if (!recorded.summary || !recorded.finalization)
          return {
            value: {
              status: recorded.manifest.status,
              completed: recorded.results.size,
            },
            exit: 5,
          };
        const report = await artifacts.read(
          recorded.finalization.summary.replace(
            /\.summary\.json$/,
            ".report.json",
          ),
          z.strictObject({ format: z.literal("markdown"), body: z.string() }),
        );
        return {
          privateOutput: restricted,
          value: recorded.summary,
          display: report.value.body,
        };
      }
      case "compare": {
        const candidateArtifacts = await store.get(positionals[1] ?? run);
        if (
          (await candidateArtifacts.manifest()).visibility !==
          (restricted ? "restricted" : "local")
        ) {
          throw new EvaluationFault(
            "comparison",
            "COMPARISON_VISIBILITY",
            "Run visibility must match",
          );
        }
        const [baseline, candidate] = await Promise.all([
          RecordedRun.inspect(artifacts),
          RecordedRun.inspect(candidateArtifacts),
        ]);
        const selected = this.#many(args, "treatment");
        const axes = selected.length
          ? experimentSchema.shape.treatmentAxes.parse(selected)
          : undefined;
        const comparison = Comparison.evaluate({
          baseline,
          candidate,
          baselineVariant:
            this.#string(args, "baseline-variant") ??
            this.#variant(baseline, "baseline"),
          candidateVariant:
            this.#string(args, "candidate-variant") ??
            this.#variant(candidate, "treatment"),
          descriptive: this.#flag(args, "descriptive"),
          ...(axes ? { axes } : {}),
        });
        const path =
          "comparisons/" + CanonicalJson.digest(comparison) + ".json";
        const release = await artifacts.claim(false);
        try {
          if (!(await artifacts.optional(path, z.json())))
            await artifacts.write(path, comparison);
        } finally {
          await release();
        }
        return {
          privateOutput: restricted,
          value: { ...comparison, path: join(artifacts.path, path) },
          exit: this.#policy(comparison.acceptance.verdict),
        };
      }
      case "review export":
        return {
          privateOutput: restricted,
          value: await harness.historical.export(
            artifacts,
            this.#required(args, "trial"),
          ),
        };
      case "review import":
        return {
          privateOutput: restricted,
          value: await harness.historical.import(
            artifacts,
            await this.#read(this.#required(args, "input"), 262144),
          ),
        };
      case "regrade": {
        const criterion = this.#string(args, "criterion");
        const model = this.#string(args, "judge-model");
        return {
          privateOutput: restricted,
          value: await harness.historical.regrade(
            artifacts,
            this.#required(args, "trial"),
            signal,
            {
              live,
              ...(criterion ? { criterion } : {}),
              ...(model ? { model } : {}),
              reviews: this.#many(args, "human-review"),
            },
          ),
        };
      }
      case "calibrate":
        return {
          privateOutput: restricted,
          value: await harness.historical.calibrate(artifacts),
        };
      case "clean":
        if (this.#flag(args, "delete") && this.#flag(args, "dry-run"))
          throw new EvaluationFault(
            "configuration",
            "CLEAN_FLAG_CONFLICT",
            "Choose either --delete or --dry-run",
          );
        return {
          value: await store.clean(
            run,
            this.#flag(args, "delete"),
            new Date(),
            (id) => harness.cleanWorkspaces(id),
          ),
        };
    }
  }

  #planRequest(args: Arguments, doctor: boolean): PlanRequest {
    const profile = this.#string(args, "profile");
    const experiment = this.#string(args, "experiment");
    const holdout = this.#string(args, "holdout-root");
    const seed = this.#string(args, "seed");
    const repetitions = this.#string(args, "repetitions");
    const selectedCase = this.#string(args, "case");
    const skill = this.#string(args, "skill");
    const dataset =
      this.#string(args, "dataset") ??
      (doctor && (!profile || profile === "offline") ? "offline" : undefined);
    const selectedLevel = this.#string(args, "level");
    const model = this.#string(args, "model");
    const judge = this.#string(args, "judge-model");
    const image = this.#string(args, "image");
    const sandbox = this.#string(args, "sandbox");
    const ociRuntime = this.#string(args, "oci-runtime");
    const reasoning = this.#string(args, "reasoning");
    const jobs = this.#string(args, "jobs");
    const timeout = this.#string(args, "timeout-ms");
    const attempts = this.#string(args, "max-attempts");
    const variants = this.#many(args, "variant");
    const overrides: ProfileLayer = {
      agent: {
        ...(model ? { model } : {}),
        ...(image ? { image } : {}),
        ...(sandbox
          ? { sandbox: profileSchema.shape.agent.shape.sandbox.parse(sandbox) }
          : {}),
        ...(ociRuntime
          ? {
              ociRuntime:
                profileSchema.shape.agent.shape.ociRuntime.parse(ociRuntime),
            }
          : {}),
        ...(reasoning
          ? {
              reasoning:
                profileSchema.shape.agent.shape.reasoning.parse(reasoning),
            }
          : {}),
      },
      limit: {
        ...(jobs ? { agentConcurrency: this.#number(jobs) } : {}),
        ...(timeout ? { agentMs: this.#number(timeout) } : {}),
        ...(attempts ? { maxAttempts: this.#number(attempts) } : {}),
      },
      ...(judge ? { judge: { mode: "promptfoo", model: judge } } : {}),
    };
    return {
      controlled: this.#flag(args, "control"),
      overrides,
      ...(profile ? { profile } : {}),
      ...(experiment ? { experiment } : {}),
      ...(holdout ? { holdout } : {}),
      selection: {
        ...(selectedCase ? { case: selectedCase } : {}),
        ...(skill ? { skill } : {}),
        ...(dataset ? { dataset } : {}),
        ...(selectedLevel ? { level: level.parse(selectedLevel) } : {}),
        ...(repetitions ? { repetitions: this.#number(repetitions) } : {}),
        ...(seed ? { seed: natural.parse(Number(seed)) } : {}),
        ...(variants.length ? { variants } : {}),
        tags: this.#many(args, "tag"),
      },
    };
  }

  #variant(
    run: Awaited<ReturnType<typeof RecordedRun.inspect>>,
    preferred: string,
  ): string {
    return (
      run.plan.experiment.variants.find(({ id }) => id === preferred)?.id ??
      run.plan.experiment.variants[0]?.id ??
      ""
    );
  }

  #runResult(summary: Summary, path: string): Answer {
    const exit =
      summary.status === "cancelled"
        ? 130
        : summary.failure?.category === "budget"
          ? 5
          : summary.status === "failed"
            ? 4
            : summary.metrics.infrastructure > 0 &&
                summary.metrics.evaluable === 0
              ? 4
              : this.#policy(summary.acceptance.verdict);
    return {
      value: { ...summary, path },
      display: Reporting.markdown(summary) + "Evidence " + path + "\n",
      exit,
    };
  }

  #policy(verdict: PolicyDecision["verdict"]): number {
    return verdict === "accepted" ? 0 : verdict === "rejected" ? 2 : 5;
  }

  #flag(args: Arguments, name: string): boolean {
    return args[name] === true;
  }
  #string(args: Arguments, key: string): string | undefined {
    return z.string().min(1).optional().parse(args[key]);
  }
  #many(args: Arguments, key: string): string[] {
    return z.array(z.string().min(1)).parse(args[key] ?? []);
  }
  #number(value: string): number {
    return positive.parse(
      Number(
        z
          .string()
          .regex(/^[1-9]\d*$/)
          .parse(value),
      ),
    );
  }

  #required(args: Arguments, key: string): string {
    const value = this.#string(args, key);
    if (!value)
      throw new EvaluationFault(
        "configuration",
        "OPTION_REQUIRED",
        "Specify --" + key,
      );
    return value;
  }

  async #read(path: string, limit: number): Promise<unknown> {
    const file = resolve(path);
    return SafeFiles.json(
      await SafeFiles.read(
        await SafeFiles.root(dirname(file)),
        basename(file),
        limit,
      ),
    );
  }

  async #privateExport(path: string): Promise<void> {
    const parent = await SafeFiles.root(dirname(resolve(path)));
    const relation = relative(dirname(this.#package), parent);
    if (
      (!relation.startsWith(".." + sep) && relation !== "..") ||
      ((await lstat(parent)).mode & 0o077) !== 0
    ) {
      throw new EvaluationFault(
        "configuration",
        "RESTRICTED_EXPORT_PATH",
        "Protected exports require a private directory outside the maintenance repository",
      );
    }
  }

  async #write(
    path: string,
    data: unknown,
    privatePlan = false,
  ): Promise<void> {
    await writeFile(
      resolve(path),
      privatePlan
        ? CanonicalJson.serialize(z.json().parse(data)) + "\n"
        : JSON.stringify(data, null, 2) + "\n",
      { flag: "wx", mode: 0o600 },
    );
  }

  #help(command?: Command): string {
    const usage = "Usage: npm run --silent eval --";
    if (command) {
      const entry = commands[command];
      const positionals = entry.positional
        ? command === "compare"
          ? " RUN [RUN]"
          : " RUN"
        : "";
      return (
        usage +
        " " +
        command +
        positionals +
        " [options]\n" +
        entry.info +
        "\n" +
        [...entry.flags, "json", "help"]
          .map(
            (flag) => "  --" + flag + (booleanFlags.has(flag) ? "" : " VALUE"),
          )
          .join("\n") +
        "\n"
      );
    }
    return (
      usage +
      " COMMAND [options]\n\n" +
      Object.entries(commands)
        .map(([name, info]) => "  " + name.padEnd(14) + info.info)
        .join("\n") +
      "\n"
    );
  }
}

const controller = new AbortController();
const cancel = () => controller.abort();
process.once("SIGINT", cancel);
process.once("SIGTERM", cancel);
try {
  const directory = fileURLToPath(new URL("../../", import.meta.url));
  process.exitCode = await new Cli(directory.slice(0, -1)).start(
    process.argv.slice(2),
    controller.signal,
  );
} catch (error) {
  const fault = error instanceof EvaluationFault ? error : null;
  const input =
    error instanceof z.ZodError
      ? error.issues.map((issue) => ({
          path: issue.path.join("."),
          code: issue.code,
          message: issue.message,
        }))
      : [];
  const usage =
    error instanceof TypeError &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code.startsWith("ERR_PARSE_ARGS");
  const category =
    fault?.category ??
    (input.length || usage || SafeFiles.absent(error)
      ? "configuration"
      : "persistence");
  const code =
    fault?.code ??
    (input.length
      ? "SCHEMA_INVALID"
      : usage
        ? "CLI_INVALID"
        : SafeFiles.absent(error)
          ? "INPUT_MISSING"
          : "EXECUTION_ERROR");
  const message =
    fault?.message ??
    (input.length
      ? "Input did not satisfy its schema"
      : usage
        ? error.message
        : SafeFiles.absent(error)
          ? "A required input file is missing"
          : error instanceof Error
            ? error.message
            : "Unexpected execution error");
  const secrets = [
    process.env["EVAL_CODEX_API_KEY"],
    process.env["EVAL_JUDGE_API_KEY"],
    process.env["OPENAI_API_KEY"],
  ];
  let diagnostic = JSON.stringify({
    schemaVersion: 1,
    category,
    code,
    message,
    issues: input,
  });
  for (const secret of secrets)
    if (secret) diagnostic = diagnostic.split(secret).join("[REDACTED]");
  process.stderr.write(diagnostic + "\n");
  process.exitCode =
    category === "cancellation" || controller.signal.aborted
      ? 130
      : ["configuration", "dataset", "comparison"].includes(category)
        ? 3
        : category === "budget"
          ? 5
          : 4;
} finally {
  process.removeListener("SIGINT", cancel);
  process.removeListener("SIGTERM", cancel);
}
