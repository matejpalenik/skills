import { cache, loadApiProvider } from "promptfoo";
import { z } from "zod";
import { PromptfooJudge } from "./promptfoo-judge.js";

const requestSchema = z.strictObject({
  model: z.string().regex(/^[A-Za-z0-9._-]+$/),
  maximumTokens: z.number().int().positive(),
  criterion: z.string().min(1),
  references: z.array(z.string().min(1)).min(1),
  system: z.string(),
  evidence: z.string(),
});

try {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin as AsyncIterable<Buffer>)
    chunks.push(chunk);
  const request = requestSchema.parse(
    JSON.parse(Buffer.concat(chunks).toString("utf8")),
  );
  cache.disableCache();
  const schema = PromptfooJudge.responseSchema(
    request.criterion,
    request.references,
  );
  const provider = await loadApiProvider("openai:chat:" + request.model, {
    options: {
      config: {
        apiBaseUrl: "https://api.openai.com/v1",
        maxRetries: 0,
        max_tokens: request.maximumTokens,
        max_completion_tokens: request.maximumTokens,
        showThinking: false,
        store: false,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "engineering_criterion",
            strict: true,
            schema,
          },
        },
      },
    },
  });
  try {
    const prompt = JSON.stringify([
      { role: "system", content: request.system },
      { role: "user", content: request.evidence },
    ]);
    const result = await provider.callApi(prompt, {
      prompt: { raw: prompt, label: "assessment" },
      vars: {},
      isGrading: true,
      bustCache: true,
    });
    const usage = result.tokenUsage;
    const metadata = z
      .object({
        model: z.string().optional(),
        provider: z.object({ model: z.string().optional() }).optional(),
      })
      .safeParse(result.metadata);
    process.stdout.write(
      "EVAL_JUDGE " +
        JSON.stringify({
          output: z.unknown().parse(result.output) ?? null,
          error: result.error
            ? "Provider did not return a usable assessment"
            : null,
          effective:
            metadata.data?.model ?? metadata.data?.provider?.model ?? null,
          ...PromptfooJudge.providerUsage(usage),
        }) +
        "\n",
    );
  } finally {
    await provider.cleanup?.();
  }
} catch {
  process.stderr.write(
    "Promptfoo judge worker failed to initialize or complete the request\n",
  );
  process.exitCode = 70;
}
