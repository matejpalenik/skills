import { join } from "node:path";
import { platform, arch, tmpdir } from "node:os";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import type {
  Plan,
  PlannedTrial,
} from "../../experiment/domain/plan.schema.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import { ExecutionPolicy } from "../../experiment/domain/execution-policy.js";
import type { AgentRequest, AgentRunner, RunId } from "../application/ports.js";
import type { AgentResult, Environment } from "../domain/records.schema.js";
import type { CodexAgent } from "./codex-agent.js";
import type { CodexMacAgent } from "./codex-mac-agent.js";
import { ManagedProcess } from "./managed-process.js";
import type { OciSandbox } from "./oci-sandbox.js";
import type { CommandVerifier } from "../../grading/application/grader-ports.js";
import type { ScriptedAgent } from "./scripted-agent.js";

export class EvaluationEnvironment implements AgentRunner {
  readonly #repository: string;
  readonly #package: string;
  readonly #process: ManagedProcess;
  readonly #sandbox: OciSandbox;
  readonly #codex: CodexAgent;
  readonly #mac: CodexMacAgent;
  readonly #scripted: ScriptedAgent;
  readonly #judgeAvailable: boolean;
  readonly #verification: CommandVerifier;

  public constructor(
    repository: string,
    packagePath: string,
    process: ManagedProcess,
    sandbox: OciSandbox,
    codex: CodexAgent,
    mac: CodexMacAgent,
    scripted: ScriptedAgent,
    judgeAvailable: boolean,
    verification: CommandVerifier,
  ) {
    this.#repository = repository;
    this.#package = packagePath;
    this.#process = process;
    this.#sandbox = sandbox;
    this.#codex = codex;
    this.#mac = mac;
    this.#scripted = scripted;
    this.#judgeAvailable = judgeAvailable;
    this.#verification = verification;
  }

  public static attemptName(
    run: RunId,
    trial: PlannedTrial,
    attempt: number,
  ): string {
    return "eeh-" + run + "-" + trial.id.slice(0, 20) + "-" + String(attempt);
  }

