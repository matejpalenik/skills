import { mkdir, realpath } from "node:fs/promises";
import { dirname, join } from "node:path";
import { EvaluationFault } from "../../../shared/fault.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import type { Redactor } from "../../evidence/infrastructure/redactor.js";
import {
  ManagedProcess,
  type ProcessResult,
} from "../../execution/infrastructure/managed-process.js";
import type { OciSandbox } from "../../execution/infrastructure/oci-sandbox.js";
import type { Workspaces } from "../../execution/infrastructure/workspaces.js";
import type {
  CommandVerifier,
  VerificationObservation,
  VerificationRequest,
} from "../application/grader-ports.js";

export class IsolatedVerifier implements CommandVerifier {
  readonly #workspaces: Workspaces;
  readonly #process: ManagedProcess;
  readonly #sandbox: OciSandbox;
  readonly #redactor: Redactor;

  public constructor(
    workspaces: Workspaces,
    process: ManagedProcess,
    sandbox: OciSandbox,
    redactor: Redactor,
  ) {
    this.#workspaces = workspaces;
    this.#process = process;
    this.#sandbox = sandbox;
    this.#redactor = redactor;
  }

  public async invoke(
    request: VerificationRequest,
  ): Promise<VerificationObservation> {
    if (request.profile.agent.sandbox === "portable-trusted") {
      throw new EvaluationFault(
        "environment",
        "UNTRUSTED_VERIFIER_REQUIRES_SANDBOX",
        "Isolated toolchain required to execute captured code",
      );
    }
    const root = await this.#workspaces.temporary(request.owner);
    let quarantine = false;
    try {
      const project = join(root, "project");
      const resources = join(root, "resources");
      const temporary = join(root, "tmp");
      await mkdir(temporary, { mode: 0o700 });
      await SafeFiles.materialize(project, request.files);
      await SafeFiles.materialize(
        resources,
        request.resources ? [request.resources] : [],
      );
      const mapped = (
        value: string,
        projectPath: string,
        resourcePath: string,
      ): string => {
        if (value.startsWith("@project/"))
          return SafeFiles.resolve(projectPath, value.slice(9));
        if (value.startsWith("@resource/")) {
          const path = value.slice(10);
          if (!request.resources || request.resources.path !== path) {
            throw new EvaluationFault(
              "grading",
              "VERIFICATION_RESOURCE_UNKNOWN",
              "Command refers to an undeclared verification resource",
            );
          }
          return SafeFiles.resolve(resourcePath, path);
        }
        return value;
      };
      const tools = {
        node: ["/usr/local/bin/node"],
        python3: ["/opt/eeh/python/bin/python3"],
        tsc: ["/usr/local/bin/tsc"],
        tla: [
          "/usr/bin/java",
          "-cp",
          "/opt/eeh/tla2tools.jar",
          "tlc2.TLC",
          "-metadir",
          "/tmp/tlc",
          "-workers",
          "1",
        ],
      };
      const args = request.invocation.args;
      const limit = request.profile.limit;
      const command = [request.invocation.tool, ...args];
      const result =
        request.profile.agent.sandbox === "oci"
          ? await this.#sandbox.run({
              profile: request.profile,
              name: "eeh-verify-" + crypto.randomUUID(),
              workdir: "/workspace",
              ...(request.owner ? { owner: request.owner } : {}),
              mounts: [
                {
                  source: project,
                  target: "/workspace",
                  readOnly: true,
                  disposable: true,
                },
                ...(request.resources
                  ? [
                      {
                        source: resources,
                        target: "/input",
                        readOnly: true,
                        disposable: true,
                      },
                    ]
                  : []),
              ],
              command: [
                ...tools[request.invocation.tool],
                ...args.map((item) => mapped(item, "/workspace", "/input")),
              ],
              env: {
                HOME: "/tmp",
                TMPDIR: "/tmp",
                TZ: "UTC",
                LANG: "C.UTF-8",
                PYTHONDONTWRITEBYTECODE: "1",
              },
              input: request.input,
              timeoutMs: limit.graderMs,
              signal: request.signal,
            })
          : await this.#seatbelt(
              request,
              project,
              resources,
              temporary,
              args.map((item) => mapped(item, project, resources)),
            );
      const stdout = this.#redactor.clean(result.stdout);
      const stderr = this.#redactor.clean(result.stderr);
      return {
        command,
        status:
          result.signal && result.status === "exited"
            ? "signal:" + result.signal
            : result.status,
        exit: result.exit,
        stdout,
        stderr,
        redacted: stdout !== result.stdout || stderr !== result.stderr,
      };
    } catch (error) {
      quarantine =
        error instanceof EvaluationFault &&
        error.code === "OCI_TEARDOWN_UNCONFIRMED";
      throw error;
    } finally {
      if (!quarantine) await this.#workspaces.discard(root);
    }
  }

  async #seatbelt(
    request: VerificationRequest,
    project: string,
    resources: string,
    temporary: string,
    args: readonly string[],
  ) {
    if (process.platform !== "darwin" || request.invocation.tool !== "node") {
      throw new EvaluationFault(
        "environment",
        "SEATBELT_NODE_ONLY",
        "Seatbelt verification requires macOS and the declared Node tool",
      );
    }
    const node = await realpath(process.execPath);
    const quote = (path: string): string => JSON.stringify(path);
    const readable = [
      project,
      resources,
      temporary,
      "/System",
      "/usr/lib",
      "/usr/share",
      "/private/var/db/dyld",
    ];
    const parents = new Set<string>();
    for (const path of [...readable, node]) {
      let parent = dirname(path);
      while (parent !== "/") {
        parents.add(parent);
        parent = dirname(parent);
      }
    }
    const profile = [
      "(version 1)",
      "(deny default)",
      '(import "dyld-support.sb")',
      "(allow process-exec (literal " + quote(node) + "))",
      '(allow sysctl-read (sysctl-name-prefix "hw.") (sysctl-name "kern.ostype") (sysctl-name "kern.hostname") (sysctl-name "kern.osrelease") (sysctl-name "kern.osversion") (sysctl-name "kern.version") (sysctl-name "kern.argmax") (sysctl-name "kern.maxfilesperproc"))',
      "(allow process-info* (target self))",
      "(allow file-read* file-map-executable (literal " + quote(node) + "))",
      "(allow file-map-executable " +
        ["/System", "/usr/lib", "/private/var/db/dyld"]
          .map((path) => "(subpath " + quote(path) + ")")
          .join(" ") +
        ")",
      "(allow file-read* " +
        readable.map((path) => "(subpath " + quote(path) + ")").join(" ") +
        ")",
      "(allow file-read-metadata file-test-existence " +
        [...parents, "/"]
          .map((path) => "(literal " + quote(path) + ")")
          .join(" ") +
        ")",
      '(allow file-read* file-write* (literal "/dev/null") (literal "/dev/urandom") (literal "/dev/random"))',
      "(allow file-write* (subpath " + quote(temporary) + "))",
    ].join("\n");
    const runner = {
      executable: "/usr/bin/sandbox-exec",
      cwd: project,
      env: ManagedProcess.env(temporary, "/usr/bin:/bin"),
      timeoutMs: request.profile.limit.graderMs,
      outputBytes: request.profile.limit.outputBytes,
      signal: request.signal,
    };
    const sandbox = ["-p", profile, node];
    const result = await this.#process.run({
      ...runner,
      args: [...sandbox, ...args],
      input: request.input,
    });
    if (!IsolatedVerifier.#sandboxDenied(result)) return result;
    // The submitted program may write the same diagnostic. Confirm with trusted Node arguments.
    const probe = await this.#process.run({
      ...runner,
      args: [...sandbox, "--version"],
    });
    if (IsolatedVerifier.#sandboxDenied(probe))
      return { ...result, status: "startup" as const };
    if (
      probe.status === "exited" &&
      probe.exit === 0 &&
      probe.stdout.trim() === process.version
    )
      return result;
    return { ...result, status: "unverified" as const };
  }

  static #sandboxDenied(result: ProcessResult): boolean {
    return (
      result.status === "exited" &&
      result.exit === 71 &&
      !result.stdout &&
      result.stderr.startsWith("sandbox-exec: sandbox_apply: ")
    );
  }
}
