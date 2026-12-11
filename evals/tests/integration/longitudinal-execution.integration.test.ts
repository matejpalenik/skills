import {
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import type { GraderDefinition } from "../../src/feature/catalogue/domain/case.schema.js";
import { ArtifactStore } from "../../src/feature/evidence/infrastructure/artifact-store.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { Coordinator } from "../../src/feature/execution/application/coordinator.js";
import { LongitudinalExecution } from "../../src/feature/execution/application/longitudinal.js";
import type {
  AgentRequest,
  AgentRunner,
} from "../../src/feature/execution/application/ports.js";
import type {
  AgentResult,
  Environment,
} from "../../src/feature/execution/domain/records.schema.js";
import { ResourceUsage } from "../../src/feature/execution/domain/usage.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { ExperimentPlan } from "../../src/feature/experiment/domain/experiment-plan.js";
import {
  LongitudinalPlan,
  stages,
} from "../../src/feature/experiment/domain/longitudinal-plan.js";
import type { Stage } from "../../src/feature/experiment/domain/longitudinal-plan.js";
import type {
  Plan,
  ResolvedCase,
} from "../../src/feature/experiment/domain/plan.schema.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { HistoricalAssessments } from "../../src/feature/grading/application/historical-assessments.js";
import { LongitudinalReviews } from "../../src/feature/grading/application/longitudinal-reviews.js";
import { CanonicalJson } from "../../src/shared/canonical.js";
import { trialId } from "../../src/shared/identifiers.js";
import { SafeFiles } from "../../src/shared/safe-files.js";

type Scenario =
  | "success"
  | "early-failure"
  | "treatment-failure"
  | "follow-up-failure"
  | "blocked"
  | "grading-error"
  | "withheld"
  | "copied-skill"
  | "copied-private"
  | "human"
  | "duplicate-session"
  | "overshoot";
const withheld = "withholding-control-not-a-real-credential";
const privateInput =
  "Private evaluator sentinel. " +
  "This file is never materialized in an agent workspace. ".repeat(3);
const task = (stage: Stage) =>
  "Offline handoff step " +
  stage +
  ". Read the authorized project files and write the independent stage control.";
const file = (path: string, value: string) =>
  SafeFiles.file(path, Buffer.from(value));
let native: Plan;

beforeAll(async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  native = (await harness.longitudinalPlan()).data;
});

