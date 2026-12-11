import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createServer } from "node:net";
import { z } from "zod";
import type { Workspaces } from "./workspaces.js";
import { EvaluationFault } from "../../../shared/fault.js";
import type { Toolchain } from "../../catalogue/domain/case.schema.js";
import type { Redactor } from "../../evidence/infrastructure/redactor.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import type { AgentRequest } from "../application/ports.js";
import type { RunId } from "../application/ports.js";
import type {
  AgentResult,
  ExecutionEvent,
  Failure,
} from "../domain/records.schema.js";
import { CodexEvents } from "./codex-events.js";
import type { ProcessResult } from "./managed-process.js";
import { OciSandbox } from "./oci-sandbox.js";
import { ResponsesRelay } from "./responses-relay.js";

export class CodexAgent {
  readonly #sandbox: OciSandbox;
  readonly #credential: string | undefined;
  readonly #redactor: Redactor;
  #version = "unverified";
  readonly #workspaces: Workspaces;

  public constructor(
    sandbox: OciSandbox,
    credential: string | undefined,
    redactor: Redactor,
    workspaces: Workspaces,
  ) {
    this.#sandbox = sandbox;
    this.#credential = credential;
    this.#redactor = redactor;
    this.#workspaces = workspaces;
  }

  public static preflightReport(
    result: Pick<ProcessResult, "status" | "exit" | "stdout">,
    required: ReadonlySet<Toolchain>,
  ) {
    if (result.status !== "exited" || result.exit !== 0) return null;
    const lines = result.stdout.trim().split(/\r?\n/);
    const [version, isolation, report] = lines;
    if (
      !version ||
      !/^codex-cli \S+$/.test(version) ||
      lines.length !== 3 ||
      isolation !== "ISOLATION_OK" ||
      !report
    )
      return null;
    const tools = OciSandbox.toolchainReport(report, required);
    return tools ? { version, ...tools } : null;
  }

