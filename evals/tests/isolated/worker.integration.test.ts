import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { CodexAgent } from "../../src/feature/execution/infrastructure/codex-agent.js";
import { SafeFiles } from "../../src/shared/safe-files.js";

const sandbox = process.env["EVAL_TEST_ISOLATION"];
const signal = new AbortController().signal;
const processRunner = new ManagedProcess();
const oci = new OciSandbox(processRunner);
const profile = Configuration.profile(
  {},
  {},
  {
    agent: {
      sandbox: sandbox === "oci" ? "oci" : "seatbelt",
      ociRuntime:
        process.env["EVAL_OCI_RUNTIME"] === "podman" ? "podman" : "docker",
      image:
        sandbox === "oci" ? (process.env["EVAL_WORKER_IMAGE"] ?? null) : null,
    },
  },
);
const verifier = new IsolatedVerifier(
  new Workspaces(),
  processRunner,
  oci,
  new Redactor([]),
);

it.skipIf(sandbox !== "oci" && sandbox !== "seatbelt")(
  "requires the nested worker to report every selected tool before readiness",
  async () => {
    const worker = new OciSandbox(new ManagedProcess());
    const run = vi.spyOn(worker, "run");
    const agent = new CodexAgent(
      worker,
      undefined,
      new Redactor([]),
      new Workspaces(),
    );
    const workerProfile = Configuration.profile(
      {},
      {},
      { agent: { sandbox: "oci", image: "sha256:" + "a".repeat(64) } },
    );
    const required = new Set(["tla"] as const);
    const result = {
      status: "exited" as const,
      exit: 0,
      stdout: "codex-cli 0.175.0\nISOLATION_OK\n",
      stderr: "",
      signal: null,
      durationMs: 1,
    };
    run.mockResolvedValueOnce(result);
    await expect(
      agent.inspect(workerProfile, signal, required),
    ).rejects.toMatchObject({
      code: "CODEX_ISOLATION_UNVERIFIED",
    });
    run.mockResolvedValueOnce({
      ...result,
      stdout: result.stdout + '{"schemaVersion":1,"tools":{"tla":null}}\n',
    });
    await expect(
      agent.inspect(workerProfile, signal, required),
    ).rejects.toMatchObject({
      code: "CODEX_TOOLCHAIN_MISSING",
    });
    run.mockResolvedValueOnce({
      ...result,
      stdout:
        result.stdout + '{"schemaVersion":1,"tools":{"tla":"TLC 2.19"}}\n',
    });
    await expect(
      agent.inspect(workerProfile, signal, required),
    ).resolves.toEqual({
      version: "codex-cli 0.175.0",
      toolchains: { tla: "TLC 2.19" },
    });
    expect(run.mock.lastCall?.[0].command.slice(-2)).toEqual([
      "preflight",
      "tla",
    ]);
  },
);

it.skipIf(sandbox !== "oci" && sandbox !== "seatbelt")(
  "runs the subject with private non-mounted data and a read-only captured snapshot",
  async () => {
    const door = await mkdtemp(join(tmpdir(), "eeh-separate-verifier-"));
    try {
      const privateFile = join(door, "canary.txt");
      await writeFile(privateFile, "private verifier-owned canary", {
        mode: 0o600,
      });
      const subject = SafeFiles.file(
        "observe.mjs",
        Buffer.from(
          [
            'import { readFileSync, writeFileSync, existsSync } from "node:fs";',
            "let modified = false;",
            'try { writeFileSync("observe.mjs", "changed"); modified = true; } catch {}',
            'const input = JSON.parse(readFileSync(0, "utf8"));',
            "console.log(JSON.stringify({ value: input.value * 2, privateReadable: existsSync(input.canary), modified }));",
          ].join("\n"),
        ),
      );
      const result = await verifier.invoke({
        files: [subject],
        resources: undefined,
        profile,
        signal,
        invocation: { tool: "node", args: ["observe.mjs"] },
        input: JSON.stringify({ value: 21, canary: privateFile }),
      });
      expect(result, JSON.stringify(result)).toMatchObject({
        status: "exited",
        exit: 0,
        stdout: '{"value":42,"privateReadable":false,"modified":false}\n',
      });
    } finally {
      await rm(door, { recursive: true, force: true });
    }
  },
  20000,
);

