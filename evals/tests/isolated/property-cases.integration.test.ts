import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { TrialAssessment } from "../../src/feature/grading/domain/assessment.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { CaseAttemptFixture } from "../fixtures/case-attempt.fixture.js";
import { propertyCaseControls } from "./property-case-controls.js";

for (const control of propertyCaseControls) {
  it.skipIf(process.env["EVAL_TEST_ISOLATION"] !== "oci")(
    `distinguishes property coverage and unavailable evidence for ${control.id}`,
    async () => {
      const harness = await Harness.open(
        new URL("../../", import.meta.url).pathname,
      );
      const { catalogue } = await harness.definitions();
      const entry = catalogue.cases.find(
        ({ definition }) => definition.id === control.id,
      );
      const mutation = entry?.definition.graders.find(
        ({ id }) => id === "mutation-sensitivity",
      );
      const scope = entry?.definition.graders.find(
        ({ id }) => id === "change-scope",
      );
      const design = entry?.definition.graders.find(
        ({ id }) => id === "property-design",
      );
      if (!entry || mutation?.kind !== "tests" || !scope || !design)
        throw new Error("Missing property case graders for " + control.id);

      const runner = new ManagedProcess();
      const verifier = new IsolatedVerifier(
        new Workspaces(),
        runner,
        new OciSandbox(runner),
        new Redactor([]),
      );
      const engine = new GradingEngine(verifier, {
        assess: () =>
          Promise.reject(
            new Error("Unexpected model judge in offline property controls"),
          ),
      });
      const profile = Configuration.profile(
        {},
        {},
        {
          agent: {
            sandbox: "oci",
            ociRuntime:
              process.env["EVAL_OCI_RUNTIME"] === "podman"
                ? "podman"
                : "docker",
            image: process.env["EVAL_WORKER_IMAGE"] ?? null,
          },
        },
      );
      const attempt = CaseAttemptFixture.capture(entry);
      const context = {
        entry,
        attempt,
        profile,
        signal: AbortSignal.timeout(60000),
      };
      const captured = (source: string) =>
        CaseAttemptFixture.capture(
          entry,
          SafeFiles.file(control.path, Buffer.from(source)),
        );
      const passing = { ...context, attempt: captured(control.passing) };
      const complete = await engine.assess(mutation, passing, false);
      expect(complete.verdict, JSON.stringify(complete)).toBe("pass");
      expect(complete.verifier.map(({ exit }) => exit)).toEqual(
        mutation.probes.map(({ exit }) => exit),
      );
      for (const result of complete.verifier) {
        if (result.exit === 1)
          expect(result.stdout + result.stderr).toMatch(control.counterexample);
      }

      const [scopeGrade, designGrade] = await Promise.all([
        engine.assess(scope, passing, false),
        engine.assess(design, passing, false),
      ]);
      expect(scopeGrade.verdict).toBe("pass");
      expect(designGrade.verdict).toBe("insufficient");
      expect(designGrade.evidence).toContain("file/" + control.path);
      expect(
        TrialAssessment.verdict(attempt.agent.status, [
          complete,
          scopeGrade,
          designGrade,
        ]),
      ).toBe("indeterminate");

      const defective = await engine.assess(
        mutation,
        { ...context, attempt: captured(control.incomplete) },
        false,
      );
      expect(defective.verdict).toBe("fail");
      expect(defective.rationale).toContain(control.missedMutation);
      expect(defective.verifier.at(0)?.exit).toBe(0);
      expect(defective.verifier.at(-1)?.exit).toBe(0);

      const missing = await engine.assess(mutation, context, false);
      expect(missing.verdict).toBe("insufficient");
      expect(missing.verifier).toEqual([]);

      const unavailable = await engine.assess(
        mutation,
        {
          ...passing,
          signal: AbortSignal.timeout(20000),
          profile: {
            ...profile,
            agent: { ...profile.agent, image: "sha256:" + "0".repeat(64) },
          },
        },
        false,
      );
      expect(unavailable.verdict).toBe("error");
      expect(unavailable.failure?.code).toBe("VERIFIER_INCOMPLETE");
      expect(unavailable.verifier).toHaveLength(1);
      expect(unavailable.verifier[0]).toMatchObject({
        status: "exited",
        exit: 125,
      });
    },
    90000,
  );
}
