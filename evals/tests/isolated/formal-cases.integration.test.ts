import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import {
  applyModelChanges,
  formalCaseControls,
} from "./formal-case-controls.js";

for (const control of formalCaseControls) {
  it.skipIf(process.env["EVAL_TEST_ISOLATION"] !== "oci")(
    `checks correct, defective, and alternative transitions for ${control.id}`,
    async () => {
      const harness = await Harness.open(
        new URL("../../", import.meta.url).pathname,
      );
      const { catalogue } = await harness.definitions();
      const entry = catalogue.cases.find(
        ({ definition }) => definition.id === control.id,
      );
      const grader = entry?.definition.graders.find(
        ({ id }) => id === "tlc-observation",
      );
      const model = entry?.fixture.find(({ path }) => path === control.model);
      if (!entry || !model || grader?.kind !== "command")
        throw new Error(
          "Missing frozen formal grader inputs for " + control.id,
        );
      const resources = entry.privateFiles.find(
        ({ path }) => path === grader.resources,
      );
      if (!resources)
        throw new Error("Missing private formal grader for " + control.id);

      const runner = new ManagedProcess();
      const verifier = new IsolatedVerifier(
        new Workspaces(),
        runner,
        new OciSandbox(runner),
        new Redactor([]),
      );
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
      const original = SafeFiles.bytes(model).toString("utf8");
      const repaired = applyModelChanges(original, control.repair);
      for (const [label, body, expectedPass, diagnostic] of [
        ["supplied defect", original, false],
        ["repair", repaired, true],
        [
          "transition defect",
          applyModelChanges(repaired, control.defect),
          false,
        ],
        [
          "valid alternative",
          applyModelChanges(repaired, control.alternate),
          true,
        ],
        ...control.additionalDefects.map(
          ({ label, changes, diagnostic }) =>
            [
              label,
              applyModelChanges(repaired, changes),
              false,
              diagnostic,
            ] as const,
        ),
      ] as const) {
        const files = entry.fixture.map((file) => {
          if (file.path === control.model)
            return SafeFiles.file(file.path, Buffer.from(body));
          if (
            label === "transition defect" &&
            /Oracle\.(cfg|tla)$/.test(file.path)
          )
            return SafeFiles.file(
              file.path,
              Buffer.from("Modified public example"),
            );
          return file;
        });
        const observed = await verifier.invoke({
          profile,
          signal: AbortSignal.timeout(20000),
          files,
          resources,
          invocation: grader.invocation,
          input: grader.input ?? "",
        });
        expect(observed.status, label).toBe("exited");
        if (expectedPass) {
          expect(observed.exit, observed.stderr).toBe(0);
          expect(observed.stdout.trim(), label).toBe(grader.stdout);
          expect(observed.stderr, label).toMatch(
            /TLC safety: [0-9,]+ distinct states found\./,
          );
          if (control.id === "formal.claim-race")
            expect(observed.stderr, label).toContain(
              "Original model violated UniqueOwner.",
            );
        } else {
          expect(observed.exit, observed.stderr).toBe(1);
          if (diagnostic) {
            expect(observed.stderr, label).toContain(diagnostic);
          } else expect(observed.stderr, label).toMatch(/violated/i);
          if (label === "transition defect")
            expect(observed.stderr).toContain(control.property);
        }
      }
    },
    90000,
  );
}