  public async inspect(
    plan: Plan,
    liveAuthorized: boolean,
    signal: AbortSignal,
  ): Promise<Environment> {
    const profile = plan.profile;
    const requirements = new Set(
      plan.cases.flatMap((entry) => entry.definition.toolchain),
    );
    ExecutionPolicy.verifyToolchains(profile, requirements);
    const tools: Record<string, string> = {};
    let adapterVersion = "1";
    if (
      profile.agent.adapter === "scripted" &&
      plan.cases.some(
        (entry) =>
          !entry.definition.tags.some((tag) => tag === "harness-integration"),
      )
    ) {
      throw new EvaluationFault(
        "configuration",
        "SCRIPTED_CASE_SCOPE",
        "The scripted adapter only runs designated harness integration fixtures",
      );
    }
    if (profile.agent.sandbox === "oci") {
      const { image, podmanStore } = await this.#sandbox.inspect(
        profile,
        signal,
      );
      tools["image"] = image;
      if (podmanStore) tools["podmanStore"] = podmanStore;
    }
    if (profile.agent.adapter === "codex") {
      if (!liveAuthorized)
        throw new EvaluationFault(
          "configuration",
          "LIVE_OPT_IN_REQUIRED",
          "Use --live to authorize live model execution",
        );
      if (profile.agent.sandbox === "oci") {
        const runtime = await this.#codex.inspect(
          profile,
          signal,
          requirements,
        );
        adapterVersion = runtime.version;
        for (const [name, version] of Object.entries(runtime.toolchains))
          tools["agent." + name] = version;
        if (!this.#codex.authenticated)
          throw new EvaluationFault(
            "provider",
            "CODEX_CREDENTIAL_MISSING",
            "Set EVAL_CODEX_API_KEY to a scoped Responses API credential",
          );
      }
    }
    if (
      profile.judge.mode === "promptfoo" &&
      profile.artifacts.visibility === "restricted"
    )
      throw new EvaluationFault(
        "configuration",
        "JUDGE_EVIDENCE_RESTRICTED",
        "Restricted evidence is ineligible for external grading",
      );
    if (
      profile.judge.mode === "promptfoo" &&
      (!liveAuthorized || !this.#judgeAvailable)
    ) {
      throw new EvaluationFault(
        "provider",
        "JUDGE_AUTHORIZATION_MISSING",
        "Model grading requires --live and EVAL_JUDGE_API_KEY",
      );
    }
    if (profile.agent.sandbox === "seatbelt") {
      const result = await this.#process.run({
        executable: "/usr/bin/sandbox-exec",
        args: [
          "-p",
          "(version 1) (allow default) (deny network*)",
          "/usr/bin/true",
        ],
        cwd: tmpdir(),
        env: ManagedProcess.env(tmpdir(), "/usr/bin:/bin"),
        timeoutMs: 2000,
        outputBytes: 1024,
        signal,
      });
      if (result.exit !== 0)
        throw new EvaluationFault(
          "environment",
          "SEATBELT_UNAVAILABLE",
          "The local process policy prevents starting a Seatbelt sandbox",
        );
      tools["seatbelt"] = "profiles-v1";
      tools["node"] = process.version;
      if (profile.agent.adapter === "codex") {
        const runtime = await this.#mac.inspect(profile, signal);
        adapterVersion = runtime.version;
        tools["codexCli"] = runtime.digest;
        tools["codexAuth"] = "chatgpt-login-cache";
        tools["codexNativeIsolation"] =
          "filesystem-network-process-canaries-passed";
      }
    }
    if (profile.agent.sandbox === "oci") {
      Object.assign(
        tools,
        await this.#sandbox.inspectToolchains(profile, requirements, signal),
      );
    }
    if (profile.agent.sandbox !== "portable-trusted") {
      const native =
        profile.agent.sandbox === "seatbelt" &&
        profile.agent.adapter === "codex";
      const probe = [
        ...(native
          ? [
              'import { spawnSync } from "node:child_process";',
              'const child = spawnSync(process.execPath, ["--version"]);',
              'if (child.error?.code !== "EPERM" && child.error?.code !== "EACCES") process.exit(1);',
            ]
          : []),
        'console.log("verification-mount-ready");',
      ].join("\n");
      const verifier = await this.#verification.invoke({
        profile,
        signal,
        input: "",
        resources: undefined,
        files: [SafeFiles.file("probe.mjs", Buffer.from(probe))],
        invocation: { tool: "node", args: ["probe.mjs"] },
      });
      if (
        verifier.exit !== 0 ||
        verifier.stdout.trim() !== "verification-mount-ready"
      ) {
        throw new EvaluationFault(
          "environment",
          "VERIFICATION_ISOLATION_UNVERIFIED",
          "Independent verifier could not read its captured snapshot under the selected isolation policy",
        );
      }
      if (native) tools["nativeNodeIsolation"] = "read-only-no-fork";
    }
    const revision = await this.#process.run({
      executable: "git",
      args: ["rev-parse", "HEAD"],
      cwd: this.#repository,
      env: ManagedProcess.env(
        tmpdir(),
        "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin",
      ),
      timeoutMs: 5000,
      outputBytes: 1024,
      signal,
    });
    const source = await SafeFiles.capture(join(this.#package, "src"), 8388608);
    const compiled = await SafeFiles.capture(
      join(this.#package, "dist"),
      8388608,
    ).catch((error: unknown) => {
      if (SafeFiles.absent(error)) return [];
      throw error;
    });
    const worker = await SafeFiles.capture(
      join(this.#package, "worker"),
      8388608,
    );
    const lock = await SafeFiles.read(
      this.#package,
      "package-lock.json",
      8388608,
    );
    return {
      platform: platform(),
      arch: arch(),
      node: process.version,
      harness: "1.0.0",
      revision: revision.exit === 0 ? revision.stdout.trim() : null,
      implementation: CanonicalJson.digest([
        source,
        compiled,
        worker,
        CanonicalJson.hash(lock),
      ]),
      sandbox: profile.agent.sandbox,
      tools,
      adapterVersion,
      fixtureIsolation:
        profile.agent.sandbox === "portable-trusted"
          ? "trusted-scripted"
          : profile.agent.sandbox,
      bundledSkills:
        profile.agent.adapter === "codex"
          ? "Codex system skills bundled with the pinned CLI may be available"
          : "none",
      requestedModel: profile.agent.model,
      requestedReasoning: profile.agent.reasoning,
    };
  }

  public async run(request: AgentRequest): Promise<AgentResult> {
    if (request.profile.agent.adapter === "scripted")
      return await this.#scripted.run(request);
    return request.profile.agent.sandbox === "seatbelt"
      ? await this.#mac.run(request)
      : await this.#codex.run(request);
  }

  public async reconcile(
    run: RunId,
    profile: Profile,
    environment: Environment,
  ): Promise<void> {
    if (profile.agent.sandbox === "oci")
      await this.#sandbox.reconcile(
        run,
        profile,
        environment.tools["podmanStore"],
      );
  }

  public async abandon(
    run: RunId,
    trial: PlannedTrial,
    attempt: number,
    profile: Profile,
  ): Promise<void> {
    if (profile.agent.adapter === "codex" && profile.agent.sandbox === "oci")
      await this.#codex.remove(
        EvaluationEnvironment.attemptName(run, trial, attempt),
        profile,
        run,
      );
  }
}
