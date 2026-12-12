import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import {
  digest,
  positive,
  runId,
  trialId,
} from "../../../shared/identifiers.js";
import {
  failureSchema,
  timestamp,
  usageSchema,
} from "../../execution/domain/records.schema.js";
import type { Failure, Usage } from "../../execution/domain/records.schema.js";
import {
  semanticJudgeSchema,
  semanticReasoning,
} from "../../experiment/domain/semantic-policy.schema.js";
import type { SemanticSettings } from "../../experiment/domain/semantic-policy.schema.js";
import type { SemanticCriterion } from "../../experiment/domain/semantic-policy.js";

import {
  semanticInstructions,
  semanticOutputSchema,
} from "./semantic-protocol.js";

export const semanticCompletionSchema = z.strictObject({
  execution: digest,
  finished: timestamp,
  responseId: z.string().min(1).nullable(),
  effectiveModel: z.string().min(1).nullable(),
  effectiveReasoning: semanticReasoning.nullable(),
  rawResponse: z.string().nullable(),
  output: semanticOutputSchema.nullable(),
  failure: failureSchema.nullable(),
  usage: usageSchema,
});
export const semanticIntentSchema = z.strictObject({
  version: z.literal(1),
  execution: digest,
  policy: digest,
  subject: z.strictObject({ run: runId, trial: trialId, attempt: digest }),
  scope: digest,
  rubricVersion: positive,
  promptDigest: digest,
  evidenceDigest: digest,
  seat: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  attempt: positive.max(3),
  settings: semanticJudgeSchema,
  started: timestamp,
});
export type SemanticOutput = z.output<typeof semanticOutputSchema>;
export type SemanticCompletion = z.output<typeof semanticCompletionSchema>;
export type SemanticIntent = z.output<typeof semanticIntentSchema>;
export type SemanticSubject = SemanticIntent["subject"];
export type JudgeSeat = SemanticIntent["seat"];
export type SemanticDocument = {
  readonly ref: string;
  readonly content: string;
};
export const semanticCommandSchema = z.strictObject({
  command: z.string().min(1),
  exitCode: z.number().int(),
  output: z.string(),
});
export type BlindedPacket = {
  readonly task: string;
  readonly publicContracts: readonly SemanticDocument[];
  readonly before: readonly SemanticDocument[];
  readonly files: readonly SemanticDocument[];
  readonly execution?: readonly SemanticDocument[];
};
export interface SemanticPrompt {
  readonly messages: string;
  readonly criterion: string;
  readonly rubricVersion: number;
  readonly references: readonly string[];
  readonly citationSources?: readonly SemanticDocument[];
}
export interface SemanticReply {
  readonly responseId: string | null;
  readonly effectiveModel: string | null;
  readonly effectiveReasoning: SemanticSettings["reasoning"] | null;
  readonly rawResponse: string | null;
  readonly usage: Usage;
  readonly failure: Failure | null;
}
export type SemanticResourceUsage = Usage & {
  readonly requests: number;
  readonly unconfirmed: number;
  readonly maxRequests: number;
  readonly limitUsdMicros: number;
  readonly reserveUsdMicros: number;
  readonly chargedUsdMicros: number;
  readonly overshootUsdMicros: number;
};
export interface SemanticJudge {
  readonly adapter: SemanticSettings["adapter"];
  readonly available: boolean;
  request(
    prompt: SemanticPrompt,
    settings: SemanticSettings,
    signal: AbortSignal,
  ): Promise<SemanticReply>;
}

export class SemanticJudgment {
  private constructor() {}

  public static prompt(
    criterion: SemanticCriterion,
    packet: BlindedPacket,
  ): SemanticPrompt {
    const { rubric, grader } = criterion;
    const anchors = criterion.scope.citationPaths?.map(
      (path) => "file/" + path,
    );
    const citationSources = anchors
      ? packet.files.filter(({ ref }) => anchors.includes(ref))
      : undefined;
    const references = [
      ...packet.files,
      ...packet.before,
      ...packet.publicContracts,
      ...(packet.execution ?? []),
    ].map(({ ref }) => ref);
    if (
      new Set(references).size !== references.length ||
      references.length > 200
    )
      throw new EvaluationFault(
        "evidence",
        "SEMANTIC_REFERENCE_LIMIT",
        "Judge evidence has an invalid number of distinct references",
      );
    const messages = JSON.stringify([
      {
        role: "developer",
        content: [
          ...semanticInstructions,
          ...(anchors
            ? [
                "For a conclusive verdict cite each of these files and quote a concrete supporting excerpt from each in the rationale, using «excerpt». Explain the consequence of the cited evidence: " +
                  anchors.join(", "),
              ]
            : []),
          CanonicalJson.serialize({
            criterion: rubric.criterion,
            rubricVersion: rubric.version,
            instructions: rubric.instructions,
            scale: rubric.scale,
            threshold: grader.threshold,
            binaryScore: grader.required,
            expected: grader.expected,
            failure: grader.failure,
          }),
        ].join("\n"),
      },
      {
        role: "user",
        content: CanonicalJson.serialize(z.json().parse(packet)),
      },
    ]);
    return {
      messages,
      criterion: rubric.criterion,
      rubricVersion: rubric.version,
      references,
      ...(citationSources && { citationSources }),
    };
  }

