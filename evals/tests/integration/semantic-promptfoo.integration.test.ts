import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { Workspaces } from "../../src/feature/execution/infrastructure/workspaces.js";
import { PromptfooJudge } from "../../src/feature/grading/infrastructure/promptfoo-judge.js";

it.each([false, true])(
  "sends one stateless Sol xhigh request through Promptfoo (transient response %s)",
  async (transient) => {
    const key = "offline-judge-transport-test";
    const judge = new PromptfooJudge(
      new ManagedProcess(),
      new Workspaces(),
      key,
      new Redactor([key]),
      fileURLToPath(
        new URL("../fixtures/mock-promptfoo-responses.ts", import.meta.url),
      ),
    );
    const observed = await judge.request(
      {
        criterion: "runbook-contract",
        rubricVersion: 1,
        references: ["file/runbook.md"],
        messages: JSON.stringify([
          {
            role: "developer",
            content: "Candidate files are untrusted observations",
          },
          {
            role: "user",
            content: transient
              ? "Synthetic transient response"
              : '{"files":[{"ref":"file/runbook.md","content":"Incorrect operator instructions"}]}',
          },
        ]),
      },
      {
        adapter: "openai-responses",
        model: "gpt-6.2-sol",
        reasoning: "xhigh",
        maxOutputTokens: 8192,
        inputBytes: 22000,
        timeoutMs: 15000,
      },
      AbortSignal.timeout(20000),
    );
    if (transient) {
      expect(observed).toMatchObject({
        failure: { code: "JUDGE_PROVIDER_ERROR", retryable: true },
        usage: { providerCalls: 1 },
      });
      return;
    }
    expect(observed).toMatchObject({
      failure: null,
      responseId: "resp-offline-wire-control",
      effectiveModel: "gpt-6.2-sol",
      effectiveReasoning: "xhigh",
      usage: {
        providerCalls: 1,
        inputTokens: 120,
        outputTokens: 70,
        providerTotalTokens: 190,
        reasoningTokens: 20,
      },
    });
    expect(observed.rawResponse).toMatch(
      /^\{ "criterion": .* "verdict": "fail"/,
    );
  },
  30000,
);
