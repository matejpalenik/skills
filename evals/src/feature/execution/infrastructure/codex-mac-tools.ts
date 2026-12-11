import { isAbsolute, join, relative } from "node:path";
import { z } from "zod";
import type { Json } from "../../../shared/canonical.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import type { SecretRedaction } from "../../evidence/application/artifacts.port.js";
import type { CommandVerifier } from "../../grading/application/grader-ports.js";
import { relativePath } from "../../../shared/identifiers.js";
import type { AgentRequest } from "../application/ports.js";

const read = z.strictObject({ path: z.string().min(1).max(2048) });
const node = z.strictObject({
  path: relativePath,
  mode: z.enum(["run", "test", "check"]),
  stdin: z.string().max(16384),
});

export interface MacToolResult {
  readonly success: boolean;
  readonly text: string;
  readonly skill?: string;
  readonly command?: string;
  readonly exit?: number | null;
}

export class CodexMacTools {
  readonly #request: AgentRequest;
  readonly #runner: CommandVerifier;
  readonly #redaction: SecretRedaction;

  public constructor(
    request: AgentRequest,
    runner: CommandVerifier,
    redaction: SecretRedaction,
  ) {
    this.#request = request;
    this.#runner = runner;
    this.#redaction = redaction;
  }

  public static get definitions(): Json[] {
    return [
      {
        type: "function",
        name: "eval_list_files",
        description:
          "List candidate workspace files. Use apply_patch to edit workspace files.",
        inputSchema: z.json().parse(z.toJSONSchema(z.strictObject({}))),
      },
      {
        type: "function",
        name: "eval_read_file",
        description:
          "Read a UTF-8 file from the workspace or a supplied skill by path.",
        inputSchema: z.json().parse(z.toJSONSchema(read)),
      },
      {
        type: "function",
        name: "eval_run_node",
        description:
          "Execute a candidate Node script, run it as a node:test suite, or check its syntax. Run in an isolated read-only snapshot with no network or other processes. Pass an empty stdin string when unused.",
        inputSchema: z.json().parse(z.toJSONSchema(node)),
      },
    ];
  }

  public async invoke(
    tool: string,
    value: unknown,
    signal: AbortSignal,
  ): Promise<MacToolResult> {
    try {
      signal.throwIfAborted();
      const { project } = this.#request.workspace;
      if (tool === "eval_list_files") {
        const files = await SafeFiles.capture(
          project,
          this.#request.profile.limit.workspaceBytes,
        );
        return {
          success: true,
          text: this.#redaction
            .clean(files.map(({ path }) => path).join("\n"))
            .slice(0, 16384),
        };
      }
      if (tool === "eval_read_file")
        return await this.#read(read.parse(value).path);
      if (tool === "eval_run_node") {
        const { path, stdin, mode } = node.parse(value);
        const files = await SafeFiles.capture(
          project,
          this.#request.profile.limit.workspaceBytes,
        );
        if (!files.some((file) => file.path === path))
          return {
            success: false,
            text: "The script must be a regular file in the workspace.",
          };
        const args = [
          ...(mode === "test"
            ? ["--test", "--test-isolation=none"]
            : mode === "check"
              ? ["--check"]
              : []),
          "@project/" + path,
        ];
        const profile = this.#request.profile;
        const observed = await this.#runner.invoke({
          profile: {
            ...profile,
            limit: { ...profile.limit, graderMs: 10000, outputBytes: 16384 },
          },
          files,
          resources: undefined,
          owner: this.#request.run,
          signal,
          input: stdin,
          invocation: { tool: "node", args },
        });
        return {
          success: observed.status === "exited" && observed.exit === 0,
          text: this.#redaction.clean(
            JSON.stringify({
              status: observed.status,
              exit: observed.exit,
              stdout: observed.stdout,
              stderr: observed.stderr,
            }),
          ),
          command: "node " + args.join(" "),
          exit: observed.exit,
        };
      }
      return { success: false, text: "Unknown evaluation tool." };
    } catch {
      return {
        success: false,
        text: "The tool could not access the requested workspace data.",
      };
    }
  }

  async #read(path: string): Promise<MacToolResult> {
    const workspace = this.#request.workspace;
    const projectPath = isAbsolute(path)
      ? relative(workspace.project, path)
      : path;
    if (relativePath.safeParse(projectPath).success) {
      const content = await SafeFiles.read(
        workspace.project,
        projectPath,
        65536,
      );
      return {
        success: true,
        text: this.#redaction.clean(
          new TextDecoder("utf-8", { fatal: true }).decode(content),
        ),
      };
    }
    for (const { id } of this.#request.skills) {
      const root = join(workspace.home, ".agents", "skills", id);
      const childPath = relative(root, path);
      if (isAbsolute(path) && relativePath.safeParse(childPath).success) {
        const content = await SafeFiles.read(root, childPath, 65536);
        return {
          success: true,
          text: this.#redaction.clean(
            new TextDecoder("utf-8", { fatal: true }).decode(content),
          ),
          ...(childPath === "SKILL.md" ? { skill: id } : {}),
        };
      }
    }
    return {
      success: false,
      text: "Path is outside the workspace and supplied skills.",
    };
  }
}
