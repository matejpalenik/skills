import { z } from "zod";
import type { Json } from "../../../shared/canonical.js";
import type { Redactor } from "../../evidence/infrastructure/redactor.js";
import type { AgentResult, ExecutionEvent } from "../domain/records.schema.js";
import { ResourceUsage } from "../domain/usage.js";

const object = z.record(z.string(), z.json());
const wire = object.and(z.object({ type: z.string() }));
const tokens = z.number().int().nonnegative();

export class CodexEvents {
  private constructor() {}

  public static capture(
    raw: string,
    redactor: Redactor,
    skills: readonly { readonly id: string; readonly heading: string }[],
  ): Pick<
    AgentResult,
    | "stdout"
    | "traceComplete"
    | "redacted"
    | "events"
    | "session"
    | "usage"
    | "finalResponse"
  > {
    const events: ExecutionEvent[] = [];
    const kept: string[] = [];
    let malformed = false;
    let redacted = false;
    let session: string | null = null;
    let complete = false;
    let finalResponse: string | null = null;
    let usage = ResourceUsage.empty();
    let commands = 0;
    let toolCalls = 0;
    const add = (
      kind: ExecutionEvent["kind"],
      providerType: string,
      details: Record<string, Json>,
    ): void => {
      events.push({
        index: events.length,
        timestamp: new Date().toISOString(),
        kind,
        providerType,
        details,
      });
    };
    for (const line of raw.split(/\r?\n/).filter((entry) => entry.trim())) {
      let value: unknown;
      const clean = redactor.clean(line);
      redacted ||= clean !== line;
      try {
        value = JSON.parse(clean);
      } catch {
        malformed = true;
        kept.push(clean);
        continue;
      }
      const parsed = wire.safeParse(value);
      if (!parsed.success) {
        malformed = true;
        kept.push(clean);
        continue;
      }
      const event = parsed.data;
      const item = object.safeParse(event["item"]);
      if (item.success && item.data["type"] === "reasoning") {
        redacted = true;
        continue;
      }
      kept.push(clean);
      switch (event.type) {
        case "thread.started":
          session =
            typeof event["thread_id"] === "string" ? event["thread_id"] : null;
          add("session-start", event.type, { session });
          break;
        case "harness.usage":
        case "turn.completed": {
          const ended = event.type === "turn.completed";
          complete ||= ended;
          const values = object.safeParse(event["usage"]);
          if (values.success) {
            usage = {
              ...usage,
              turns: ended ? (usage.turns ?? 0) + 1 : usage.turns,
              inputTokens:
                tokens.safeParse(values.data["input_tokens"]).data ?? null,
              outputTokens:
                tokens.safeParse(values.data["output_tokens"]).data ?? null,
              cachedInputTokens:
                tokens.safeParse(values.data["cached_input_tokens"]).data ??
                null,
              reasoningTokens:
                tokens.safeParse(values.data["reasoning_output_tokens"]).data ??
                null,
              providerTotalTokens:
                tokens.safeParse(values.data["total_tokens"]).data ?? null,
            };
          }
          add("usage", event.type, {
            ...usage,
            reasoningTokens: usage.reasoningTokens ?? null,
            providerTotalTokens: usage.providerTotalTokens ?? null,
            providerCalls: usage.providerCalls ?? null,
          });
          if (ended)
            add("session-complete", event.type, { status: "completed" });
          break;
        }
        case "turn.failed":
        case "error":
          add("error", event.type, event);
          break;
        case "harness.skill-read":
          add("skill-access", event.type, event);
          break;
        case "item.started":
        case "item.updated":
        case "item.completed":
          if (!item.success) {
            malformed = true;
            break;
          }
          if (item.data["type"] === "agent_message") {
            if (
              event.type === "item.completed" &&
              typeof item.data["text"] === "string"
            )
              finalResponse = item.data["text"];
            add("message", event.type, item.data);
            break;
          }
          if (item.data["type"] === "command_execution") {
            add(
              event.type === "item.started"
                ? "tool-request"
                : event.type === "item.completed"
                  ? "command"
                  : "extension",
              event.type,
              item.data,
            );
            if (event.type === "item.completed") {
              commands += 1;
              if (item.data["harness_observation"] !== true) toolCalls += 1;
              const command = item.data["command"];
              const output = item.data["aggregated_output"];
              if (
                item.data["exit_code"] === 0 &&
                typeof command === "string" &&
                typeof output === "string"
              ) {
                for (const skill of skills) {
                  if (
                    command.includes(
                      "/.agents/skills/" + skill.id + "/SKILL.md",
                    ) &&
                    output.includes(skill.heading)
                  ) {
                    add("skill-access", event.type, {
                      skill: skill.id,
                      observation: "successful-command-with-manifest-heading",
                    });
                  }
                }
              }
            }
            break;
          }
          if (item.data["type"] === "file_change") {
            add("file", event.type, item.data);
            break;
          }
          if (
            item.data["type"] === "mcp_tool_call" ||
            item.data["type"] === "harness_tool_call" ||
            item.data["type"] === "web_search"
          ) {
            if (event.type === "item.completed") toolCalls += 1;
            add(
              event.type === "item.completed" ? "tool-result" : "tool-request",
              event.type,
              item.data,
            );
            break;
          }
          add("extension", event.type, item.data);
          break;
        default:
          add("extension", event.type, event);
      }
    }
    return {
      stdout: kept.join("\n") + (kept.length ? "\n" : ""),
      redacted,
      events,
      session,
      usage: { ...usage, commands, toolCalls },
      finalResponse,
      traceComplete: session !== null && complete && !malformed,
    };
  }
}