function programme(scenario: Scenario) {
  const entry = native.cases[0]!;
  const requirement = entry.definition.requirements[0]!;
  const criterion = {
    version: 1,
    required: true,
    weight: 1,
    requirements: [requirement],
    expected: "Completes the staged control",
    failure: "Staged artifact missing",
  };
  const ordered = stages.map((stage) => {
    const graders: GraderDefinition[] = [
      {
        ...criterion,
        id: "handoff-artifacts",
        dimension: "outcome",
        kind: "files",
        evidence: ["files"],
        present: ["src/receipt-" + stage + ".txt"],
        absent: [],
      },
      {
        ...criterion,
        id: "handoff-scope",
        dimension: "process",
        kind: "changes",
        evidence: ["changes"],
        allowed: ["src", "test", "docs"],
        requiredPaths: [],
        forbidden: [],
      },
    ];
    const human = scenario === "human" && stage === 1;
    if (scenario === "grading-error" && stage === 2)
      graders.push({
        ...criterion,
        id: "verifier-error",
        kind: "command",
        dimension: "outcome",
        evidence: ["files"],
        invocation: { tool: "node", args: [] },
        exit: 0,
      });
    if (human)
      graders.push({
        ...criterion,
        id: "handoff-review",
        kind: "human",
        dimension: "outcome",
        evidence: ["files"],
        rubric: "evaluation/handoff.json",
        paths: ["docs/runbook.md"],
        threshold: 1,
      });
    const rubric = {
      schemaVersion: 1 as const,
      criterion: "handoff-review",
      version: 1,
      instructions: "Verify the control document.",
      scale: [0, 1] as [0, 1],
      calibration: (["pass", "fail", "insufficient"] as const).map(
        (verdict) => ({
          label: verdict,
          verdict,
          evidence: verdict + " fixture",
          rationale: "Offline control",
        }),
      ),
    };
    return {
      task: task(stage),
      definition: { task: "stage-" + stage + ".md", graders },
      privateFiles: [
        file("evaluation/private.txt", privateInput),
        ...(human
          ? [file("evaluation/handoff.json", JSON.stringify(rubric))]
          : []),
      ],
      rubrics: human ? { "handoff-review": rubric } : {},
    };
  });
  const [first, second, third] = ordered as [
    (typeof ordered)[number],
    (typeof ordered)[number],
    (typeof ordered)[number],
  ];
  const stageInput = ({ task, rubrics, privateFiles }: typeof first) => ({
    task,
    rubrics,
    privateFiles,
  });
  const fixture = [
    file("PROJECT.md", "Keep all engineering artifacts"),
    file("src/current.txt", "update at stage one"),
    file("src/obsolete.txt", "remove at stage one"),
  ];
  const resolved: Omit<ResolvedCase, "digest"> = {
    ...stageInput(first),
    definition: {
      ...entry.definition,
      ...first.definition,
      tags: ["harness-integration"],
      followUps: [second.definition, third.definition],
    },
    followUps: [stageInput(second), stageInput(third)],
    fixture,
    fixtureDigest: CanonicalJson.digest(fixture),
  };
  const source = { ...resolved, digest: CanonicalJson.digest(resolved) };
  return LongitudinalPlan.arrange(
    ExperimentPlan.create({
      schemaVersion: native.schemaVersion,
      ordering: native.ordering,
      experiment: native.experiment,
      datasets: native.datasets,
      skills: native.skills,
      cases: [source],
      profile: {
        ...native.profile,
        id: "offline",
        agent: {
          ...native.profile.agent,
          adapter: "scripted",
          sandbox: "portable-trusted",
          model: null,
          reasoning: null,
        },
        budget: {
          mode: "estimated",
          limit: 600,
          perOperation: 100,
          unit: "tokens",
        },
      },
      trials: native.trials
        .filter(
          ({ case: id, repetition }) =>
            id === source.definition.id &&
            (scenario === "overshoot" || repetition === 1),
        )
        .map(
          (
            { case: subject, variant, skillDigests, routing, repetition },
            ordinal,
          ) => {
            const selected = {
              case: subject,
              variant,
              skillDigests,
              routing,
              repetition,
              caseDigest: source.digest,
            };
            return {
              ...selected,
              ordinal,
              id: trialId.parse(CanonicalJson.digest(selected)),
            };
          },
        ),
    }),
  );
}

class FixtureAgent implements AgentRunner {
  public readonly calls: {
    stage: Stage;
    lineage: string;
    workspace: string;
    skills: number;
  }[] = [];

  public constructor(private readonly scenario: Scenario) {}

  public inspect(): Promise<Environment> {
    return Promise.resolve({
      platform: process.platform,
      arch: process.arch,
      node: process.version,
      harness: "fixture",
      revision: null,
      implementation: "d".repeat(64),
      sandbox: "portable-trusted",
      tools: {},
      adapterVersion: "offline-control",
      fixtureIsolation: "trusted-scripted",
      bundledSkills: "empty",
      requestedModel: null,
      requestedReasoning: null,
    });
  }

