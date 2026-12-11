import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { SafeFiles } from "../../../shared/safe-files.js";
import type { SkillSnapshot } from "../../experiment/domain/plan.schema.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import type { Workspace } from "../application/ports.js";
import { CodexMacSession } from "./codex-mac-session.js";
import { ManagedProcess } from "./managed-process.js";

export class CodexMacWorkspace {
  public readonly control: string;
  public readonly temporary: string;
  public readonly env: Readonly<Record<string, string>>;
  public readonly skills: readonly {
    readonly id: string;
    readonly path: string;
  }[];

  private constructor(
    workspace: Workspace,
    node: string,
    ids: readonly string[],
  ) {
    this.control = join(workspace.root, "control");
    this.temporary = join(workspace.root, "tmp");
    this.env = {
      ...ManagedProcess.env(workspace.home, dirname(node) + ":/usr/bin:/bin"),
      TMPDIR: this.temporary,
      CODEX_HOME: this.control,
      XDG_CONFIG_HOME: join(this.control, "config"),
      XDG_DATA_HOME: join(this.control, "data"),
      XDG_CACHE_HOME: join(this.control, "cache"),
      SHELL: "/bin/bash",
      NO_COLOR: "1",
    };
    this.skills = ids.map((id) => ({
      id,
      path: join(workspace.home, ".agents", "skills", id, "SKILL.md"),
    }));
  }

  public static async prepare(
    workspace: Workspace,
    profile: Profile,
    node: string,
    skills: readonly Pick<SkillSnapshot, "id" | "files">[],
    auth: string,
  ): Promise<CodexMacWorkspace> {
    const runtime = new CodexMacWorkspace(
      workspace,
      node,
      skills.map(({ id }) => id),
    );
    const skillRoot = join(workspace.home, ".agents", "skills");
    for (const dir of [runtime.control, runtime.temporary, skillRoot])
      await mkdir(dir, { mode: 0o700, recursive: true });
    for (const skill of skills) {
      await SafeFiles.materialize(
        SafeFiles.resolve(skillRoot, skill.id),
        skill.files,
      );
    }
    const policy = CodexMacSession.permissions;
    const config = [
      'approval_policy = "never"',
      "allow_login_shell = false",
      "default_permissions = " + JSON.stringify(policy),
      'cli_auth_credentials_store = "file"',
      'chatgpt_base_url = "https://chatgpt.com/backend-api/"',
      'model_provider = "openai"',
      'web_search = "disabled"',
      "check_for_update_on_startup = false",
      ...(profile.agent.reasoning
        ? [
            "model_reasoning_effort = " +
              JSON.stringify(profile.agent.reasoning),
          ]
        : []),
      "[analytics]",
      "enabled = false",
      "[otel]",
      'exporter = "none"',
      'trace_exporter = "none"',
      'metrics_exporter = "none"',
      "[agents]",
      "enabled = false",
      "[features]",
      ...CodexMacSession.disabledFeatures.map(
        (feature) => feature + " = false",
      ),
      "[shell_environment_policy]",
      'inherit = "none"',
      "[shell_environment_policy.set]",
      "HOME = " + JSON.stringify(workspace.home),
      "PATH = " + JSON.stringify(runtime.env["PATH"]),
      "TMPDIR = " + JSON.stringify(runtime.temporary),
      'LANG = "C.UTF-8"',
      'TZ = "UTC"',
      "[permissions." + policy + ".filesystem]",
      '":root" = "deny"',
      '":minimal" = "read"',
      '":slash_tmp" = "deny"',
      '"/System/Library/OpenSSL/openssl.cnf" = "read"',
      JSON.stringify(runtime.control) + ' = "deny"',
      JSON.stringify(skillRoot) + ' = "read"',
      JSON.stringify(node) + ' = "read"',
      JSON.stringify(workspace.project) + ' = "write"',
      JSON.stringify(runtime.temporary) + ' = "write"',
      ...[".agents", ".aws", ".codex", ".git"].map(
        (name) => JSON.stringify(join(workspace.project, name)) + ' = "deny"',
      ),
      "[permissions." + policy + ".network]",
      "enabled = false",
    ].join("\n");
    await writeFile(join(runtime.control, "config.toml"), config, {
      flag: "wx",
      mode: 0o600,
    });
    await writeFile(join(runtime.control, "auth.json"), auth, {
      flag: "wx",
      mode: 0o600,
    });
    return runtime;
  }
}
