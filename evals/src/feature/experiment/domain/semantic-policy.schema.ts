import { z } from "zod";
import {
  caseId,
  digest,
  identifier,
  natural,
  positive,
  relativePath,
} from "../../../shared/identifiers.js";

export const semanticReasoning = z.enum([
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);
const modelId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/);
export const semanticJudgeSchema = z.strictObject({
  adapter: z.enum(["openai-responses", "scripted"]),
  model: modelId,
  reasoning: semanticReasoning,
  maxOutputTokens: positive.max(32768),
  inputBytes: positive.max(262144),
  timeoutMs: positive.max(600000),
});

export const semanticScopeSchema = z.strictObject({
  case: caseId,
  stage: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  criterion: identifier,
  publicContracts: z.array(relativePath).max(16),
  supportingPaths: z.array(relativePath).max(24),
  requiredPaths: z.array(relativePath).max(24).optional(),
  includePredecessor: z.boolean(),
  requiredPredecessorPaths: z.array(relativePath).max(16).optional(),
  citationPaths: z.array(relativePath).min(1).max(16).optional(),
  traceCommands: z
    .array(z.string().trim().min(1).max(256))
    .min(1)
    .max(8)
    .optional(),
});

export const semanticBudgetSchema = z.strictObject({
  maxRequests: positive.max(10000),
  limitUsdMicros: positive.max(1000000000),
  reserveUsdMicros: positive.max(10000000),
});
export const semanticPanelSchema = z.tuple([
  semanticJudgeSchema,
  semanticJudgeSchema,
  semanticJudgeSchema,
]);
export const qualificationMetricsSchema = z.strictObject({
  positive: natural,
  defective: natural,
  alternative: natural,
  insufficient: natural,
  falsePasses: natural,
  falseFailures: natural,
  insufficientMisses: natural,
  incorrectInsufficient: natural,
  invalid: natural,
  inconsistent: natural,
});
export const qualificationReceiptSchema = z.strictObject({
  suite: digest,
  scope: digest,
  settings: digest,
  protocol: digest,
  observations: digest,
  effectiveModel: modelId,
  repetitions: positive.min(2).max(5),
  metrics: qualificationMetricsSchema,
});
export const semanticAdjudicationSchema = z.strictObject({
  operationalRetries: natural.max(2),
  disagreement: z.enum(["third-majority", "third-binary-majority"]),
  budget: semanticBudgetSchema,
});
export const semanticPolicySchema = semanticAdjudicationSchema.extend({
  version: z.literal(1),
  protocol: digest,
  judges: semanticPanelSchema,
  criteria: z
    .array(
      z.strictObject({
        scope: semanticScopeSchema,
        qualifications: z.array(qualificationReceiptSchema).min(1).max(3),
      }),
    )
    .min(1)
    .max(128),
});

export type SemanticSettings = z.output<typeof semanticJudgeSchema>;
export type SemanticScope = z.output<typeof semanticScopeSchema>;
export type SemanticPolicy = z.output<typeof semanticPolicySchema>;
export type QualificationReceipt = z.output<typeof qualificationReceiptSchema>;