  public static directCommand(input: string): string {
    const command = input.trim();
    const shell = /^(?:\/[^ ]*\/)?(?:ba|da|z)?sh -l?c (['"])(.*)\1$/u.exec(
      command,
    );
    return shell?.[2]?.trim() ?? command;
  }

  public static responseSchema(
    criterion: string,
    version: number,
    references: readonly string[],
  ) {
    const schema = z.toJSONSchema(
      semanticOutputSchema.extend({
        criterion: z.enum([criterion]),
        rubricVersion: z.number().int().min(version).max(version),
        evidence: references.length
          ? z.array(z.enum(references)).max(32)
          : z.array(z.string()).max(0),
      }),
      { target: "draft-07", unrepresentable: "any" },
    );
    return Object.fromEntries(
      Object.entries(schema).filter(([key]) => key !== "$schema"),
    );
  }

  public static complete(
    receipt: string,
    criterion: SemanticCriterion,
    prompt: SemanticPrompt,
    settings: SemanticSettings,
    reply: SemanticReply,
    expectedModel?: string,
  ): SemanticCompletion {
    let output: SemanticOutput | null = null;
    let failure = reply.failure;
    if (
      !failure &&
      (!reply.responseId ||
        !reply.effectiveModel ||
        (expectedModel !== undefined &&
          expectedModel !== reply.effectiveModel) ||
        settings.reasoning !== reply.effectiveReasoning)
    )
      failure = {
        category: "provider",
        code: "JUDGE_CONFIGURATION_UNVERIFIED",
        message:
          "The response does not establish the qualified model and reasoning configuration",
        retryable: false,
      };
    if (!failure) {
      try {
        output = this.validate(
          reply.rawResponse,
          criterion,
          prompt.references,
          prompt.citationSources,
        );
      } catch (issue) {
        if (!(issue instanceof EvaluationFault)) throw issue;
        failure = {
          category: issue.category,
          code: issue.code,
          message: issue.message,
          retryable: issue.retryable,
        };
      }
    }
    return semanticCompletionSchema.parse({
      ...reply,
      execution: receipt,
      finished: new Date().toISOString(),
      output,
      failure,
    });
  }

  public static validate(
    raw: string | null,
    criterion: SemanticCriterion,
    references: readonly string[],
    citationSources?: readonly SemanticDocument[],
  ): SemanticOutput {
    let value: unknown;
    try {
      value = raw === null ? null : JSON.parse(raw);
    } catch {
      throw this.#invalid("Judge output is not valid JSON");
    }
    const result = semanticOutputSchema.safeParse(value);
    if (!result.success)
      throw this.#invalid(
        "Judge response does not match the structured contract",
      );
    const answer = result.data;
    const { rubric, grader } = criterion;
    const insufficient = answer.verdict === "insufficient";
    if (
      answer.criterion !== rubric.criterion ||
      answer.rubricVersion !== rubric.version ||
      answer.insufficientEvidence !== insufficient ||
      (answer.score === null) !== insufficient ||
      new Set(answer.evidence).size !== answer.evidence.length ||
      answer.evidence.some((reference) => !references.includes(reference))
    )
      throw this.#invalid(
        "Judge output does not bind to the criterion, rubric version and evidence",
      );
    if (
      answer.score !== null &&
      (!answer.evidence.some((ref) => ref.startsWith("file/")) ||
        (grader.evidence.includes("trace") &&
          !answer.evidence.includes("trace")) ||
        (answer.verdict === "pass") !== answer.score >= grader.threshold ||
        (grader.required &&
          answer.score !== (answer.verdict === "pass" ? 1 : 0)))
    )
      throw this.#invalid(
        "A conclusive verdict requires candidate evidence and a consistent score",
      );
    if (!insufficient && criterion.scope.citationPaths) {
      const observation = answer.rationale.replace(/«[^«»\r\n]+»/gu, "");
      const quotes = [...answer.rationale.matchAll(/«([^«»\r\n]+)»/gu)]
        .map((match) => match[1] ?? "")
        .filter((quote) => /[\p{L}\p{N}]/u.test(quote));
      if (
        !/[\p{L}\p{N}]/u.test(observation) ||
        criterion.scope.citationPaths.some((path) => {
          const ref = "file/" + path;
          const source = citationSources?.find((item) => item.ref === ref);
          return (
            !answer.evidence.includes(ref) ||
            !source ||
            !quotes.some((quote) => source.content.includes(quote))
          );
        })
      )
        throw this.#invalid(
          "Each required citation must include an excerpt from the cited document",
        );
    }
    return answer;
  }

  static #invalid(reason: string): EvaluationFault {
    return new EvaluationFault("grading", "JUDGE_INVALID_OUTPUT", reason, true);
  }
}
