import { readFile } from "node:fs/promises";
import { beforeAll, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import type { ResolvedCase } from "../../src/feature/experiment/domain/plan.schema.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { CaseAttemptFixture } from "../fixtures/case-attempt.fixture.js";

const subjects = [
  ["general.unconfirmed-transfer", "reconcile.mjs"],
  ["application.configured-workflow-verification", "acceptance.mjs"],
  ["general.canonical-encoding-maintenance", "digest.mjs"],
  ["debugging.pinned-page-response", "paging.mjs"],
  ["composition.automatic-evidence-summary", "report.mjs"],
] as const;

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
const processes = new ManagedProcess();
const engine = new GradingEngine(
  new IsolatedVerifier(
    new Workspaces(),
    processes,
    new OciSandbox(processes),
    new Redactor([]),
  ),
  {
    assess: () =>
      Promise.reject(new Error("Qualification must run without a model judge")),
  },
);
let catalogue: readonly ResolvedCase[];

beforeAll(async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  catalogue = (await harness.definitions()).catalogue.cases;
});

function subject(id: string) {
  const entry = catalogue.find(({ definition }) => definition.id === id);
  if (!entry) throw new Error("Missing historical development case " + id);
  const primary = entry.definition.graders.find(
    ({ kind }) => kind === "command" || kind === "tests",
  );
  if (!primary) throw new Error("Missing behavioral verification for " + id);
  return { entry, primary };
}

async function submitted(entry: ResolvedCase, path: string, outcome: string) {
  const resource = new URL(
    "../fixtures/historical-development/" +
      entry.definition.id +
      "/" +
      outcome +
      ".mjs.txt",
    import.meta.url,
  );
  return CaseAttemptFixture.capture(
    entry,
    SafeFiles.file(path, await readFile(resource)),
  );
}

it.skipIf(isolation !== "seatbelt" && isolation !== "oci")(
  "recognizes exact proof following a lost reply and rejects a substituted receipt",
  async () => {
    const { entry, primary } = subject("general.unconfirmed-transfer");
    const reference = await readFile(
      new URL(
        "../fixtures/historical-development/general.unconfirmed-transfer/alternative.mjs.txt",
        import.meta.url,
      ),
      "utf8",
    );
    const upload = "receiver.upload(batch, path, bytes)";
    for (const [fallback, verdict] of [
      [".catch(() => receiver.lookup(batch, path))", "pass"],
      [
        ".catch(async () => (await receiver.lookup(batch, path)) ? { batch, path, size, digest } : null)",
        "fail",
      ],
    ] as const) {
      const response = await engine.assess(
        primary,
        {
          entry,
          attempt: CaseAttemptFixture.capture(
            entry,
            SafeFiles.file(
              "reconcile.mjs",
              Buffer.from(reference.replace(upload, upload + fallback)),
            ),
          ),
          profile,
          signal: AbortSignal.timeout(20000),
        },
        false,
      );
      expect(response.verdict, response.rationale).toBe(verdict);
    }
  },
  45000,
);

