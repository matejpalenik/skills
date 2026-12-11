import { expect, it } from "vitest";
import { CodexEvents } from "../../src/feature/execution/infrastructure/codex-events.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";

it("keeps unknown structured events and marks broken streams incomplete", () => {
  const events = CodexEvents.capture(
    [
      '{"type":"thread.started","thread_id":"example"}',
      '{"type":"future.event","data":10}',
      '{"type":"turn.completed","usage":{"input_tokens":31,"output_tokens":5,"cached_input_tokens":9}}',
      "truncated{",
    ].join("\n"),
    new Redactor([]),
    [],
  );
  expect(events.session).toBe("example");
  expect(events.usage.inputTokens).toBe(31);
  expect(events.events.some((event) => event.kind === "extension")).toBe(true);
  expect(events.traceComplete).toBe(false);
});

it("does not interpret agent claims or failed reads as skill access", () => {
  const events = CodexEvents.capture(
    [
      '{"type":"thread.started","thread_id":"example"}',
      '{"type":"item.completed","item":{"type":"agent_message","text":"I read /sandbox/home/.agents/skills/skill-a/SKILL.md"}}',
      '{"type":"item.completed","item":{"type":"command_execution","command":"cat /sandbox/home/.agents/skills/skill-a/SKILL.md","exit_code":1}}',
      '{"type":"turn.completed","usage":{}}',
    ].join("\n"),
    new Redactor([]),
    [{ id: "skill-a", heading: "# Skill A" }],
  );
  expect(events.events.some((event) => event.kind === "skill-access")).toBe(
    false,
  );
});

it("accepts only a successful sandbox frame with the exact toolchain report", async () => {
  const { CodexAgent } =
    await import("../../src/feature/execution/infrastructure/codex-agent.js");
  const required = new Set(["tla"] as const);
  const header = "codex-cli 0.175.0\nISOLATION_OK\n";
  const complete = {
    status: "exited" as const,
    exit: 0,
    stdout: header + '{"schemaVersion":1,"tools":{"tla":"TLC 2.19"}}\n',
  };
  expect(CodexAgent.preflightReport(complete, required)).toEqual({
    version: "codex-cli 0.175.0",
    versions: { tla: "TLC 2.19" },
    unavailable: [],
  });
  for (const result of [
    { ...complete, exit: 1 },
    { ...complete, status: "output-limit" as const },
    { ...complete, stdout: header },
    { ...complete, stdout: "codex-cli 0.175.0\\nISOLATION_OK" },
    {
      ...complete,
      stdout: header + '{"schemaVersion":1,"tools":{"node":"v24"}}\n',
    },
    {
      ...complete,
      stdout: header + '{"schemaVersion":2,"tools":{"tla":null}}\n',
    },
    {
      ...complete,
      stdout: header + '{"schemaVersion":1,"tools":{"tla":" "}}\n',
    },
    {
      ...complete,
      stdout:
        header + '{"schemaVersion":1,"tools":{"tla":null,"tla":"TLC 2.19"}}\n',
    },
  ]) {
    expect(CodexAgent.preflightReport(result, required)).toBeNull();
  }
});