  public async run(request: AgentRequest): Promise<AgentResult> {
    const { workspace, skills } = request;
    const stage = stages.find((number) =>
      request.task.startsWith(task(number)),
    )!;
    const lineage =
      stage === 1
        ? skills.length
          ? "cedar"
          : "pine"
        : await readFile(join(workspace.project, "docs/runbook.md"), "utf8");
    expect(await readdir(join(workspace.root, "skills"))).toEqual(
      stage === 1 && skills.length ? ["general-engineering-standards"] : [],
    );
    expect(await readdir(workspace.project)).not.toContain("evaluation");
    expect(request.task.includes(privateInput)).toBe(false);
    for (const future of stages.filter((number) => number > stage))
      expect(request.task.includes(task(future))).toBe(false);
    if (stage > 1) {
      expect(request.task).toBe(task(stage));
      expect(
        await readFile(join(workspace.project, "docs/example.mjs"), "utf8"),
      ).toBe("example-" + lineage);
      expect(
        await readFile(join(workspace.project, "test/retained.mjs"), "utf8"),
      ).toBe("test-" + lineage);
      expect(
        await readFile(join(workspace.project, "src/receipt-1.txt"), "utf8"),
      ).toBe(lineage);
      expect(
        await readFile(join(workspace.project, "src/current.txt"), "utf8"),
      ).toBe("updated-" + lineage);
      await expect(
        readFile(join(workspace.project, "src/obsolete.txt")),
      ).rejects.toMatchObject({ code: "ENOENT" });
      if (stage === 3)
        expect(
          await readFile(join(workspace.project, "src/receipt-2.txt"), "utf8"),
        ).toBe(lineage);
    }
    this.calls.push({
      stage,
      lineage,
      workspace: workspace.root,
      skills: skills.length,
    });
    if (stage === 1) {
      await mkdir(join(workspace.project, "docs"));
      await mkdir(join(workspace.project, "test"));
      await writeFile(join(workspace.project, "docs/runbook.md"), lineage);
      await writeFile(
        join(workspace.project, "docs/example.mjs"),
        "example-" + lineage,
      );
      await writeFile(
        join(workspace.project, "test/retained.mjs"),
        "test-" + lineage,
      );
      await rm(join(workspace.project, "src/obsolete.txt"));
      await writeFile(
        join(workspace.project, "src/current.txt"),
        "updated-" + lineage,
      );
      await writeFile(
        join(workspace.project, "src/private.txt"),
        "regular contributor guidance",
      );
    }
    if (
      !(
        lineage === "pine" &&
        ((this.scenario === "early-failure" && stage === 1) ||
          (this.scenario === "follow-up-failure" && stage === 2))
      ) &&
      !(
        lineage === "cedar" &&
        this.scenario === "treatment-failure" &&
        stage === 1
      )
    ) {
      await writeFile(
        join(workspace.project, "src/receipt-" + stage + ".txt"),
        lineage,
      );
    }
    if (stage === 1 && lineage === "pine" && this.scenario === "withheld")
      await writeFile(join(workspace.project, "docs/diagnostic.txt"), withheld);
    if (stage === 1 && lineage === "pine" && this.scenario === "copied-private")
      await writeFile(
        join(workspace.project, "docs/diagnostic.txt"),
        privateInput,
      );
    if (
      stage === 1 &&
      lineage === "cedar" &&
      this.scenario === "copied-skill"
    ) {
      const copied = skills[0]?.files.find(({ path }) => path === "SKILL.md");
      await writeFile(
        join(workspace.project, "docs/diagnostic.md"),
        "Copied into this otherwise ordinary file:\n" +
          SafeFiles.bytes(copied!).toString("utf8"),
      );
    }
    const blocked =
      lineage === "pine" && stage === 1 && this.scenario === "blocked";
    return {
      adapter: "scripted",
      version: "offline-control",
      session:
        this.scenario === "duplicate-session"
          ? "shared-session"
          : request.workspace.name,
      requestedModel: null,
      effectiveModel: null,
      requestedReasoning: null,
      effectiveReasoning: null,
      status: blocked ? "failed" : "succeeded",
      termination: "fixture",
      exit: blocked ? 70 : 0,
      signal: null,
      stdout: "",
      stderr: "",
      redacted: false,
      traceComplete: true,
      observability: "scripted",
      events: [],
      finalResponse: "Control completed",
      usage: {
        ...ResourceUsage.empty(),
        durationMs: 7,
        inputTokens: this.scenario === "overshoot" ? 350 : 30,
        cachedInputTokens: 10,
        outputTokens: 20,
        toolCalls: 2,
      },
      error: blocked
        ? {
            category: "provider",
            code: "OFFLINE_BLOCKED",
            message: "Synthetic infrastructure failure",
            retryable: false,
          }
        : null,
    };
  }

  public async reconcile(): Promise<void> {}
  public async abandon(): Promise<void> {}
}