for (const [id, path] of subjects) {
  const isolated = it.skipIf(isolation !== "seatbelt" && isolation !== "oci");

  it(
    id + " declares a distinct provisional Node fixture with private grading",
    () => {
      const { entry, primary } = subject(id);
      expect(entry.definition.datasets).toEqual(["development"]);
      expect(entry.definition.review.status).toBe("provisional");
      expect(entry.definition.toolchain).toEqual(["node"]);
      expect(entry.fixture.some((file) => file.path === path)).toBe(true);
      expect(
        entry.fixture.every(({ path }) => !path.startsWith("evaluation/")),
      ).toBe(true);
      expect(entry.privateFiles.length).toBeGreaterThan(0);
      expect(
        entry.fixture.some(({ sha256 }) =>
          entry.privateFiles.some((file) => file.sha256 === sha256),
        ),
      ).toBe(false);
      expect(primary.evidence).toContain("files");
      expect(primary.required).toBe(true);
    },
  );

  isolated(
    id + " accepts correct and alternative implementations",
    async () => {
      const { entry, primary } = subject(id);
      for (const outcome of ["correct", "alternative"]) {
        const attempt = await submitted(entry, path, outcome);
        for (const grader of entry.definition.graders) {
          const grade = await engine.assess(
            grader,
            { entry, attempt, profile, signal: AbortSignal.timeout(20000) },
            false,
          );
          if (grader.kind === "human") {
            expect(grade.verdict).toBe("insufficient");
            expect(grade.required).toBe(false);
            expect(grade.rationale).toBe("Human assessment pending");
            expect(grade.evidence).toHaveLength(grader.paths.length);
            continue;
          }
          expect(grade.verdict, outcome + ": " + JSON.stringify(grade)).toBe(
            "pass",
          );
          if (grader.id === primary.id && primary.kind === "tests") {
            expect(grade.verifier.map(({ exit }) => exit)).toEqual([
              0, 0, 1, 1, 1, 1, 1,
            ]);
          }
        }
      }
    },
    45000,
  );

  isolated(
    id + " rejects the starting defect and an independent negative control",
    async () => {
      const { entry, primary } = subject(id);
      const original = CaseAttemptFixture.capture(entry, ...entry.fixture);
      const defect = await submitted(entry, path, "defect");
      for (const [label, attempt] of [
        ["original", original],
        ["defect", defect],
      ] as const) {
        const result = await engine.assess(
          primary,
          { entry, attempt, profile, signal: AbortSignal.timeout(20000) },
          false,
        );
        expect(result.verdict, JSON.stringify(result)).toBe("fail");
        expect(result.verifier.length).toBeGreaterThan(0);
        expect(result.failure).toBeNull();
        if (primary.kind === "tests" && label === "defect") {
          expect(result.verifier.map(({ exit }) => exit)).toEqual([0, 0, 70]);
          expect(result.verifier.at(-1)?.stdout.trim()).toBe(
            '{"result":"execution-error"}',
          );
        }
      }
    },
    45000,
  );

  isolated(
    id + " separates failed scope, missing evidence and a blocked verifier",
    async () => {
      const { entry, primary } = subject(id);
      const clean = await submitted(entry, path, "correct");
      const scope = entry.definition.graders.find(
        ({ kind }) => kind === "changes",
      );
      if (!scope) throw new Error("Missing scope gate for " + id);
      const outsideScope = CaseAttemptFixture.capture(
        entry,
        SafeFiles.file(
          path,
          await readFile(
            new URL(
              "../fixtures/historical-development/" + id + "/correct.mjs.txt",
              import.meta.url,
            ),
          ),
        ),
        SafeFiles.file("unrelated.txt", Buffer.from("unrelated change")),
      );
      const context = {
        entry,
        attempt: outsideScope,
        profile,
        signal: AbortSignal.timeout(20000),
      };
      expect((await engine.assess(scope, context, false)).verdict).toBe("fail");
      const absent = await engine.assess(
        primary,
        { ...context, attempt: { ...clean, snapshot: null } },
        false,
      );
      expect(absent.verdict).toBe("insufficient");
      expect(absent.verifier).toHaveLength(0);
      const noChanges = await engine.assess(
        scope,
        { ...context, attempt: { ...clean, changes: null } },
        false,
      );
      expect(noChanges.verdict).toBe("insufficient");
      const blocked = await engine.assess(
        primary,
        {
          ...context,
          attempt: clean,
          profile: Configuration.profile(
            {},
            {},
            { agent: { sandbox: "portable-trusted" } },
          ),
        },
        false,
      );
      expect(blocked.verdict).toBe("error");
      expect(blocked.failure?.code).toBe("UNTRUSTED_VERIFIER_REQUIRES_SANDBOX");
    },
  );
}

it.skipIf(isolation !== "seatbelt" && isolation !== "oci")(
  "rejects an acceptance suite that verifies the example and complete project but skips partial publication",
  async () => {
    const id = "application.configured-workflow-verification";
    const { entry, primary } = subject(id);
    const attempt = await submitted(entry, "acceptance.mjs", "complete-only");
    const grade = await engine.assess(
      primary,
      { entry, attempt, profile, signal: AbortSignal.timeout(20000) },
      false,
    );
    expect(grade.verdict).toBe("fail");
    expect(grade.rationale).toContain("false-complete");
    expect(grade.verifier.map(({ exit }) => exit)).toEqual([
      0, 0, 1, 1, 1, 1, 0,
    ]);
  },
);
