import { cache, loadApiProvider } from "promptfoo";
import { z } from "zod";
import { positive } from "../../../shared/identifiers.js";
import {
  semanticJudgeSchema,
  semanticReasoning,
} from "../../experiment/domain/semantic-policy.schema.js";
import { SemanticJudgment } from "../domain/semantic-judgment.js";
import { PromptfooJudge } from "./promptfoo-judge.js";

const chatInput = z.strictObject({
  model: z.string().regex(/^[A-Za-z0-9._-]+$/),
  maximumTokens: positive,
  criterion: z.string().min(1),
  references: z.array(z.string().min(1)).min(1),
  system: z.string(),
  evidence: z.string(),
});
const semanticInput = z.strictObject({
  protocol: z.literal("semantic-v1"),
  settings: semanticJudgeSchema,
  messages: z.string(),
  criterion: z.string().min(1),
  rubricVersion: positive,
  references: z.array(z.string().min(1)).max(200),
});
const requestSchema = z.union([chatInput, semanticInput]);
const providerMetadata = z.object({
  model: z.string().optional(),
  provider: z.object({ model: z.string().optional() }).optional(),
  http: z.object({ status: z.number().optional() }).optional(),
});
const responsesPayload = z.object({
  id: z.string().optional(),
  model: z.string().optional(),
  status: z.string().optional(),
  reasoning: z
    .object({ effort: semanticReasoning.nullable().optional() })
    .nullish(),
  output: z
    .array(
      z.object({
        type: z.string(),
        role: z.string().optional(),
        content: z
          .array(
            z.object({
              type: z.string(),
              text: z.string().optional(),
              refusal: z.string().optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
});

class JudgeWorker {
  public static async run() {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin as AsyncIterable<Buffer>)
      chunks.push(chunk);
    const request = requestSchema.parse(
      JSON.parse(Buffer.concat(chunks).toString("utf8")),
    );
    cache.disableCache();
    const semantic = "settings" in request;
    const model = semantic ? request.settings.model : request.model;
    const structured = {
      type: "json_schema",
      json_schema: {
        name: "engineering_criterion",
        strict: true,
        schema: semantic
          ? SemanticJudgment.responseSchema(
              request.criterion,
              request.rubricVersion,
              request.references,
            )
          : PromptfooJudge.responseSchema(
              request.criterion,
              request.references,
            ),
      },
    };
    const provider = await loadApiProvider(
      (semantic ? "openai:responses:" : "openai:chat:") + model,
      {
        options: {
          config: {
            apiBaseUrl: "https://api.openai.com/v1",
            maxRetries: 0,
            store: false,
            response_format: structured,
            ...(semantic
              ? {
                  max_output_tokens: request.settings.maxOutputTokens,
                  reasoning: { effort: request.settings.reasoning },
                  omitDefaults: true,
                  showThinking: false,
                  tools: [],
                  tool_choice: "none",
                  truncation: "disabled",
                }
              : {
                  max_tokens: request.maximumTokens,
                  max_completion_tokens: request.maximumTokens,
                  showThinking: false,
                }),
          },
        },
      },
    );
    try {
      const prompt = semantic
        ? request.messages
        : JSON.stringify([
            { role: "system", content: request.system },
            { role: "user", content: request.evidence },
          ]);
      const result = await provider.callApi(prompt, {
        prompt: { raw: prompt, label: "assessment" },
        vars: {},
        isGrading: true,
        bustCache: true,
      });
      const metadata = providerMetadata.safeParse(result.metadata).data;
      const response = semantic
        ? responsesPayload.safeParse(result.raw).data
        : undefined;
      const assistant =
        response?.output?.filter(
          ({ type, role }) => type === "message" && role === "assistant",
        ) ?? [];
      const chunks = assistant.flatMap(({ content }) =>
        (content ?? []).flatMap((part) =>
          part.type === "output_text" && part.text !== undefined
            ? [part.text]
            : part.type === "refusal" && part.refusal !== undefined
              ? [part.refusal]
              : [],
        ),
      );
      const status = metadata?.http?.status;
      const unusable =
        semantic &&
        (result.isRefusal ||
          result.cached ||
          response?.status !== "completed" ||
          assistant.length !== 1 ||
          chunks.length !== 1 ||
          response.output?.some(
            ({ type }) => type !== "message" && type !== "reasoning",
          ));
      const providerOutput: unknown = result.output;
      process.stdout.write(
        "EVAL_JUDGE " +
          JSON.stringify({
            output: semantic ? null : (providerOutput ?? null),
            error:
              result.error || unusable
                ? "Provider did not return a usable assessment"
                : null,
            effective: semantic
              ? (response?.model ?? null)
              : (metadata?.model ?? metadata?.provider?.model ?? null),
            ...PromptfooJudge.providerUsage(result.tokenUsage),
            ...(semantic
              ? {
                  responseId: response?.id ?? null,
                  reasoning: response?.reasoning?.effort ?? null,
                  rawResponse: chunks.length
                    ? chunks.join("\n")
                    : typeof providerOutput === "string"
                      ? providerOutput
                      : null,
                  costMicros:
                    typeof result.cost === "number" &&
                    Number.isFinite(result.cost) &&
                    result.cost >= 0
                      ? Math.ceil(result.cost * 1_000_000)
                      : null,
                  retryable:
                    !result.isRefusal &&
                    (status === undefined ||
                      status === 0 ||
                      status === 408 ||
                      status === 409 ||
                      status === 429 ||
                      status >= 500 ||
                      (status === 200 && unusable)),
                }
              : {}),
          }) +
          "\n",
      );
    } finally {
      await provider.cleanup?.();
    }
  }
}

try {
  await JudgeWorker.run();
} catch {
  process.stderr.write(
    "Promptfoo judge worker failed to initialize or complete the request\n",
  );
  process.exitCode = 70;
}
