import { isAbsolute, join, relative, sep } from "node:path";
import { z } from "zod";
import type { Json } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import type { AgentRequest } from "../application/ports.js";
import { CodexAppServer } from "./codex-app-server.js";
import type { CodexRequest } from "./codex-app-server.js";
import { CodexMacTools } from "./codex-mac-tools.js";

const inventory = z.object({
  data: z
    .array(
      z.object({
        cwd: z.string(),
        skills: z.array(
          z.object({
            path: z.string(),
            scope: z.string(),
            enabled: z.boolean(),
          }),
        ),
        errors: z.array(z.unknown()),
      }),
    )
    .length(1),
});
const started = z.object({
  thread: z.object({ id: z.string().min(1), ephemeral: z.literal(true) }),
  model: z.string().min(1),
  modelProvider: z.literal("openai"),
  reasoningEffort: z.string().nullable(),
  cwd: z.string(),
  instructionSources: z.array(z.string()),
  approvalPolicy: z.literal("never"),
  activePermissionProfile: z.object({
    id: z.literal("engineering-evaluation"),
    extends: z.null(),
  }),
});
const turn = z.object({
  turn: z.object({ id: z.string(), status: z.string() }),
});
const configuration = z.object({
  config: z.object({
    default_permissions: z.literal("engineering-evaluation"),
    approval_policy: z.literal("never"),
    web_search: z.literal("disabled"),
    chatgpt_base_url: z.literal("https://chatgpt.com/backend-api/"),
    model_provider: z.literal("openai"),
    model_catalog_json: z.null().optional(),
    openai_base_url: z.null().optional(),
    otel: z.object({
      exporter: z.literal("none"),
      trace_exporter: z.literal("none"),
      metrics_exporter: z.literal("none"),
      headers_helper: z.null().optional(),
    }),
    instructions: z.null().optional(),
    developer_instructions: z.null().optional(),
    mcp_servers: z.record(z.string(), z.json()).nullish(),
    features: z.record(z.string(), z.json()),
    agents: z.object({ enabled: z.literal(false) }),
  }),
});
const toolCall = z.object({
  threadId: z.string(),
  turnId: z.string(),
  namespace: z.null().optional(),
  tool: z.enum(["eval_list_files", "eval_read_file", "eval_run_node"]),
  arguments: z.json(),
});
const item = z.record(z.string(), z.json()).and(z.object({ type: z.string() }));
const usage = z.object({
  tokenUsage: z.object({
    total: z.object({
      inputTokens: z.number().int().nonnegative(),
      cachedInputTokens: z.number().int().nonnegative(),
      outputTokens: z.number().int().nonnegative(),
      reasoningOutputTokens: z.number().int().nonnegative().optional(),
      totalTokens: z.number().int().nonnegative().optional(),
    }),
  }),
});

interface ExpectedSkill {
  readonly id: string;
  readonly path: string;
}

