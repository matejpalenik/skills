import { z } from "zod";
import { ResourceUsage } from "../../src/feature/execution/domain/usage.js";
import type { SemanticSettings } from "../../src/feature/experiment/domain/semantic-policy.schema.js";
import type {
  SemanticJudge,
  SemanticOutput,
  SemanticPrompt,
  SemanticReply,
} from "../../src/feature/grading/domain/semantic-judgment.js";

export const scriptedPanel = [
  "fixture-sol",
  "fixture-terra",
  "fixture-astra",
].map((model): SemanticSettings => ({
  adapter: "scripted",
  model,
  reasoning: "xhigh",
  maxOutputTokens: 2000,
  inputBytes: 24000,
  timeoutMs: 200,
}));
const messages = z.tuple([
  z.strictObject({ role: z.literal("developer"), content: z.string() }),
  z.strictObject({ role: z.literal("user"), content: z.string() }),
]);
const document = z.strictObject({ ref: z.string(), content: z.string() });
const packet = z.strictObject({
  task: z.string(),
  files: z.array(document),
  before: z.array(document),
  publicContracts: z.array(document),
  execution: z.array(document).optional(),
});

export class ScriptedSemanticJudge implements SemanticJudge {
  public readonly adapter = "scripted";
  public readonly available = true;
  public readonly calls: Array<{
    model: string;
    prompt: SemanticPrompt;
    input: z.output<typeof packet>;
  }> = [];
  public answer: (
    prompt: SemanticPrompt,
    settings: SemanticSettings,
    input: z.output<typeof packet>,
    count: number,
  ) =>
    | SemanticOutput["verdict"]
    | "provider-error"
    | "unsupported-reference"
    | "invalid-json"
    | "wrong-version"
    | "wrong-model";

  public constructor(answer: ScriptedSemanticJudge["answer"]) {
    this.answer = answer;
  }

  public request(
    prompt: SemanticPrompt,
    settings: SemanticSettings,
  ): Promise<SemanticReply> {
    const [, content] = messages.parse(JSON.parse(prompt.messages));
    const input = packet.parse(JSON.parse(content.content));
    this.calls.push({ model: settings.model, prompt, input });
    const answer = this.answer(prompt, settings, input, this.calls.length);
    const anchors = prompt.citationSources ?? [];
    const rawResponse =
      answer === "invalid-json"
        ? "malformed output"
        : JSON.stringify({
            criterion: prompt.criterion,
            rubricVersion:
              prompt.rubricVersion + Number(answer === "wrong-version"),
            verdict:
              answer === "insufficient" || answer === "fail" ? answer : "pass",
            insufficientEvidence: answer === "insufficient",
            score: answer === "insufficient" ? null : answer === "fail" ? 0 : 1,
            evidence:
              answer === "unsupported-reference"
                ? ["file/fabricated.md"]
                : [
                    ...(anchors.length
                      ? anchors.map(({ ref }) => ref)
                      : input.files[0]
                        ? [input.files[0].ref]
                        : []),
                    ...(input.execution ?? []).map(({ ref }) => ref),
                  ],
            rationale: [
              "Observed the independent control artifact.",
              ...anchors.map(
                ({ content }) =>
                  "«" +
                  (content.split("\n").find((line) => line.trim()) ?? "") +
                  "»",
              ),
            ].join(" "),
          });
    return Promise.resolve({
      responseId: crypto.randomUUID(),
      effectiveModel:
        answer === "wrong-model" ? "fallback-model" : settings.model,
      effectiveReasoning: settings.reasoning,
      rawResponse: answer === "provider-error" ? null : rawResponse,
      usage: {
        ...ResourceUsage.empty(),
        durationMs: 1,
        providerCalls: 1,
        inputTokens: 70,
        outputTokens: 20,
        providerTotalTokens: 90,
        costMicros: answer === "provider-error" ? null : 10,
      },
      failure:
        answer === "provider-error"
          ? {
              category: "provider",
              code: "OFFLINE_503",
              message: "Synthetic transient provider error",
              retryable: true,
            }
          : null,
    });
  }
}