  public get authenticated(): boolean {
    return Boolean(this.#credential);
  }

  public async inspect(
    profile: Profile,
    signal: AbortSignal,
    required: ReadonlySet<Toolchain>,
  ): Promise<{ version: string; toolchains: Record<string, string> }> {
    this.#version = "unverified";
    const root = await this.#workspaces.temporary();
    const bridge = createServer((connection) => {
      connection.on("error", () => connection.destroy());
      connection.end("probe-ready");
    });
    let quarantine = false;
    try {
      const project = join(root, "project");
      const home = join(root, "home");
      const skills = join(root, "skills");
      const transport = join(root, "transport");
      for (const directory of [project, home, skills, transport])
        await mkdir(directory, { mode: 0o700 });
      await mkdir(join(home, ".agents", "skills"), {
        mode: 0o700,
        recursive: true,
      });
      await writeFile(join(skills, "probe.txt"), "pinned-skill-probe", {
        mode: 0o600,
      });
      await new Promise<void>((resolve, reject) => {
        bridge.once("error", reject);
        bridge.listen(join(transport, "gateway.sock"), resolve);
      });
      const worker = await this.#sandbox.run({
        profile,
        name: "eeh-probe-" + crypto.randomUUID(),
        workdir: "/workspace",
        mounts: [
          {
            source: project,
            target: "/workspace",
            readOnly: false,
            disposable: true,
          },
          {
            source: home,
            target: "/sandbox/home",
            readOnly: false,
            disposable: true,
          },
          {
            source: skills,
            target: "/sandbox/home/.agents/skills",
            readOnly: true,
            disposable: true,
          },
          {
            source: transport,
            target: "/transport",
            readOnly: true,
            disposable: true,
          },
        ],
        command: [
          "/usr/local/bin/node",
          "/opt/eeh/agent-entry.mjs",
          "preflight",
          ...[...required].sort(),
        ],
        timeoutMs: 40000,
        signal,
        env: {
          HOME: "/sandbox/home",
          CODEX_HOME: "/sandbox/home/.codex",
          TMPDIR: "/tmp",
          LANG: "C.UTF-8",
          EEH_HOST_ONLY_CANARY: "synthetic",
        },
      });
      const report = CodexAgent.preflightReport(worker, required);
      if (!report) {
        const detail = this.#redactor.clean(worker.stderr).trim().slice(0, 900);
        throw new EvaluationFault(
          "environment",
          "CODEX_ISOLATION_UNVERIFIED",
          "Pinned Codex worker did not report verified command isolation and toolchains. " +
            (detail || "Build the worker image from the current checkout."),
        );
      }
      if (report.version !== "codex-cli 0.175.0")
        throw new EvaluationFault(
          "environment",
          "OCI_CODEX_VERSION_UNVERIFIED",
          "The restricted worker requires codex-cli 0.175.0",
        );
      if (report.unavailable.length)
        throw new EvaluationFault(
          "environment",
          "CODEX_TOOLCHAIN_MISSING",
          "Codex command sandbox cannot execute declared toolchain: " +
            report.unavailable.join(", "),
        );
      this.#version = report.version;
      return { version: report.version, toolchains: report.versions };
    } catch (error) {
      quarantine =
        error instanceof EvaluationFault &&
        error.code === "OCI_TEARDOWN_UNCONFIRMED";
      throw error;
    } finally {
      if (bridge.listening)
        await new Promise<void>((resolve) => bridge.close(() => resolve()));
      if (!quarantine) await this.#workspaces.discard(root);
    }
  }

  public async run(request: AgentRequest): Promise<AgentResult> {
    const model = request.profile.agent.model;
    if (!this.#credential || !model || this.#version === "unverified") {
      throw new EvaluationFault(
        "provider",
        "CODEX_NOT_READY",
        "Codex requires a scoped provider credential and a successful worker preflight",
      );
    }
    const transport = join(request.workspace.root, "transport");
    await mkdir(transport, { mode: 0o700 });
    const relay = new ResponsesRelay(
      this.#credential,
      model,
      request.profile.limit.modelCalls,
      request.profile.limit.modelOutputTokens,
      request.profile.agent.reasoning,
    );
    const stop = await relay.listen(
      join(transport, "gateway.sock"),
      request.signal,
    );
    try {
      const process = await this.#sandbox.run({
        profile: request.profile,
        name: request.workspace.name,
        owner: request.run,
        workdir: "/workspace",
        mounts: [
          {
            source: request.workspace.project,
            target: "/workspace",
            readOnly: false,
            disposable: true,
          },
          {
            source: request.workspace.home,
            target: "/sandbox/home",
            readOnly: false,
            disposable: true,
          },
          {
            source: join(request.workspace.root, "skills"),
            target: "/sandbox/home/.agents/skills",
            readOnly: true,
            disposable: true,
          },
          {
            source: transport,
            target: "/transport",
            readOnly: true,
            disposable: true,
          },
        ],
        env: {
          HOME: "/sandbox/home",
          CODEX_HOME: "/sandbox/home/.codex",
          TMPDIR: "/tmp",
          LANG: "C.UTF-8",
        },
        command: [
          "/usr/local/bin/node",
          "/opt/eeh/agent-entry.mjs",
          "run",
          model,
          request.profile.agent.reasoning ?? "",
        ],
        input: request.task,
        signal: request.signal,
        timeoutMs: request.profile.limit.agentMs,
        inactivityMs: request.profile.limit.inactivityMs,
      });
      const trace = CodexEvents.capture(
        process.stdout,
        this.#redactor,
        request.skills.map((skill) => ({
          id: skill.id,
          heading: "# " + skill.name,
        })),
      );
      const stderr = this.#redactor.clean(process.stderr);
      const availability = z
        .array(z.string())
        .safeParse(
          trace.events.find(
            ({ providerType }) => providerType === "harness.skills",
          )?.details["available"],
        );
      const selected = request.skills.map(({ id }) => id).sort();
      const exposureMismatch =
        process.status === "exited" &&
        process.exit === 0 &&
        (!availability.success ||
          availability.data.join("\\0") !== selected.join("\\0"));
      const accounting = relay.status;
      const status =
        process.status === "cancelled"
          ? "cancelled"
          : process.status === "timeout" || process.status === "inactive"
            ? "timeout"
            : accounting.exhausted
              ? "budget-exhausted"
              : process.exit === 0 &&
                  process.status === "exited" &&
                  trace.traceComplete &&
                  !exposureMismatch
                ? "succeeded"
                : "failed";
      const provider = accounting.lastStatus;
      const exposureIssue: Failure = {
        category: "environment",
        code: "SKILL_EXPOSURE_MISMATCH",
        message:
          "Observed worker skill exposure differs from the frozen treatment",
        retryable: false,
      };
      const error: Failure | null =
        status === "succeeded"
          ? null
          : status === "budget-exhausted"
            ? {
                category: "budget",
                code: "AGENT_MODEL_CALL_LIMIT",
                message: "Agent reached the per-attempt model call limit",
                retryable: false,
              }
            : exposureMismatch
              ? exposureIssue
              : {
                  category:
                    status === "cancelled"
                      ? "cancellation"
                      : provider !== null && provider >= 400
                        ? "provider"
                        : "agent",
                  code:
                    provider !== null && provider >= 400
                      ? "PROVIDER_HTTP_" + provider
                      : "CODEX_" + process.status.toUpperCase(),
                  message:
                    "Codex execution ended with " +
                    process.status +
                    (trace.traceComplete
                      ? ""
                      : " and incomplete structured events"),
                  retryable:
                    status === "failed" &&
                    (provider === 429 ||
                      provider === 502 ||
                      provider === 503 ||
                      provider === 504),
                };
      const terminal: ExecutionEvent[] =
        status === "cancelled" || status === "timeout"
          ? [
              {
                index: trace.events.length,
                timestamp: new Date().toISOString(),
                kind: status,
                providerType: "harness",
                details: { reason: process.status },
              },
            ]
          : [];
      return {
        ...trace,
        adapter: "codex",
        version: this.#version,
        status,
        termination: process.status,
        exit: process.exit,
        signal: process.signal,
        requestedModel: model,
        effectiveModel: relay.status.effective,
        requestedReasoning: request.profile.agent.reasoning,
        effectiveReasoning: relay.status.effectiveReasoning,
        stderr,
        redacted: trace.redacted || stderr !== process.stderr,
        events: [...trace.events, ...terminal],
        traceComplete: status === "succeeded",
        observability: "command-evidence",
        usage: {
          ...trace.usage,
          durationMs: process.durationMs,
          providerCalls: accounting.calls,
        },
        error,
      };
    } finally {
      await stop();
    }
  }

  public async remove(
    name: string,
    profile: Profile,
    owner: RunId,
  ): Promise<void> {
    await this.#sandbox.remove(name, profile, owner);
  }
}