export class CodexMacSession {
  public static readonly permissions = "engineering-evaluation";
  public static readonly disabledFeatures = Object.freeze([
    "apps",
    "browser_use",
    "browser_use_external",
    "browser_use_full_cdp_access",
    "code_mode",
    "code_mode_only",
    "computer_use",
    "goals",
    "hooks",
    "image_generation",
    "in_app_browser",
    "memories",
    "multi_agent_v2",
    "network_proxy",
    "plugins",
    "remote_plugin",
    "request_permissions_tool",
    "respect_system_proxy",
    "shell_snapshot",
    "shell_tool",
    "skill_mcp_dependency_install",
    "standalone_web_search",
    "system_proxy_fallback",
    "unified_exec",
    "unified_exec_tty",
    "view_image",
  ]);
  static readonly #forbiddenItems = new Set([
    "commandExecution",
    "mcpToolCall",
    "webSearch",
    "collabAgentToolCall",
    "subAgentActivity",
    "imageView",
    "imageGeneration",
  ]);
  readonly #wire: Record<string, Json>[] = [];
  #id: string | null = null;
  #turn: string | null = null;
  #tokens: Record<string, Json> | null = null;
  #model: string | null = null;
  #reasoning: string | null = null;
  #succeeded = false;
  public readonly exchange: CodexAppServer;

  public constructor(
    request: AgentRequest,
    control: string,
    expected: readonly ExpectedSkill[],
    tools: CodexMacTools,
    signal: AbortSignal,
  ) {
    const cwd = request.workspace.project;
    this.exchange = new CodexAppServer(
      [
        CodexMacSession.configuration(cwd),
        CodexMacSession.inventory(cwd, expected, control, (available) => {
          this.#wire.push({
            type: "harness.skills",
            available: [...available],
          });
        }),
        {
          method: "thread/start",
          params: () => ({
            cwd,
            model: request.profile.agent.model,
            allowProviderModelFallback: false,
            approvalPolicy: "never",
            permissions: CodexMacSession.permissions,
            ephemeral: true,
            dynamicTools: CodexMacTools.definitions,
          }),
          accept: (result) => {
            const thread = started.safeParse(result);
            if (
              !thread.success ||
              thread.data.cwd !== cwd ||
              thread.data.model !== request.profile.agent.model ||
              (request.profile.agent.reasoning !== null &&
                thread.data.reasoningEffort !==
                  request.profile.agent.reasoning) ||
              thread.data.instructionSources.some(
                (path) => !CodexMacSession.#within(cwd, path),
              )
            ) {
              throw new EvaluationFault(
                "environment",
                "CODEX_THREAD_POLICY_MISMATCH",
                "Codex thread did not resolve the declared model, permissions and workspace instructions",
              );
            }
            this.#id = thread.data.thread.id;
            this.#model = thread.data.model;
            this.#reasoning = thread.data.reasoningEffort;
            this.#wire.push({
              type: "thread.started",
              thread_id: this.#id,
              model: this.#model,
              reasoning_effort: this.#reasoning,
            });
          },
        },
        {
          method: "mcpServerStatus/list",
          params: () => ({ threadId: this.#id, detail: "toolsAndAuthOnly" }),
          accept: (result) => {
            if (
              !z
                .object({
                  data: z.array(z.unknown()).length(0),
                  nextCursor: z.null(),
                })
                .safeParse(result).success
            )
              throw new EvaluationFault(
                "environment",
                "NATIVE_CODEX_MCP_ENABLED",
                "The trial resolved an unexpected MCP server",
              );
          },
        },
        {
          method: "turn/start",
          params: () => ({
            threadId: this.#id,
            input: [
              { type: "text", text: request.task, text_elements: [] },
              ...(request.trial.routing === "explicit"
                ? expected.map(({ id, path }) => ({
                    type: "skill",
                    name: id,
                    path,
                  }))
                : []),
            ],
          }),
          accept: (result) => {
            this.#turn = turn.parse(result).turn.id;
          },
        },
      ],
      (method, params) => this.#observe(method, params),
      async (_method, params) => {
        const call = toolCall.parse(params);
        if (call.threadId !== this.#id || call.turnId !== this.#turn) {
          throw new EvaluationFault(
            "environment",
            "NATIVE_CODEX_TOOL_SCOPE",
            "App Server requested a tool outside the current trial",
          );
        }
        const result = await tools.invoke(call.tool, call.arguments, signal);
        if (result.skill)
          this.#wire.push({ type: "harness.skill-read", skill: result.skill });
        if (result.command)
          this.#wire.push({
            type: "item.completed",
            item: {
              type: "command_execution",
              command: result.command,
              exit_code: result.exit ?? null,
              aggregated_output: result.text,
              harness_observation: true,
            },
          });
        return {
          success: result.success,
          contentItems: [{ type: "inputText", text: result.text }],
        };
      },
    );
  }

  public get effectiveModel(): string | null {
    return this.#succeeded ? this.#model : null;
  }

  public get effectiveReasoning(): string | null {
    return this.#succeeded ? this.#reasoning : null;
  }

  public get succeeded(): boolean {
    return this.#succeeded;
  }

  public get normalized(): string {
    const observed =
      !this.#succeeded && this.#tokens
        ? [...this.#wire, { type: "harness.usage", usage: this.#tokens }]
        : this.#wire;
    return observed.map((entry) => JSON.stringify(entry)).join("\n");
  }

  public static inventory(
    cwd: string,
    expected: readonly ExpectedSkill[],
    control: string,
    accept: (available: readonly string[]) => void,
  ): CodexRequest {
    return {
      method: "skills/list",
      params: () => ({ cwds: [cwd], forceReload: true }),
      accept: (result) =>
        accept(
          this.skillIds(
            result,
            cwd,
            expected,
            join(control, "skills", ".system"),
          ),
        ),
    };
  }

  public static configuration(cwd: string): CodexRequest {
    return {
      method: "config/read",
      params: () => ({ cwd, includeLayers: false }),
      accept: (result) => {
        const config = configuration.safeParse(result).data?.config;
        if (
          !config ||
          Object.keys(config.mcp_servers ?? {}).length ||
          CodexMacSession.disabledFeatures.some(
            (name) => config.features[name] !== false,
          )
        ) {
          throw new EvaluationFault(
            "environment",
            "NATIVE_CODEX_CONFIG_MISMATCH",
            "Resolved Codex configuration did not verify the unattended and restricted tool policy",
          );
        }
      },
    };
  }

  public static skillIds(
    result: unknown,
    cwd: string,
    expected: readonly ExpectedSkill[],
    bundledRoot: string,
  ): string[] {
    const listing = inventory.safeParse(result).data?.data[0];
    const mismatch = new EvaluationFault(
      "environment",
      "SKILL_EXPOSURE_MISMATCH",
      "Codex skill discovery differs from the frozen custom skill inventory",
    );
    if (!listing || listing.cwd !== cwd || listing.errors.length > 0)
      throw mismatch;
    const pending = new Map(expected.map(({ path, id }) => [path, id]));
    for (const found of listing.skills) {
      if (found.scope === "system" && this.#within(bundledRoot, found.path))
        continue;
      if (
        found.scope !== "user" ||
        !found.enabled ||
        !pending.delete(found.path)
      )
        throw mismatch;
    }
    if (pending.size) throw mismatch;
    return expected.map(({ id }) => id).sort();
  }

  public static transcript(raw: string): string {
    // Drop known reasoning notifications and messages that can contain nested
    // reasoning items. Retain the permitted original App Server events.
    return raw
      .split("\n")
      .filter((line) => {
        if (!line.trim()) return false;
        try {
          const event = z
            .object({
              method: z.string().optional(),
              params: z
                .object({ item: z.object({ type: z.string() }).optional() })
                .optional(),
            })
            .safeParse(JSON.parse(line)).data;
          if (!event?.method) return false;
          return (
            !event.method.startsWith("item/reasoning") &&
            !event.method.startsWith("rawResponse") &&
            event.method !== "turn/completed" &&
            event.params?.item?.type !== "reasoning"
          );
        } catch {
          return false;
        }
      })
      .join("\n");
  }

  #observe(method: string, params: Record<string, Json>): boolean {
    if (!this.#id || params["threadId"] !== this.#id) return false;
    if (method === "model/rerouted") {
      throw new EvaluationFault(
        "provider",
        "CODEX_MODEL_REROUTED",
        "Codex reported a different model during the trial",
      );
    }
    if (method === "turn/completed") {
      const observed = turn.parse(params).turn;
      if (observed.id !== this.#turn) return false;
      this.#succeeded = observed.status === "completed";
      this.#wire.push(
        this.#succeeded
          ? { type: "turn.completed", usage: this.#tokens }
          : { type: "turn.failed", status: observed.status },
      );
      return true;
    }
    if (params["turnId"] !== this.#turn) return false;
    if (method === "thread/tokenUsage/updated") {
      const tokens = usage.parse(params).tokenUsage.total;
      this.#tokens = {
        input_tokens: tokens.inputTokens,
        output_tokens: tokens.outputTokens,
        cached_input_tokens: tokens.cachedInputTokens,
        reasoning_output_tokens: tokens.reasoningOutputTokens ?? null,
        total_tokens: tokens.totalTokens ?? null,
      };
    } else if (method === "item/started" || method === "item/completed") {
      const value = item.parse(params["item"]);
      if (CodexMacSession.#forbiddenItems.has(value.type))
        throw new EvaluationFault(
          "environment",
          "NATIVE_CODEX_FORBIDDEN_TOOL",
          "Codex used a tool outside the native evaluation policy",
        );
      if (value.type !== "reasoning")
        this.#wire.push({
          type: method.replace("/", "."),
          item: CodexMacSession.#normalizedItem(value),
        });
    } else if (method === "error") {
      this.#wire.push({ type: "error", ...params });
    } else {
      this.#wire.push({ type: method });
    }
    return false;
  }

  static #normalizedItem(
    value: Record<string, Json> & { type: string },
  ): Record<string, Json> {
    switch (value.type) {
      case "agentMessage":
        return { ...value, type: "agent_message" };
      case "fileChange":
        return { ...value, type: "file_change" };
      case "dynamicToolCall":
        return { ...value, type: "harness_tool_call" };
      default:
        return value;
    }
  }

  static #within(root: string, path: string): boolean {
    if (!isAbsolute(path)) return false;
    const child = relative(root, path);
    return Boolean(
      child &&
      child !== ".." &&
      !child.startsWith(".." + sep) &&
      !isAbsolute(child),
    );
  }
}