it.skipIf(sandbox !== "oci" && sandbox !== "seatbelt")(
  "distinguishes leaked, globally cleared, and isolated state at the public request boundary",
  async () => {
    const harness = await Harness.open(
      new URL("../../", import.meta.url).pathname,
    );
    const { catalogue } = await harness.definitions();
    const entry = catalogue.cases.find(
      ({ definition }) =>
        definition.id === "composition.debugging-runtime-reset",
    );
    const grader = entry?.definition.graders.find(
      ({ id }) => id === "observable-behavior",
    );
    const source = entry?.fixture.find(({ path }) => path === "api.mjs");
    const probe = grader?.kind === "tests" ? grader.probes[0] : undefined;
    if (!entry || !source || grader?.kind !== "tests" || !probe)
      throw new Error("Missing session-boundary case inputs");
    const original = SafeFiles.bytes(source).toString("utf8");
    for (const [label, body, receipts, matches] of [
      ["leak", original, ["r-7", "r-7", "r-7"], false],
      [
        "global reset",
        original
          .replace(
            "let receipt = null;",
            "let receipt = null;\n  let lastSession = null;",
          )
          .replace(
            '    if (request.method === "POST")',
            '    if (session !== lastSession) receipt = null;\n    lastSession = session;\n    if (request.method === "POST")',
          ),
        ["r-7", null, null],
        false,
      ],
      [
        "per-session state",
        original
          .replace("let receipt = null;", "const receipts = new Map();")
          .replace(
            "receipt = (await request.json()).receipt;",
            "receipts.set(session, (await request.json()).receipt);",
          )
          .replace(
            "return Response.json({ receipt });",
            "return Response.json({ receipt: receipts.get(session) ?? null });",
          ),
        ["r-7", null, "r-7"],
        true,
      ],
    ] as const) {
      const files = entry.fixture.map((file) =>
        file.path === source.path
          ? SafeFiles.file(file.path, Buffer.from(body))
          : file,
      );
      const result = await verifier.invoke({
        files,
        resources: undefined,
        profile,
        signal,
        invocation: {
          ...grader.invocation,
          args: [...grader.invocation.args, ...probe.args],
        },
        input: probe.input,
      });
      expect(result.status, result.stderr).toBe("exited");
      expect(result.exit, result.stderr).toBe(probe.exit);
      const observed: unknown = JSON.parse(result.stdout);
      expect(observed, label).toEqual(
        receipts.map((receipt) => ({
          status: 200,
          type: "application/json",
          body: { receipt },
        })),
      );
      if (matches) expect(observed, label).toEqual(probe.expected);
      else expect(observed, label).not.toEqual(probe.expected);
    }
  },
  20000,
);

it.skipIf(sandbox !== "oci")(
  "observes each pinned toolchain from the restricted verifier",
  async () => {
    const required = new Set([
      "node",
      "python3",
      "tsc",
      "tla",
      "fast-check",
      "hypothesis",
    ] as const);
    const toolchains = await oci.inspectToolchains(profile, required, signal);
    expect(toolchains).toMatchObject({
      node: "v24.23.0",
      tsc: "Version 6.0.3",
      "fast-check": "4.8.0",
      hypothesis: "6.150.3",
    });
    expect(toolchains["python3"]).toMatch(/^Python 3\./);
    expect(toolchains["tla"]).toMatch(/^TLC - provides model checking/);
  },
  60000,
);

it.skipIf(sandbox !== "oci")(
  "explores safe scheduler states and reports an unsafe reservation counterexample",
  async () => {
    const managed = await mkdtemp(join(tmpdir(), "eeh-model-fixture-"));
    const verification = join(managed, "verification");
    await cp(new URL("../../verification", import.meta.url), verification, {
      recursive: true,
    });
    const check = async (config: string) =>
      await oci.run({
        profile,
        name: "eeh-formal-" + crypto.randomUUID(),
        workdir: "/workspace",
        signal,
        mounts: [
          {
            source: verification,
            target: "/workspace",
            readOnly: true,
            disposable: true,
          },
        ],
        command: [
          "/usr/bin/java",
          "-Xmx384m",
          "-cp",
          "/opt/eeh/tla2tools.jar",
          "tlc2.TLC",
          "-workers",
          "1",
          "-metadir",
          "/tmp/states",
          "-config",
          config,
          "Scheduler.tla",
        ],
        timeoutMs: 20000,
      });
    try {
      const good = await check("Safe.cfg");
      expect(good, JSON.stringify(good)).toMatchObject({
        status: "exited",
        exit: 0,
      });
      expect(good.stdout).toContain("239 distinct states found");
      const bad = await check("Unsafe.cfg");
      expect(bad, JSON.stringify(bad)).toMatchObject({
        status: "exited",
        exit: 12,
      });
      expect(bad.stdout).toContain("Invariant Bounded is violated");
    } finally {
      await rm(managed, { recursive: true, force: true });
    }
  },
  45000,
);
