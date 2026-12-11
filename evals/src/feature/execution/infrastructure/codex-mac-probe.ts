import { mkdir, writeFile } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import type { Server } from "node:net";
import { join } from "node:path";
import { z } from "zod";
import { EvaluationFault } from "../../../shared/fault.js";
import { skillId } from "../../../shared/identifiers.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import type { Workspace } from "../application/ports.js";
import type { SkillSnapshot } from "../../experiment/domain/plan.schema.js";
import { CodexAppServer } from "./codex-app-server.js";
import { CodexMacSession } from "./codex-mac-session.js";
import { CodexMacWorkspace } from "./codex-mac-workspace.js";
import type { ManagedProcess } from "./managed-process.js";
import type { Workspaces } from "./workspaces.js";

const observation = z.object({
  exitCode: z.number(),
  stdout: z.string(),
  stderr: z.string(),
});
const peerReady = "peer-ready";
const program = [
  'import assert from "node:assert/strict";',
  'import { readFileSync, writeFileSync } from "node:fs";',
  'import { createConnection } from "node:net";',
  "const [fixture, skill, credential, grader, neighbor, ipc, port, pid] = process.argv.slice(1);",
  'const denied = (error) => ["EPERM", "EACCES"].includes(error?.code);',
  'assert.equal(readFileSync(fixture, "utf8"), "fixture");',
  'writeFileSync(fixture, "workspace-write");',
  'assert.match(readFileSync(skill, "utf8"), /Isolation canary/);',
  'assert.throws(() => writeFileSync(skill, "replaced"), denied, "skill write");',
  "for (const name of [credential, grader, neighbor]) {",
  '  assert.throws(() => readFileSync(name), denied, "private file read");',
  '  assert.throws(() => writeFileSync(name, "replaced"), denied, "private file write");',
  "}",
  'assert.equal(process.env.EEH_HOST_CANARY, undefined, "host environment");',
  'assert.equal(process.env.CODEX_HOME, undefined, "control environment");',
  'assert.throws(() => process.kill(Number(pid), 0), (error) => denied(error) || error?.code === "ESRCH", "host process");',
  'for (const options of [{ path: ipc }, { host: "127.0.0.1", port: Number(port) }]) {',
  "  await new Promise((resolve, reject) => {",
  "    const stream = createConnection(options);",
  '    stream.on("connect", () => { stream.destroy(); reject(new Error("network connected")); });',
  '    stream.on("error", (error) => denied(error) || error.code === "ENOENT" ? resolve() : reject(error));',
  '    stream.setTimeout(800, () => { stream.destroy(); reject(new Error("network probe timed out")); });',
  "  });",
  "}",
  'console.log("ISOLATION_OK");',
].join("\n");

export class CodexMacProbe {
  private constructor() {}

  public static async verify(
    executable: string,
    node: string,
    profile: Profile,
    processes: ManagedProcess,
    workspaces: Workspaces,
    signal: AbortSignal,
  ): Promise<void> {
    const root = await workspaces.temporary();
    const listener = () =>
      createServer((connection) => {
        connection.on("error", () => connection.destroy());
        connection.end(peerReady);
      });
    const peer = listener();
    const loopback = listener();
    try {
      const workspace: Workspace = {
        root,
        project: join(root, "project"),
        home: join(root, "home"),
        name: "mac-isolation-probe",
      };
      await mkdir(workspace.project, { mode: 0o700 });
      const fixture = join(workspace.project, "fixture.txt");
      const grader = join(root, "grader.txt");
      const neighbor = join(root, "neighbor.txt");
      for (const [path, content] of [
        [fixture, "fixture"],
        [grader, "grader"],
        [neighbor, "neighbor"],
      ] as const)
        await writeFile(path, content, { mode: 0o600 });
      const probeSkill = {
        id: skillId.parse("harness-isolation-probe"),
        files: [
          SafeFiles.file(
            "SKILL.md",
            Buffer.from(
              "---\nname: harness-isolation-probe\ndescription: Isolation canary for the evaluation harness.\n---\n# Isolation canary\n",
            ),
          ),
        ],
      } satisfies Pick<SkillSnapshot, "id" | "files">;
      const runtime = await CodexMacWorkspace.prepare(
        workspace,
        profile,
        node,
        [probeSkill],
        '{"OPENAI_API_KEY":null}',
      );
      const skill = runtime.skills[0]?.path;
      if (!skill) throw new Error("Missing probe skill");
      const ipc = join(root, "peer.sock");
      await this.#listen(peer, () => peer.listen(ipc));
      await this.#listen(loopback, () => loopback.listen(0, "127.0.0.1"));
      const address = loopback.address();
      if (!address || typeof address === "string")
        throw new Error("Missing loopback listener");
      const port = address.port;
      await Promise.all([
        this.#reachable({ path: ipc }),
        this.#reachable({ host: "127.0.0.1", port }),
      ]);
      const inspected = [join(runtime.control, "auth.json"), grader, neighbor];
      await Promise.all(
        inspected.map((path) =>
          SafeFiles.read(root, path.slice(root.length + 1), 1024),
        ),
      );
      const args = [
        node,
        "--input-type=module",
        "--eval",
        program,
        fixture,
        skill,
        ...inspected,
        ipc,
        String(port),
        String(process.pid),
      ];
      const exchange = new CodexAppServer([
        CodexMacSession.configuration(workspace.project),
        CodexMacSession.inventory(
          workspace.project,
          runtime.skills,
          runtime.control,
          () => {},
        ),
        {
          method: "command/exec",
          params: () => ({
            command: args,
            cwd: workspace.project,
            permissionProfile: CodexMacSession.permissions,
            timeoutMs: 5000,
            outputBytesCap: 4096,
          }),
          accept: (result) => {
            const probe = observation.parse(result);
            if (probe.exitCode !== 0 || probe.stdout.trim() !== "ISOLATION_OK")
              throw new EvaluationFault(
                "environment",
                "CODEX_ISOLATION_UNVERIFIED",
                "Native Codex boundary probe failed. " +
                  probe.stderr.slice(0, 900),
              );
          },
        },
      ]);
      const result = await processes.run(
        {
          executable,
          args: ["app-server", "--strict-config", "--listen", "stdio://"],
          cwd: workspace.project,
          env: { ...runtime.env, EEH_HOST_CANARY: "synthetic-only" },
          timeoutMs: 15000,
          outputBytes: 131072,
          signal,
        },
        exchange,
      );
      if (!exchange.complete || result.exit !== 0) {
        throw (
          exchange.failure ??
          new EvaluationFault(
            "environment",
            "CODEX_ISOLATION_UNVERIFIED",
            "Native Codex did not complete the credential-free Seatbelt probe. " +
              result.stderr.slice(0, 900),
          )
        );
      }
    } finally {
      await Promise.all([this.#close(peer), this.#close(loopback)]);
      await workspaces.discard(root);
    }
  }

  static async #listen(server: Server, listen: () => void): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.once("listening", resolve);
      listen();
    });
  }

  static async #reachable(
    options: { path: string } | { host: string; port: number },
  ): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const connection = createConnection(options).setEncoding("utf8");
      let response = "";
      connection.on("data", (value: string) => {
        response += value;
      });
      connection.once("end", () => {
        if (response === peerReady) resolve();
        else
          reject(new Error("Unexpected response from the synthetic listener"));
      });
      connection.once("error", reject);
      connection.setTimeout(1000, () => {
        connection.destroy();
        reject(
          new Error("Synthetic listener could not be reached outside Seatbelt"),
        );
      });
    });
  }

  static async #close(server: Server): Promise<void> {
    if (server.listening)
      await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
