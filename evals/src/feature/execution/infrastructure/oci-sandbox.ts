import { lstat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import {
  toolchain,
  type Toolchain,
} from "../../catalogue/domain/case.schema.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import { ManagedProcess } from "./managed-process.js";
import { runId } from "../../../shared/identifiers.js";
import type { RunId } from "../application/ports.js";
import type { ProcessResult } from "./managed-process.js";

export interface Mount {
  readonly source: string;
  readonly target: string;
  readonly readOnly: boolean;
  readonly disposable?: boolean;
}

export interface ContainerRequest {
  readonly profile: Profile;
  readonly name: string;
  readonly workdir: string;
  readonly owner?: RunId;
  readonly mounts: readonly Mount[];
  readonly command: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly input?: string;
  readonly timeoutMs: number;
  readonly inactivityMs?: number;
  readonly signal?: AbortSignal;
}

const toolchainReportSchema = z.strictObject({
  schemaVersion: z.literal(1),
  tools: z.partialRecord(
    toolchain,
    z.string().trim().min(1).max(140).nullable(),
  ),
});
const rootlessStoreSchema = z.tuple([
  z.literal(true),
  z.string().startsWith("/"),
  z.string().startsWith("/"),
]);

interface OciConnection {
  readonly prefix: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly serviceSocket?: {
    readonly path: string;
    readonly device: bigint;
    readonly inode: bigint;
    readonly changedAtNs: bigint;
  };
}

export class OciSandbox {
  readonly #process: ManagedProcess;
  #podmanConnection: Promise<OciConnection> | undefined;

  public constructor(process: ManagedProcess) {
    this.#process = process;
  }

  public static toolchainReport(
    stdout: string,
    required: ReadonlySet<Toolchain>,
  ): { versions: Record<string, string>; unavailable: Toolchain[] } | null {
    const line = stdout.trim();
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      return null;
    }
    // The pinned worker writes one JSON.stringify frame. Round-trip it to reject duplicate keys.
    if (JSON.stringify(value) !== line) return null;
    const report = toolchainReportSchema.safeParse(value);
    if (
      !report.success ||
      Object.keys(report.data.tools).length !== required.size
    )
      return null;

    const versions: Record<string, string> = {};
    const unavailable: Toolchain[] = [];
    for (const name of required) {
      const version = report.data.tools[name];
      if (version === undefined) return null;
      if (version === null) unavailable.push(name);
      else versions[name] = version;
    }
    return { versions, unavailable };
  }

  public async inspect(
    profile: Profile,
    signal: AbortSignal,
  ): Promise<{ image: string; podmanStore: string | null }> {
    const image = profile.agent.image;
    if (!image)
      throw new EvaluationFault(
        "environment",
        "OCI_IMAGE_REQUIRED",
        "Specify a pinned local image",
      );
    let podmanStore: string | null = null;
    if (profile.agent.ociRuntime === "podman") {
      podmanStore = await this.#podmanStore(profile, signal);
    } else {
      const info = await this.#client(
        profile,
        ["info", "--format", "{{json .SecurityOptions}}"],
        10000,
        signal,
      );
      if (
        info.status !== "exited" ||
        info.exit !== 0 ||
        !info.stdout.trim() ||
        /name=(?:rootless|userns)/.test(info.stdout)
      ) {
        throw new EvaluationFault(
          "environment",
          "OCI_ID_MAP_UNSUPPORTED",
          "Worker requires Docker without UID remapping",
        );
      }
    }
    const result = await this.#client(
      profile,
      [
        "image",
        "inspect",
        "--format",
        "{{.Id}} {{.Os}}/{{.Architecture}}",
        this.#image(profile, image),
      ],
      10000,
      signal,
    );
    if (
      result.status !== "exited" ||
      result.exit !== 0 ||
      !result.stdout.startsWith(this.#image(profile, image) + " linux/")
    ) {
      throw new EvaluationFault(
        "environment",
        "OCI_IMAGE_UNAVAILABLE",
        "The pinned Linux image is not available in the local OCI engine",
      );
    }
    return { image: result.stdout.trim(), podmanStore };
  }

  public async inspectToolchains(
    profile: Profile,
    required: ReadonlySet<Toolchain>,
    signal: AbortSignal,
  ): Promise<Record<string, string>> {
    if (!required.size) return {};
    const result = await this.run({
      profile,
      name: "eeh-toolchains-" + crypto.randomUUID(),
      workdir: "/workspace",
      mounts: [],
      command: [
        "/usr/local/bin/node",
        "/opt/eeh/toolchain-probe.mjs",
        ...[...required].sort(),
      ],
      timeoutMs: 30000,
      signal,
    });
    const report =
      result.status === "exited" && result.exit === 0
        ? OciSandbox.toolchainReport(result.stdout, required)
        : null;
    if (!report)
      throw new EvaluationFault(
        "environment",
        "VERIFIER_TOOLCHAIN_UNVERIFIED",
        "Pinned verifier did not produce the declared toolchain report. Rebuild the worker image from the current checkout.",
      );
    if (report.unavailable.length)
      throw new EvaluationFault(
        "environment",
        "TOOLCHAIN_MISSING",
        "Pinned verifier cannot execute declared toolchain: " +
          report.unavailable.join(", "),
      );
    return report.versions;
  }

  public async run(request: ContainerRequest): Promise<ProcessResult> {
    const uid = process.getuid?.();
    const gid = process.getgid?.();
    const image = request.profile.agent.image;
    if (!image || !uid || gid === undefined) {
      throw new EvaluationFault(
        "environment",
        "OCI_USER_REQUIRED",
        "Run OCI evaluations as a non-root Linux user with a pinned image",
      );
    }
    const limits = request.profile.limit;
    const invocation = crypto.randomUUID();
    const args = [
      "run",
      "--rm",
      "--pull",
      "never",
      "--init",
      "--interactive",
      "--name",
      request.name,
      "--label",
      "io.engineering.evals.invocation=" + invocation,
      ...(request.profile.agent.ociRuntime === "podman"
        ? ["--userns=keep-id"]
        : []),
      ...(request.owner
        ? ["--label", "io.engineering.evals.run=" + runId.parse(request.owner)]
        : []),
      "--network",
      "none",
      "--read-only",
      "--cap-drop",
      "ALL",
      "--security-opt",
      "no-new-privileges",
      "--user",
      String(uid) + ":" + String(gid),
      "--memory",
      String(limits.memoryMb) + "m",
      "--memory-swap",
      String(limits.memoryMb) + "m",
      "--cpus",
      String(limits.cpus),
      "--pids-limit",
      "128",
      "--log-driver",
      "none",
      "--ulimit",
      "nofile=256:256",
      "--ulimit",
      "fsize=" + limits.workspaceBytes + ":" + limits.workspaceBytes,
      "--tmpfs",
      "/tmp:rw,noexec,nosuid,nodev,size=64m",
      "--workdir",
      request.workdir,
    ];
    for (const mount of request.mounts) {
      if (
        mount.source.includes(",") ||
        !mount.source.startsWith("/") ||
        !mount.target.startsWith("/")
      ) {
        throw new EvaluationFault(
          "workspace",
          "OCI_MOUNT_INVALID",
          "Mount must be an unambiguous absolute path",
        );
      }
      args.push(
        "--mount",
        "type=bind,src=" +
          mount.source +
          ",dst=" +
          mount.target +
          (mount.readOnly ? ",readonly" : "") +
          (mount.disposable && request.profile.agent.ociRuntime === "podman"
            ? ",relabel=private"
            : ""),
      );
    }
    for (const [key, value] of Object.entries(request.env ?? {}))
      args.push("--env", key + "=" + value);
    args.push(
      "--entrypoint",
      request.command[0] ?? "/bin/false",
      this.#image(request.profile, image),
      ...request.command.slice(1),
    );
    try {
      return await this.#client(
        request.profile,
        args,
        request.timeoutMs,
        request.signal,
        request.input,
        limits.outputBytes,
        request.inactivityMs,
      );
    } finally {
      await this.#remove(
        request.name,
        request.profile,
        "io.engineering.evals.invocation=" + invocation,
      );
    }
  }

  public async reconcile(
    owner: RunId,
    profile: Profile,
    recordedStore: string | undefined,
  ): Promise<void> {
    if (profile.agent.ociRuntime === "podman") {
      const store = recordedStore
        ? await this.#podmanStore(profile).catch(() => null)
        : null;
      if (!store || store !== recordedStore)
        throw new EvaluationFault(
          "environment",
          "OCI_TEARDOWN_UNCONFIRMED",
          "Could not confirm the original rootless Podman connection and store for recovery",
        );
    }
    const catalogue = await this.#client(
      profile,
      [
        "ps",
        "--all",
        "--filter",
        "label=io.engineering.evals.run=" + runId.parse(owner),
        "--format",
        "{{.Names}}",
      ],
      12000,
    );
    if (catalogue.status !== "exited" || catalogue.exit !== 0) {
      throw new EvaluationFault(
        "environment",
        "OCI_TEARDOWN_UNCONFIRMED",
        "Could not enumerate managed workers during recovery",
      );
    }
    for (const name of catalogue.stdout.trim().split(/\r?\n/).filter(Boolean))
      await this.remove(name, profile, owner);
  }

  public async remove(
    name: string,
    profile: Profile,
    owner: RunId,
  ): Promise<void> {
    await this.#remove(
      name,
      profile,
      "io.engineering.evals.run=" + runId.parse(owner),
    );
  }

  async #remove(name: string, profile: Profile, label: string): Promise<void> {
    if (!/^eeh-[a-z0-9-]+$/.test(name))
      throw new EvaluationFault(
        "workspace",
        "UNMANAGED_CONTAINER",
        "Invalid managed container name",
      );
    const listed = await this.#client(
      profile,
      [
        "ps",
        "--all",
        "--no-trunc",
        "--filter",
        "label=" + label,
        "--format",
        "{{.ID}} {{.Names}}",
      ],
      12000,
    );
    if (listed.exit !== 0 || listed.status !== "exited")
      throw new EvaluationFault(
        "environment",
        "OCI_TEARDOWN_UNCONFIRMED",
        "Could not identify the managed container for teardown",
      );
    const owned = listed.stdout
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const entry = /^([a-f0-9]{64}) (eeh-[a-z0-9-]+)$/.exec(line);
        if (!entry)
          throw new EvaluationFault(
            "environment",
            "OCI_TEARDOWN_UNCONFIRMED",
            "The engine returned an ambiguous managed container identity",
          );
        return { id: entry[1], name: entry[2] };
      })
      .find((entry) => entry.name === name);
    if (!owned?.id) return;
    const result = await this.#client(
      profile,
      ["rm", "--force", owned.id],
      12000,
    );
    if (
      result.exit !== 0 &&
      !/No such container|no container with name or ID/i.test(result.stderr)
    ) {
      throw new EvaluationFault(
        "environment",
        "OCI_TEARDOWN_UNCONFIRMED",
        "Could not confirm termination of the managed container",
      );
    }
  }

  #image(profile: Profile, image: string): string {
    return profile.agent.ociRuntime === "podman"
      ? image.replace(/^sha256:/, "")
      : image;
  }

  async #podmanStore(profile: Profile, signal?: AbortSignal): Promise<string> {
    const info = await this.#client(
      profile,
      [
        "info",
        "--format",
        "[{{.Host.Security.Rootless}},{{json .Store.GraphRoot}},{{json .Store.RunRoot}}]",
      ],
      10000,
      signal,
    );
    if (info.status === "exited" && info.exit === 0) {
      try {
        const [, graphRoot, runRoot] = rootlessStoreSchema.parse(
          JSON.parse(info.stdout),
        );
        const connection = await this.#podman();
        return CanonicalJson.digest([connection.prefix, graphRoot, runRoot]);
      } catch {
        // Partial or malformed engine metadata cannot confirm a store identity.
      }
    }
    throw new EvaluationFault(
      "environment",
      "OCI_ID_MAP_UNSUPPORTED",
      "Worker requires rootless Podman with verifiable graph and runtime storage locations",
    );
  }

  #podman(): Promise<OciConnection> {
    return (this.#podmanConnection ??= this.#connectPodman());
  }

  async #connectPodman(): Promise<OciConnection> {
    const userHome = process.env["HOME"];
    const runtimePath = process.env["XDG_RUNTIME_DIR"];
    const dataDirectory = process.env["XDG_DATA_HOME"];
    if (!userHome || !runtimePath)
      throw new EvaluationFault(
        "environment",
        "PODMAN_USER_SESSION_REQUIRED",
        "Rootless Podman requires a local user runtime directory",
      );
    const env = ManagedProcess.env(userHome, "/usr/local/bin:/usr/bin:/bin");
    env["TMPDIR"] = tmpdir();
    env["XDG_RUNTIME_DIR"] = runtimePath;
    const socket = runtimePath + "/podman/podman.sock";
    const available = await lstat(socket, { bigint: true }).catch(() => null);
    if (available?.isSocket())
      return {
        prefix: ["--remote", "--url", "unix://" + socket],
        env,
        serviceSocket: {
          path: socket,
          device: available.dev,
          inode: available.ino,
          changedAtNs: available.ctimeNs,
        },
      };
    if (dataDirectory?.startsWith("/")) env["XDG_DATA_HOME"] = dataDirectory;
    return { prefix: ["--remote=false"], env };
  }

  async #verifyServiceSocket(connection: OciConnection): Promise<void> {
    const socket = connection.serviceSocket;
    if (!socket) return;
    const current = await lstat(socket.path, { bigint: true }).catch(
      () => null,
    );
    if (
      !current?.isSocket() ||
      current.dev !== socket.device ||
      current.ino !== socket.inode ||
      current.ctimeNs !== socket.changedAtNs
    )
      throw new EvaluationFault(
        "environment",
        "OCI_TEARDOWN_UNCONFIRMED",
        "The original Podman service socket disappeared or was replaced",
      );
  }

  async #client(
    profile: Profile,
    args: readonly string[],
    timeoutMs: number,
    signal?: AbortSignal,
    input?: string,
    outputBytes = 8192,
    inactivityMs?: number,
  ): Promise<ProcessResult> {
    if (process.platform !== "linux") {
      throw new EvaluationFault(
        "environment",
        "OCI_LINUX_REQUIRED",
        "The worker requires a local Linux OCI engine",
      );
    }
    const executable = profile.agent.ociRuntime;
    let connection: OciConnection;
    if (executable === "docker") {
      const socket = "/var/run/docker.sock";
      const status = await lstat(socket).catch(() => null);
      if (!status?.isSocket())
        throw new EvaluationFault(
          "environment",
          "DOCKER_SOCKET_UNAVAILABLE",
          "Dedicated local Docker engine socket is unavailable",
        );
      connection = {
        prefix: ["--host", "unix://" + socket],
        env: ManagedProcess.env(tmpdir(), "/usr/local/bin:/usr/bin:/bin"),
      };
    } else {
      connection = await this.#podman();
    }
    await this.#verifyServiceSocket(connection);
    const result = await this.#process.run({
      executable,
      args: [...connection.prefix, ...args],
      cwd: tmpdir(),
      env: connection.env,
      timeoutMs,
      outputBytes,
      ...(input === undefined ? {} : { input }),
      ...(signal === undefined ? {} : { signal }),
      ...(inactivityMs === undefined ? {} : { inactivityMs }),
    });
    await this.#verifyServiceSocket(connection);
    return result;
  }
}