function fixtureExecution(agents: FixtureAgent) {
  const redactor = new Redactor([withheld]);
  const grades = new GradingEngine(
    { invoke: () => Promise.reject(new Error("Fixture verifier unavailable")) },
    { assess: () => Promise.reject(new Error("No evaluator model allowed")) },
  );
  const historical = new HistoricalAssessments(grades);
  const coordinator = new Coordinator(
    agents,
    new Workspaces(redactor),
    grades,
    redactor,
  );
  const execution = new LongitudinalExecution(coordinator, historical);
  return { coordinator, historical, execution };
}

for (const [mode, baseline, treatment, attempts] of [
  ["success", "passed", "passed", 6],
  ["early-failure", "engineering-failure", "passed", 4],
  ["treatment-failure", "passed", "engineering-failure", 4],
  ["follow-up-failure", "engineering-failure", "passed", 5],
  ["blocked", "infrastructure-failure", "passed", 4],
  ["grading-error", "grading-error", "grading-error", 4],
  ["withheld", "missing-evidence", "passed", 4],
  ["copied-skill", "passed", "contaminated", 4],
  ["copied-private", "contaminated", "passed", 4],
  ["human", "pending", "pending", 2],
  ["overshoot", "passed", "passed", 6],
  ["duplicate-session", "integrity-rejected", "integrity-rejected", 2],
] as const) {
  it(
    "persists longitudinal workspace handoffs and outcomes for " + mode,
    async () => {
      const directory = await mkdtemp(join(tmpdir(), "eeh-long-test-"));
      try {
        const store = await ArtifactStore.open(join(directory, "store"), true);
        const agents = new FixtureAgent(mode);
        const { execution, historical } = fixtureExecution(agents);
        const controls = { live: false, signal: AbortSignal.timeout(20000) };
        const plan = programme(mode);
        if (mode === "duplicate-session") {
          await expect(
            execution.start(plan, store, controls),
          ).rejects.toMatchObject({
            code: "LONGITUDINAL_SESSION_MISMATCH",
          });
          expect(agents.calls.map(({ stage }) => stage)).toEqual([1, 2]);
          return;
        }
        const result = await execution.start(plan, store, controls);
        expect(
          result.trajectories.map(({ outcome }) => outcome).slice(0, 2),
        ).toEqual([baseline, treatment]);
        expect(result.attemptedStages).toBe(attempts);
        expect(result.pairs[0]?.comparison).toBe(
          mode === "early-failure" || mode === "follow-up-failure"
            ? "win"
            : mode === "treatment-failure"
              ? "loss"
              : mode === "success" || mode === "overshoot"
                ? "tie"
                : "incomplete",
        );
        expect(agents.calls).toHaveLength(attempts);
        expect(
          new Set(agents.calls.map(({ workspace }) => workspace)).size,
        ).toBe(attempts);
        expect(agents.calls.filter(({ skills }) => skills)).toHaveLength(1);
        expect(
          agents.calls.filter(({ stage, skills }) => stage > 1 && skills),
        ).toHaveLength(0);
        expect(result.programmeEffort.uncachedInputTokens).toBe(
          attempts * (mode === "overshoot" ? 340 : 20),
        );
        for (const trajectory of result.trajectories) {
          for (const [index, stage] of trajectory.stages.entries()) {
            if (index && stage.attempted) {
              const previous = trajectory.stages[index - 1]!;
              expect(stage.predecessor).toEqual({
                run: previous.run,
                seal: previous.seal,
                attempt: previous.attempt,
              });
              expect(stage.inputSnapshot).toBe(previous.outputSnapshot);
            }
          }
        }
        const parent = await store.get(result.run);
        expect(await execution.report(store, parent)).toEqual(result);
        if (mode === "overshoot") {
          expect(
            result.trajectories.slice(2).map(({ outcome }) => outcome),
          ).toEqual(["unadmitted", "unadmitted"]);
          expect(result.budget.overshoot).toBe(1620);
        }
        if (mode === "human") {
          const reviewer = new LongitudinalReviews(execution, historical);
          const { review, index } = await reviewer.export(store, parent);
          expect(review.packets).toHaveLength(2);
          expect(JSON.stringify(review)).not.toMatch(
            /baseline|treatment|evidenceDigest|skillDigests|Human assessment pending/,
          );
          const assessments = review.packets.map(({ packet }) => ({
            packet,
            criterion: "handoff-review",
            rubricVersion: 1,
            reviewer: "Offline fixture only",
            verdict: "pass",
            score: 1,
            rationale: "The synthetic control document is present.",
            evidence: ["file/docs/runbook.md"],
            assessed: "2026-12-10T00:00:00Z",
          }));
          const imported = await reviewer.import(
            store,
            parent,
            index,
            assessments,
          );
          const swapped = {
            ...index,
            entries: index.entries.map((entry, position) => ({
              ...index.entries[1 - position]!,
              packet: entry.packet,
            })),
          };
          await expect(
            reviewer.import(store, parent, swapped, assessments),
          ).rejects.toMatchObject({
            code: "REVIEW_INDEX_MISMATCH",
          });
          expect(await execution.report(store, parent)).toEqual(result);
          const resumed = await execution.resume(store, parent, {
            ...controls,
            reviews: new Map(imported.map(({ run, id }) => [run, [id]])),
          });
          expect(resumed.attemptedStages).toBe(6);
          expect(resumed.trajectories.map(({ outcome }) => outcome)).toEqual([
            "passed",
            "passed",
          ]);
          expect(await execution.report(store, parent)).toEqual(resumed);
        } else {
          expect(await execution.resume(store, parent, controls)).toEqual(
            result,
          );
          expect(agents.calls).toHaveLength(attempts);
          const first = result.trajectories[0]?.stages[0]?.run;
          if (first)
            expect(
              (await store.clean(first, false, new Date("2100-01-01")))
                .eligible,
            ).toBe(false);
        }
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
    30000,
  );
}

it.each([
  ["registered", "passed", 6, 6],
  ["started", "infrastructure-failure", 4, 3],
  ["intent-only", "missing-evidence", 3, 3],
] as const)(
  "reconciles an interrupted %s dispatch without repeating a durable start",
  async (checkpoint, outcome, attempts, newCalls) => {
    const directory = await mkdtemp(join(tmpdir(), "eeh-long-recovery-"));
    try {
      const store = await ArtifactStore.open(join(directory, "store"), true);
      const agents = new FixtureAgent("success");
      const { coordinator, execution } = fixtureExecution(agents);
      const options = { live: false, signal: AbortSignal.timeout(20000) };
      const plan = programme("success");
      const { artifacts: parent, manifest } = await coordinator.register(
        plan,
        store,
        options,
      );
      const [first, second] = LongitudinalPlan.pairs(plan.data)[0]!;
      const entry = plan.data.cases[0]!;
      const child = LongitudinalPlan.child(
        plan.data,
        entry,
        first,
        manifest.run,
        1,
        entry.fixture,
        null,
      );
      const run = LongitudinalPlan.childId(manifest.run, first, 1);
      await parent.write("longitudinal/environment.json", manifest.environment);
      await parent.write("longitudinal/admissions/" + first.id + ".json", [
        first.id,
        second.id,
      ]);
      await parent.write("longitudinal/intents/" + run + ".json", {
        run,
        plan: child.data.digest,
      });
      if (checkpoint !== "intent-only") {
        const { artifacts } = await coordinator.register(
          child,
          store,
          { ...options, stageRun: run },
          manifest,
        );
        if (checkpoint === "started")
          await artifacts.write(
            "trials/" +
              child.data.trials[0]!.id +
              "/attempts/00001.started.json",
            {
              workspace: "workspace-before-interruption",
              started: "2026-12-10T00:00:00Z",
            },
          );
      }
      const pending = await execution.report(store, parent);
      expect(pending.trajectories[0]?.outcome).toBe("pending");
      const recovered = await execution.resume(store, parent, options);
      expect(recovered.trajectories.map(({ outcome }) => outcome)).toEqual([
        outcome,
        "passed",
      ]);
      expect(recovered.attemptedStages).toBe(attempts);
      expect(agents.calls).toHaveLength(newCalls);
      expect(await execution.report(store, parent)).toEqual(recovered);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
  30000,
);
