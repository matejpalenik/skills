import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { CodexLogin } from "../../src/feature/execution/infrastructure/codex-login.js";
import { CodexAppServer } from "../../src/feature/execution/infrastructure/codex-app-server.js";
import { CodexEvents } from "../../src/feature/execution/infrastructure/codex-events.js";
import { CodexMacSession } from "../../src/feature/execution/infrastructure/codex-mac-session.js";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import { IsolatedVerifier } from "../../src/feature/grading/infrastructure/isolated-verifier.js";
import { SafeFiles } from "../../src/shared/safe-files.js";

it("stages only an unexpired private ChatGPT login without the refresh token", async () => {
  const home = await mkdtemp(join(tmpdir(), "eeh-login-test-"));
  const auth = join(home, "auth.json");
  const now = 1_800_000_000_000;
  const payload = Buffer.from(
    JSON.stringify({ exp: now / 1000 + 300 }),
  ).toString("base64url");
  const access = "synthetic." + payload + ".signature";
  const id = createHash("sha256").update("unrelated identity").digest("hex");
  const refresh = "synthetic-refresh-token";
  const redactor = new Redactor([]);
  try {
    await writeFile(
      auth,
      JSON.stringify({
        auth_mode: "chatgpt",
        tokens: {
          access_token: access,
          id_token: id,
          refresh_token: refresh,
          account_id: "synthetic-account",
        },
        last_refresh: "2026-01-01T00:00:00Z",
        OPENAI_API_KEY: null,
      }),
      { mode: 0o600 },
    );
    const staged = await CodexLogin.prepare(home, redactor, 60_000, now);
    expect(staged).toContain(access);
    expect(staged).not.toContain(refresh);
    expect(redactor.clean(access + id + refresh)).toBe(
      "[REDACTED][REDACTED][REDACTED]",
    );
    await expect(
      CodexLogin.prepare(home, redactor, 310_000, now),
    ).rejects.toMatchObject({ code: "CODEX_LOGIN_EXPIRES" });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

it("requires the actual enabled custom skill inventory to match the frozen paths", () => {
  const cwd = "/fixture/project";
  const expected = [
    {
      id: "standards",
      path: "/fixture/home/.agents/skills/standards/SKILL.md",
    },
  ];
  const entry = { path: expected[0]?.path, scope: "user", enabled: true };
  const system = {
    path: "/fixture/control/skills/.system/bundled/SKILL.md",
    scope: "system",
    enabled: true,
  };
  expect(
    CodexMacSession.skillIds(
      { data: [{ cwd, skills: [entry, system], errors: [] }] },
      cwd,
      expected,
      "/fixture/control/skills/.system",
    ),
  ).toEqual(["standards"]);
  expect(() =>
    CodexMacSession.skillIds(
      { data: [{ cwd, skills: [entry, system], errors: [] }] },
      cwd,
      [],
      "/fixture/control/skills/.system",
    ),
  ).toThrow(/skill/i);
  expect(() =>
    CodexMacSession.skillIds(
      {
        data: [
          {
            cwd,
            skills: [{ ...system, path: "/host/other/SKILL.md" }],
            errors: [],
          },
        ],
      },
      cwd,
      [],
      "/fixture/control/skills/.system",
    ),
  ).toThrow(/skill/i);
});

it("closes the App Server exchange on an unexpected request for permission", () => {
  const methods: string[] = [];
  let closed = false;
  const server = new CodexAppServer([
    {
      method: "config/read",
      params: () => ({}),
      accept: () => {},
    },
  ]);
  server.open({
    write: (line) => {
      methods.push(line);
    },
    end: () => {
      closed = true;
    },
  });
  server.receive(Buffer.from('{"id":0,"result":{'));
  server.receive(
    Buffer.from(
      '}}\n{"id":42,"method":"item/permissions/requestApproval","params":{}}\n',
    ),
  );
  expect(methods).toHaveLength(3);
  expect(closed).toBe(true);
  expect(server.complete).toBe(false);
  expect(server.failure?.code).toBe("CODEX_SERVER_REQUEST_DENIED");
});

it("counts a Node tool once and retains observed usage from an incomplete turn", () => {
  const events = [
    { type: "thread.started", thread_id: "native-thread" },
    {
      type: "item.completed",
      item: { type: "command_execution", harness_observation: true },
    },
    { type: "item.completed", item: { type: "harness_tool_call" } },
    {
      type: "harness.usage",
      usage: { input_tokens: 60, output_tokens: 4, cached_input_tokens: 10 },
    },
    { type: "turn.failed" },
  ];
  const captured = CodexEvents.capture(
    events.map((event) => JSON.stringify(event)).join("\n"),
    new Redactor([]),
    [],
  );
  expect(captured.usage).toMatchObject({
    commands: 1,
    toolCalls: 1,
    inputTokens: 60,
    outputTokens: 4,
    cachedInputTokens: 10,
  });
  expect(captured.traceComplete).toBe(false);
});

it.skipIf(process.platform !== "darwin")(
  "confirms a Seatbelt startup refusal before treating it as infrastructure failure",
  async () => {
    const runner = new ManagedProcess();
    const run = vi.spyOn(runner, "run");
    const verifier = new IsolatedVerifier(
      new Workspaces(),
      runner,
      new OciSandbox(runner),
      new Redactor([]),
    );
    const profile = Configuration.profile(
      {},
      {},
      { agent: { sandbox: "seatbelt" } },
    );
    const refusal = {
      status: "exited" as const,
      exit: 71,
      signal: null,
      stdout: "",
      stderr: "sandbox-exec: sandbox_apply: Operation not permitted\n",
      durationMs: 1,
    };
    for (const [probe, status] of [
      [refusal, "startup"],
      [
        { ...refusal, exit: 0, stdout: process.version + "\n", stderr: "" },
        "exited",
      ],
      [
        { ...refusal, status: "cancelled", exit: null, stderr: "" },
        "unverified",
      ],
      [{ ...refusal, exit: 1, stderr: "Unrelated Node error" }, "unverified"],
    ] as const) {
      run.mockResolvedValueOnce(refusal).mockResolvedValueOnce(probe);
      const observed = await verifier.invoke({
        profile,
        signal: AbortSignal.timeout(2000),
        files: [SafeFiles.file("observe.mjs", Buffer.from("process.exit(1)"))],
        resources: undefined,
        invocation: { tool: "node", args: ["observe.mjs"] },
        input: "",
      });
      expect(observed).toMatchObject({
        status,
        exit: refusal.exit,
        stderr: refusal.stderr,
      });
      expect(run.mock.lastCall?.[0].args.at(-1)).toBe("--version");
    }
  },
);
