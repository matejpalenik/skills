import assert from "node:assert/strict";
import { z } from "zod";
const fakeKey = "offline-judge-transport-test";
const responsesRequest = z.object({
  model: z.string(),
  reasoning: z.object({ effort: z.string() }),
  max_output_tokens: z.number(),
  store: z.boolean(),
  previous_response_id: z.unknown().optional(),
  background: z.unknown().optional(),
  stream: z.unknown().optional(),
  tools: z.array(z.unknown()),
  tool_choice: z.string(),
  text: z.object({
    format: z.object({
      type: z.string(),
      strict: z.boolean(),
      schema: z.object({ required: z.array(z.string()) }),
    }),
  }),
  input: z.array(z.object({ role: z.string(), content: z.unknown() })),
});
let calls = 0;
globalThis.fetch = (url, request) => {
  calls++;
  const target =
    typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
  assert.equal(target, "https://api.openai.com/v1/responses");
  assert.equal(request?.method, "POST");
  assert.equal(
    new Headers(request?.headers).get("authorization"),
    "Bearer " + fakeKey,
  );
  assert(typeof request?.body === "string");
  const input = responsesRequest.parse(JSON.parse(request.body));
  assert.equal(input.model, "gpt-6.2-sol");
  assert.equal(input.reasoning.effort, "xhigh");
  assert.equal(input.max_output_tokens, 8192);
  assert.equal(input.store, false);
  assert.equal(input.previous_response_id, undefined);
  assert.equal(input.background, undefined);
  assert.equal(input.stream, undefined);
  assert.deepEqual(input.tools, []);
  assert.equal(input.tool_choice, "none");
  assert.equal(input.text.format.type, "json_schema");
  assert.equal(input.text.format.strict, true);
  assert.deepEqual(input.text.format.schema.required.sort(), [
    "criterion",
    "evidence",
    "insufficientEvidence",
    "rationale",
    "rubricVersion",
    "score",
    "verdict",
  ]);
  assert.deepEqual(
    input.input.map(({ role }) => role),
    ["developer", "user"],
  );
  assert.match(JSON.stringify(input.input), /untrusted observations/u);
  assert.doesNotMatch(
    JSON.stringify(input.input),
    /evaluated-model-id|fixture-arm-one/u,
  );

  if (JSON.stringify(input.input).includes("Synthetic transient response"))
    return Promise.resolve(
      Response.json(
        { error: { message: "Synthetic provider failure" } },
        { status: 503 },
      ),
    );
  const raw =
    '{ "criterion": "runbook-contract", "rubricVersion": 1, "verdict": "fail", "score": 0, "evidence": ["file/runbook.md"], "rationale": "The instructions contradict the contract.", "insufficientEvidence": false }';
  return Promise.resolve(
    Response.json({
      id: "resp-offline-wire-control",
      status: "completed",
      model: "gpt-6.2-sol",
      reasoning: { effort: "xhigh" },
      output: [
        {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: raw }],
        },
      ],
      usage: {
        input_tokens: 120,
        output_tokens: 70,
        total_tokens: 190,
        input_tokens_details: { cached_tokens: 0 },
        output_tokens_details: { reasoning_tokens: 20 },
      },
    }),
  );
};

const worker = new URL(
  "../../dist/feature/grading/infrastructure/promptfoo-worker.js",
  import.meta.url,
);
await import(worker.href);
assert.equal(
  calls,
  1,
  "Provider retries must remain under the programme coordinator",
);
