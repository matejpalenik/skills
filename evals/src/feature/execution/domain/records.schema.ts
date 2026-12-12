import { z } from "zod";
import { feedbackProvenanceSchema } from "../../catalogue/domain/case.schema.js";
import {
  digest,
  fraction,
  identifier,
  natural,
  positive,
  relativePath,
  runId,
  schemaVersion,
  trialId,
} from "../../../shared/identifiers.js";
import { dimension, eventKind } from "../../catalogue/domain/case.schema.js";
import { judgeOutputSchema } from "../../grading/domain/semantic-protocol.js";
import { fileSchema } from "../../experiment/domain/plan.schema.js";

export const executionStatus = z.enum([
  "succeeded",
  "failed",
  "timeout",
  "cancelled",
  "interrupted",
  "budget-exhausted",
]);
export const criterionVerdict = z.enum([
  "pass",
  "fail",
  "error",
  "not-applicable",
  "insufficient",
]);
export const trialVerdict = z.enum([
  "pass",
  "fail",
  "indeterminate",
  "not-evaluated",
]);
export const runState = z.enum([
  "planned",
  "running",
  "finalizing",
  "completed",
  "cancelled",
  "failed",
  "interrupted",
]);
export const trialStage = z.enum([
  "pending",
  "preparing",
  "executing",
  "collecting",
  "grading",
  "finalized",
]);
export const timestamp = z.string().datetime({ offset: true });
export const usageSchema = z.strictObject({
  durationMs: natural.nullable(),
  inputTokens: natural.nullable(),
  outputTokens: natural.nullable(),
  cachedInputTokens: natural.nullable(),
  reasoningTokens: natural.nullable().optional(),
  providerTotalTokens: natural.nullable().optional(),
  providerCalls: natural.nullable().optional(),
  costMicros: natural.nullable(),
  turns: natural.nullable(),
  toolCalls: natural.nullable(),
  commands: natural.nullable(),
});
export const failureSchema = z.strictObject({
  category: z.enum([
    "configuration",
    "dataset",
    "workspace",
    "environment",
    "agent",
    "provider",
    "evidence",
    "grading",
    "comparison",
    "budget",
    "persistence",
    "cancellation",
    "engineering",
  ]),
  code: z.string(),
  message: z.string(),
  retryable: z.boolean(),
});
export const eventSchema = z.strictObject({
  index: natural,
  timestamp,
  kind: eventKind,
  providerType: z.string(),
  details: z.record(z.string(), z.json()),
});
export const agentResultSchema = z.strictObject({
  adapter: z.enum(["scripted", "codex"]),
  version: z.string(),
  session: z.string().nullable(),
  requestedModel: z.string().nullable(),
  effectiveModel: z.string().nullable(),
  requestedReasoning: z.string().nullable(),
  effectiveReasoning: z.string().nullable(),
  status: executionStatus,
  termination: z.string(),
  exit: z.number().int().nullable(),
  signal: z.string().nullable(),
  stdout: z.string(),
  stderr: z.string(),
  redacted: z.boolean(),
  traceComplete: z.boolean(),
  observability: z.enum(["none", "command-evidence", "scripted"]),
  events: z.array(eventSchema),
  finalResponse: z.string().nullable(),
  usage: usageSchema,
  error: failureSchema.nullable(),
});
export const changeSchema = z.strictObject({
  path: relativePath,
  kind: z.enum(["added", "modified", "deleted"]),
  before: digest.nullable(),
  after: digest.nullable(),
});
export const evidenceSchema = z.strictObject({
  id: z.string(),
  type: z.enum([
    "prompt",
    "initial",
    "snapshot",
    "changes",
    "trace",
    "stdout",
    "stderr",
    "assertion",
    "usage",
    "artifact",
  ]),
  source: z.enum(["plan", "worker", "adapter", "agent-assertion"]),
  sha256: digest.nullable(),
  reference: z.string(),
  collected: timestamp,
  status: z.enum(["complete", "redacted", "incomplete", "missing"]),
});
export const attemptSchema = z.strictObject({
  schemaVersion,
  run: runId,
  trial: trialId,
  attempt: positive,
  workspace: z.string(),
  started: timestamp,
  ended: timestamp,
  agent: agentResultSchema,
  initial: digest,
  prompt: z.string().nullable().default(null),
  evidence: z.array(evidenceSchema).default([]),
  snapshot: z.array(fileSchema).nullable(),
  changes: z.array(changeSchema).nullable(),
  evidenceError: failureSchema.nullable(),
});
export const semanticProvenanceSchema = z.strictObject({
  source: z.enum(["model", "automated-policy"]),
  policy: digest,
  rubricVersion: positive,
  evidenceDigest: digest,
  requests: z.array(digest),
  resolution: z.enum([
    "single",
    "agreement",
    "adjudicated",
    "indeterminate",
    "budget-exhausted",
    "evidence-incomplete",
    "evidence-withheld",
    "input-limit",
  ]),
  usage: usageSchema,
});
export const gradeSchema = z.strictObject({
  schemaVersion,
  id: identifier,
  version: positive,
  kind: z.string(),
  dimension,
  weight: z.number().positive(),
  required: z.boolean(),
  verdict: criterionVerdict,
  score: fraction.nullable(),
  rationale: z.string(),
  evidence: z.array(z.string()),
  failure: failureSchema.nullable(),
  verifier: z.array(
    z.strictObject({
      command: z.array(z.string()),
      status: z.string(),
      exit: z.number().int().nullable(),
      stdout: z.string(),
      stderr: z.string(),
      redacted: z.boolean(),
    }),
  ),
  semantic: semanticProvenanceSchema.optional(),
  judge: z
    .strictObject({
      requested: z.string(),
      effective: z.string().nullable(),
      usage: usageSchema,
    })
    .nullable(),
});
export const resultSchema = z.strictObject({
  schemaVersion,
  run: runId,
  trial: trialId,
  status: executionStatus,
  verdict: trialVerdict,
  attemptDigests: z.array(digest),
  grades: z.array(gradeSchema),
  failure: failureSchema.nullable(),
  ageMs: natural,
  usage: usageSchema,
  gradeUsage: usageSchema,
  evidenceComplete: z.boolean(),
  evidenceWithheld: z.literal(true).optional(),
  provenance: feedbackProvenanceSchema.optional(),
});
export const environmentSchema = z.strictObject({
  platform: z.string(),
  arch: z.string(),
  node: z.string(),
  harness: z.string(),
  revision: z.string().nullable(),
  implementation: digest,
  sandbox: z.string(),
  tools: z.record(z.string(), z.string()),
  adapterVersion: z.string(),
  fixtureIsolation: z.enum(["trusted-scripted", "seatbelt", "oci"]),
  bundledSkills: z.string(),
  requestedModel: z.string().nullable(),
  requestedReasoning: z.string().nullable(),
});
export const manifestSchema = z.strictObject({
  schemaVersion,
  run: runId,
  plan: digest,
  profile: z.string(),
  classification: z.enum(["live", "scripted"]),
  visibility: z.enum(["local", "restricted"]),
  status: runState,
  sourceRun: runId.nullable(),
  environment: environmentSchema,
  inputs: z
    .strictObject({
      datasets: z.array(digest),
      cases: z.array(digest),
      skills: z.array(digest),
      settings: digest,
    })
    .optional(),
  differences: z.array(z.string()),
  created: timestamp,
  started: timestamp.nullable(),
  ended: timestamp.nullable(),
  failure: failureSchema.nullable(),
  integrity: digest.nullable(),
});
export const reviewSchema = z.strictObject({
  schemaVersion,
  run: runId,
  trial: trialId,
  evidenceDigest: digest,
  criterion: identifier,
  rubricVersion: positive,
  reviewer: z.string().trim().min(1).max(100),
  verdict: z.enum(["pass", "fail", "insufficient", "not-applicable"]),
  score: fraction.nullable(),
  rationale: z.string().trim().min(1).max(3000),
  evidence: z.array(z.string()).min(1),
  assessed: timestamp,
});
export type ExecutionStatus = z.output<typeof executionStatus>;
export type TrialStage = z.output<typeof trialStage>;
export type RunState = z.output<typeof runState>;
export type Usage = z.output<typeof usageSchema>;
export type Failure = z.output<typeof failureSchema>;
export type AgentResult = z.output<typeof agentResultSchema>;
export type ExecutionEvent = z.output<typeof eventSchema>;
export type Attempt = z.output<typeof attemptSchema>;
export type Change = z.output<typeof changeSchema>;
export type Grade = z.output<typeof gradeSchema>;
export type TrialResult = z.output<typeof resultSchema>;
export type Environment = z.output<typeof environmentSchema>;
export type Manifest = z.output<typeof manifestSchema>;
export type HumanReview = z.output<typeof reviewSchema>;
export { judgeOutputSchema };
export type JudgeOutput = z.output<typeof judgeOutputSchema>;
