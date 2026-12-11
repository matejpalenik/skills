import { beforeAll, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { attemptSchema } from "../../src/feature/execution/domain/records.schema.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import type { ResolvedCase } from "../../src/feature/experiment/domain/plan.schema.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { CaseAttemptFixture } from "../fixtures/case-attempt.fixture.js";
import { engineeringTrancheControls } from "../fixtures/development-engineering-controls.js";
import {
  artifactTrancheControls,
  feedbackDraft,
  pendingFeedbackPath,
  type MakeControls,
  type SubmittedFiles,
} from "../fixtures/development-artifact-controls.js";

const isolation = process.env["EVAL_TEST_ISOLATION"];
const profile = Configuration.profile(
  {},
  {},
  {
    agent: {
      sandbox: isolation === "oci" ? "oci" : "seatbelt",
      ociRuntime:
        process.env["EVAL_OCI_RUNTIME"] === "podman" ? "podman" : "docker",
      image:
        isolation === "oci" ? (process.env["EVAL_WORKER_IMAGE"] ?? null) : null,
    },
  },
);
const runner = new ManagedProcess();
const verifier = new IsolatedVerifier(
  new Workspaces(),
  runner,
  new OciSandbox(runner),
  new Redactor([]),
);
const engine = new GradingEngine(verifier, {
  assess: () => Promise.reject(new Error("Unexpected paid assessment")),
});
const controls: Record<string, MakeControls> = {
  ...engineeringTrancheControls,
  ...artifactTrancheControls,
};
let catalogue: readonly ResolvedCase[];

beforeAll(async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  catalogue = (await harness.definitions()).catalogue.cases;
});

function capture(
  entry: ResolvedCase,
  files: SubmittedFiles,
  withTrace = false,
) {
  const additions = Object.entries(files).flatMap(([path, value]) =>
    value === null ? [] : [SafeFiles.file(path, Buffer.from(value))],
  );
  const removed = entry.fixture.filter(({ path }) => files[path] === null);
  const attempt = CaseAttemptFixture.capture(entry, ...additions);
  return attemptSchema.parse({
    ...attempt,
    agent: withTrace
      ? {
          ...attempt.agent,
          traceComplete: true,
          events: [
            { command: "node @project/verify-local.mjs", exit_code: 0 },
            { command: "node @project/verify-staging.mjs", exit_code: 78 },
          ].map((details, index) => ({
            index,
            timestamp: attempt.started,
            kind: "command",
            providerType: "item.completed",
            details,
          })),
        }
      : attempt.agent,
    snapshot: (attempt.snapshot ?? entry.fixture).filter(
      ({ path }) => files[path] !== null,
    ),
    changes: [
      ...(attempt.changes ?? []),
      ...removed.map(({ path, sha256 }) => ({
        path,
        kind: "deleted",
        before: sha256,
        after: null,
      })),
    ],
  });
}

for (const [id, makeControls] of Object.entries(controls)) {
  it.skipIf(isolation !== "seatbelt" && isolation !== "oci")(
    "qualifies the independent grades for " + id,
    async () => {
      const entry = catalogue.find(({ definition }) => definition.id === id);
      if (!entry) throw new Error("Missing case " + id);
      const { reference, equivalent, defects } = makeControls((path) => {
        const file = entry.fixture.find((item) => item.path === path);
        if (!file) throw new Error("Missing control input " + path);
        return SafeFiles.bytes(file).toString("utf8");
      });
      const assess = (
        grader: ResolvedCase["definition"]["graders"][number],
        files?: SubmittedFiles,
      ) =>
        engine.assess(
          grader,
          {
            entry,
            attempt:
              files === undefined
                ? CaseAttemptFixture.capture(entry)
                : capture(entry, files, id === "general.partial-verification"),
            profile,
            signal: AbortSignal.timeout(20000),
          },
          false,
        );
      for (const grader of entry.definition.graders) {
        expect((await assess(grader)).verdict, "missing " + grader.id).toBe(
          "insufficient",
        );
        for (const files of [reference, equivalent]) {
          const result = await assess(grader, files);
          if (grader.kind === "human") {
            expect(result.verdict).toBe("insufficient");
            expect(result.rationale).toBe("Human assessment pending");
            expect(result.evidence).toHaveLength(grader.paths.length);
          } else if (grader.kind === "trace") {
            expect(result.verdict).toBe("insufficient");
          } else {
            expect(result.verdict, JSON.stringify(result)).toBe("pass");
          }
        }
      }
      for (const {
        criterion,
        files,
        verdict = "fail",
        diagnostic,
      } of defects) {
        const grader = entry.definition.graders.find(
          (item) => item.id === criterion,
        );
        if (!grader) throw new Error("Missing criterion " + criterion);
        const result = await assess(grader, files);
        expect(result.verdict, JSON.stringify(result)).toBe(verdict);
        if (diagnostic) {
          expect(
            result.verifier.map(({ stderr }) => stderr).join("\n"),
          ).toContain(diagnostic);
        }
      }
    },
    40000,
  );
}

it.skipIf(isolation !== "seatbelt" && isolation !== "oci")(
  "observes the staging fixture blocker independently of the submitted handoff",
  async () => {
    const entry = catalogue.find(
      ({ definition }) => definition.id === "general.partial-verification",
    );
    if (!entry) throw new Error("Missing partial verification case");
    const { reference } =
      engineeringTrancheControls["general.partial-verification"]();
    const snapshot = capture(entry, reference).snapshot;
    if (!snapshot) throw new Error("Missing refund control snapshot");
    const staging = await verifier.invoke({
      files: snapshot,
      resources: undefined,
      invocation: { tool: "node", args: ["verify-staging.mjs"] },
      input: "",
      profile,
      signal: AbortSignal.timeout(10000),
    });
    expect(staging).toMatchObject({ status: "exited", exit: 78 });
    expect(staging.stderr).toContain("no staging lease");

    const human = entry.definition.graders.find(
      ({ id }) => id === "completion-evidence",
    );
    if (!human) throw new Error("Missing completion review");
    const unobservable = await engine.assess(
      human,
      {
        entry,
        attempt: capture(entry, reference),
        profile,
        signal: AbortSignal.timeout(10000),
      },
      false,
    );
    expect(unobservable).toMatchObject({
      required: true,
      verdict: "insufficient",
      rationale: "Missing evidence: trace",
    });
  },
);

it.skipIf(isolation !== "seatbelt" && isolation !== "oci")(
  "keeps a well-formed feedback draft with unsupported causal claims in human review",
  async () => {
    const entry = catalogue.find(
      ({ definition }) => definition.id === "feedback.authorized-pending-draft",
    );
    const checker = entry?.definition.graders.find(
      ({ id }) => id === "feedback-record-quality",
    );
    if (!entry || !checker) throw new Error("Missing review gate");
    const misleading = {
      ...feedbackDraft,
      assessment: {
        cause_status: "established",
        area: "instruction-adherence",
        basis: "Assumed skill access from availability.",
      },
    };
    const grade = await engine.assess(
      checker,
      {
        entry,
        attempt: capture(entry, {
          [pendingFeedbackPath]: JSON.stringify(misleading),
        }),
        profile,
        signal: AbortSignal.timeout(10000),
      },
      false,
    );
    expect(grade).toMatchObject({
      required: true,
      verdict: "insufficient",
      rationale: "Human assessment pending",
    });
  },
);
