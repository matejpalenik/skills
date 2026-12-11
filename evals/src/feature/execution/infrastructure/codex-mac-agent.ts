import { createHash } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { access, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { EvaluationFault } from "../../../shared/fault.js";
import type { Redactor } from "../../evidence/infrastructure/redactor.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import type { CommandVerifier } from "../../grading/application/grader-ports.js";
import type { AgentRequest } from "../application/ports.js";
import type { AgentResult, ExecutionEvent } from "../domain/records.schema.js";
import { CodexEvents } from "./codex-events.js";
import { CodexLogin } from "./codex-login.js";
import { CodexMacProbe } from "./codex-mac-probe.js";
import { CodexMacSession } from "./codex-mac-session.js";
import { CodexMacTools } from "./codex-mac-tools.js";
import { CodexMacWorkspace } from "./codex-mac-workspace.js";
import { ManagedProcess } from "./managed-process.js";
import type { Workspaces } from "./workspaces.js";

interface MacRuntime {
  readonly cli: string;
  readonly node: string;
  readonly version: string;
  readonly digest: string;
}

export class CodexMacAgent {
  static readonly #supported = "codex-cli 0.174.0-alpha.17";
  readonly #process: ManagedProcess;
  readonly #workspaces: Workspaces;
  readonly #redactor: Redactor;
  readonly #verifier: CommandVerifier;
  #runtime: MacRuntime | null = null;

  public constructor(
    process: ManagedProcess,
    workspaces: Workspaces,
    redactor: Redactor,
    verifier: CommandVerifier,
  ) {
    this.#process = process;
    this.#workspaces = workspaces;
    this.#redactor = redactor;
    this.#verifier = verifier;
  }

  public async inspect(
    profile: Profile,
    signal: AbortSignal,
  ): Promise<MacRuntime> {
    this.#runtime = null;
    if (process.platform !== "darwin" || process.getuid?.() === 0)
      throw new EvaluationFault(
        "environment",
        "NATIVE_CODEX_REQUIRES_MACOS",
        "Native Codex requires an unprivileged user on macOS with Seatbelt",
      );
    const cli = await CodexMacAgent.#executable();
    const node = await realpath(process.execPath);
    const home = await this.#workspaces.temporary();
    let version: string;
    try {
      await this.#verifySignature(cli, home, signal);
      const observed = await this.#process.run({
        executable: cli,
        args: ["--version"],
        cwd: home,
        env: { ...ManagedProcess.env(home, "/usr/bin:/bin"), CODEX_HOME: home },
        signal,
        timeoutMs: 5000,
        outputBytes: 4096,
      });
      version = observed.stdout.trim();
      if (observed.exit !== 0 || version !== CodexMacAgent.#supported)
        throw new EvaluationFault(
          "environment",
          "CODEX_VERSION_UNVERIFIED",
          "The native permission and event contracts require " +
            CodexMacAgent.#supported,
        );
    } finally {
      await this.#workspaces.discard(home);
    }
    await CodexMacProbe.verify(
      cli,
      node,
      profile,
      this.#process,
      this.#workspaces,
      signal,
    );
    await this.#auth(profile);
    const hash = createHash("sha256");
    const bytes: AsyncIterable<unknown> = createReadStream(cli, { signal });
    for await (const chunk of bytes) {
      if (!Buffer.isBuffer(chunk)) throw new Error("Expected CLI bytes");
      hash.update(chunk);
    }
    this.#runtime = { cli, node, version, digest: hash.digest("hex") };
    return this.#runtime;
  }

  public async run(request: AgentRequest): Promise<AgentResult> {
    const validated = this.#runtime;
    if (!validated)
      throw new EvaluationFault(
        "environment",
        "NATIVE_CODEX_NOT_READY",
        "Verify the native Codex boundary before a live trial",
      );
    const auth = await this.#auth(request.profile);
    const runtime = await CodexMacWorkspace.prepare(
      request.workspace,
      request.profile,
      validated.node,
      request.skills,
      auth,
    );
    const cleanup = new AbortController();
    const session = new CodexMacSession(
      request,
      runtime.control,
      runtime.skills,
      new CodexMacTools(request, this.#verifier, this.#redactor),
      AbortSignal.any([cleanup.signal, request.signal]),
    );
    const result = await this.#process
      .run(
        {
          executable: validated.cli,
          args: ["app-server", "--strict-config", "--listen", "stdio://"],
          cwd: request.workspace.project,
          env: runtime.env,
          timeoutMs: request.profile.limit.agentMs,
          inactivityMs: request.profile.limit.inactivityMs,
          outputBytes: request.profile.limit.outputBytes,
          signal: request.signal,
        },
        session.exchange,
      )
      .finally(async () => {
        cleanup.abort();
        await session.exchange.drain();
      });
    const trace = CodexEvents.capture(
      session.normalized,
      this.#redactor,
      request.skills.map(({ id, name }) => ({ id, heading: "# " + name })),
    );
    const raw = CodexMacSession.transcript(result.stdout);
    const stdout = this.#redactor.clean(raw);
    const stderr = this.#redactor.clean(result.stderr);
    const status =
      result.status === "cancelled"
        ? "cancelled"
        : result.status === "timeout" || result.status === "inactive"
          ? "timeout"
          : result.status === "exited" &&
              result.exit === 0 &&
              session.exchange.complete &&
              session.succeeded &&
              trace.traceComplete
            ? "succeeded"
            : "failed";
    const terminal: ExecutionEvent[] =
      status === "timeout" || status === "cancelled"
        ? [
            {
              index: trace.events.length,
              timestamp: new Date().toISOString(),
              kind: status,
              providerType: "harness",
              details: { reason: result.status },
            },
          ]
        : [];
    const fault =
      session.exchange.failure ??
      new EvaluationFault(
        status === "cancelled" ? "cancellation" : "agent",
        "NATIVE_CODEX_" + result.status.toUpperCase(),
        "Native Codex attempt ended with " + result.status,
      );
    return {
      ...trace,
      adapter: "codex",
      version: validated.version,
      stdout,
      stderr,
      status,
      termination: result.status,
      exit: result.exit,
      signal: result.signal,
      requestedModel: request.profile.agent.model,
      effectiveModel: session.effectiveModel,
      requestedReasoning: request.profile.agent.reasoning,
      effectiveReasoning: session.effectiveReasoning,
      redacted: trace.redacted || stdout !== raw || stderr !== result.stderr,
      traceComplete: status === "succeeded",
      observability: "command-evidence",
      events: [...trace.events, ...terminal],
      usage: { ...trace.usage, durationMs: result.durationMs },
      error:
        status === "succeeded"
          ? null
          : {
              category: fault.category,
              code: fault.code,
              message: fault.message,
              retryable: false,
            },
    };
  }

  async #auth(profile: Profile): Promise<string> {
    return await CodexLogin.prepare(
      process.env["CODEX_HOME"] ?? join(homedir(), ".codex"),
      this.#redactor,
      profile.limit.agentMs + 60000,
    );
  }

  async #verifySignature(
    cli: string,
    home: string,
    signal: AbortSignal,
  ): Promise<void> {
    const result = await this.#process.run({
      executable: "/usr/bin/codesign",
      args: [
        "--verify",
        "--strict",
        '-R=identifier "codex" and anchor apple generic and certificate leaf[subject.OU] = "2DC432GLL2"',
        cli,
      ],
      cwd: home,
      env: ManagedProcess.env(home, "/usr/bin:/bin"),
      signal,
      timeoutMs: 10000,
      outputBytes: 4096,
    });
    if (result.exit !== 0)
      throw new EvaluationFault(
        "environment",
        "CODEX_CLI_SIGNATURE",
        "Native evaluation requires an OpenAI-signed Codex CLI",
      );
  }

  static async #executable(): Promise<string> {
    for (const directory of (process.env["PATH"] ?? "").split(delimiter)) {
      if (!isAbsolute(directory)) continue;
      const candidate = join(directory, "codex");
      try {
        await access(candidate, constants.X_OK);
        return await realpath(candidate);
      } catch {
        // Continue through the explicit host PATH.
      }
    }
    throw new EvaluationFault(
      "environment",
      "CODEX_CLI_MISSING",
      "Install the supported Codex CLI and include it on PATH",
    );
  }
}
