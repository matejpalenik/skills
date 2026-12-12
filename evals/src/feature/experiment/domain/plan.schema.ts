import { z } from "zod";
import {
  caseId,
  digest,
  natural,
  positive,
  relativePath,
  runId,
  schemaVersion,
  skillId,
  trialId,
  variantId,
} from "../../../shared/identifiers.js";
import {
  caseSchema,
  datasetSchema,
  routingMode,
  rubricSchema,
} from "../../catalogue/domain/case.schema.js";
import {
  experimentSchema,
  profileSchema,
  variantDefinition,
} from "./profile.schema.js";

import { semanticPolicySchema } from "./semantic-policy.schema.js";

export const fileSchema = z.strictObject({
  path: relativePath,
  sha256: digest,
  bytes: natural,
  data: z
    .string()
    .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/),
  executable: z.boolean(),
});
export const skillSchema = z.strictObject({
  schemaVersion,
  id: skillId,
  name: z.string(),
  description: z.string(),
  manifest: relativePath,
  responsibility: z.string(),
  dependencies: z.array(skillId),
  requirements: z.record(z.string(), relativePath),
  dirty: z.boolean(),
  revision: z.string().nullable(),
  digest,
  files: z.array(fileSchema).min(1),
});
const resolvedStage = z.strictObject({
  task: z.string(),
  privateFiles: z.array(fileSchema),
  rubrics: z.record(z.string(), rubricSchema),
});
export const resolvedCaseSchema = resolvedStage.extend({
  definition: caseSchema,
  digest,
  fixtureDigest: digest,
  fixture: z.array(fileSchema),
  followUps: z.tuple([resolvedStage, resolvedStage]).optional(),
});
export const trialSchema = z.strictObject({
  id: trialId,
  case: caseId,
  caseDigest: digest,
  variant: variantId,
  skillDigests: z.array(digest),
  routing: routingMode,
  repetition: positive,
  ordinal: natural,
  scriptedOutcome: variantDefinition.shape.scriptedOutcome,
});
const planBody = z.strictObject({
  schemaVersion,
  experiment: experimentSchema,
  profile: profileSchema,
  datasets: z
    .array(z.strictObject({ definition: datasetSchema, digest }))
    .min(1),
  cases: z.array(resolvedCaseSchema).min(1),
  skills: z.array(skillSchema),
  trials: z.array(trialSchema).min(1),
  ordering: z.enum(["stable", "seeded", "matched"]),
  semantic: semanticPolicySchema.optional(),
  longitudinal: z
    .strictObject({
      version: z.union([z.literal(1), z.literal(2)]),
      advanceOn: z.literal("mandatory-pass"),
    })
    .optional(),
  stageOrigin: z
    .strictObject({
      programme: runId,
      trajectory: trialId,
      stage: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      predecessor: z
        .strictObject({ run: runId, seal: digest, attempt: digest })
        .nullable(),
    })
    .optional(),
});
export const planSchema = planBody.extend({ digest });
export type PlanBody = z.output<typeof planBody>;
export type Plan = z.output<typeof planSchema>;
export type PlannedTrial = z.output<typeof trialSchema>;
export type SkillSnapshot = z.output<typeof skillSchema>;
export type ResolvedCase = z.output<typeof resolvedCaseSchema>;
export type FrozenFile = z.output<typeof fileSchema>;
