import { z } from "zod";
import {
  caseId,
  datasetId,
  fraction,
  identifier,
  natural,
  positive,
  relativePath,
  schemaVersion,
  skillId,
  text,
  variantId,
} from "../../../shared/identifiers.js";
import { routingMode } from "../../catalogue/domain/case.schema.js";

export const acceptanceSchema = z.strictObject({
  id: identifier,
  maxMandatoryFailures: natural.optional(),
  minPassRate: fraction.optional(),
  minCoverage: fraction.optional(),
  maxInfrastructureRate: fraction.optional(),
  maxRegressions: natural.optional(),
  maxScoreDeterioration: fraction.optional(),
  maxMedianDurationMs: positive.optional(),
  maxTotalReportedCostMicros: positive.optional(),
  requiredDatasets: z.array(datasetId).default([]),
  requiredCases: z.array(caseId).default([]),
});
const sandboxSchema = z.enum(["portable-trusted", "seatbelt", "oci"]);
export const imageId = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const agentSchema = z.strictObject({
  adapter: z.enum(["scripted", "codex"]),
  model: text.nullable(),
  reasoning: z
    .enum(["minimal", "low", "medium", "high", "xhigh", "max", "ultra"])
    .nullable(),
  sandbox: sandboxSchema,
  ociRuntime: z.enum(["docker", "podman"]),
  network: z.literal("none"),
  image: imageId.nullable(),
});
const limitsSchema = z.strictObject({
  maxTrials: positive.max(2000),
  agentConcurrency: positive.max(32),
  graderConcurrency: positive.max(32),
  maxAttempts: positive.max(6000),
  agentMs: positive.max(3_600_000),
  inactivityMs: positive.max(3_600_000),
  graderMs: positive.max(3_600_000),
  modelCalls: positive.max(100),
  modelOutputTokens: positive.max(32768),
  outputBytes: positive.max(8_388_608),
  artifactBytes: positive.max(134_217_728),
  workspaceBytes: positive.max(33_554_432),
  memoryMb: positive.min(128).max(4096),
  cpus: z.number().min(0.25).max(4),
  retries: natural.max(3),
  backoffMs: positive.max(30_000),
});
const judgeSchema = z.strictObject({
  mode: z.enum(["disabled", "promptfoo"]),
  model: text.nullable(),
  base: z.enum(["openai"]),
  maxOutputTokens: positive.max(8192),
  inputBytes: positive.max(262_144),
});
const pricing = z.strictObject({
  version: text,
  source: text,
  inputMicrosPerMillion: natural,
  cachedInputMicrosPerMillion: natural,
  outputMicrosPerMillion: natural,
});
const budgetSchema = z.union([
  z.strictObject({ mode: z.literal("none") }),
  z.strictObject({
    mode: z.literal("estimated"),
    unit: z.literal("tokens"),
    limit: positive,
    perOperation: positive,
  }),
  z.strictObject({
    mode: z.literal("estimated"),
    unit: z.literal("usd-micros"),
    limit: positive,
    perOperation: positive,
    pricing,
  }),
  z.strictObject({
    mode: z.literal("strict"),
    unit: z.enum(["tokens", "usd-micros"]),
    limit: positive,
  }),
]);
const artifactSchema = z.strictObject({
  retainDays: natural.max(3650),
  visibility: z.enum(["local", "restricted"]),
});
export const profileSchema = z.strictObject({
  schemaVersion,
  id: identifier,
  agent: agentSchema,
  limit: limitsSchema,
  judge: judgeSchema,
  budget: budgetSchema,
  artifacts: artifactSchema,
  repetitions: positive.max(50),
  acceptance: acceptanceSchema,
});
export const profileLayer = profileSchema.partial().extend({
  agent: agentSchema.partial().optional(),
  limit: limitsSchema.partial().optional(),
  judge: judgeSchema.partial().optional(),
  artifacts: artifactSchema.partial().optional(),
});

export const repositorySchema = z.strictObject({
  schemaVersion,
  skillRoots: z.array(relativePath).min(1),
  caseRoots: z.array(relativePath).min(1),
  datasetRoot: relativePath,
  profileRoot: relativePath,
  experimentRoot: relativePath,
  store: relativePath,
  defaults: profileLayer.default({}),
});
const skillSelection = z.strictObject({
  id: skillId,
  revision: z
    .string()
    .regex(/^[0-9a-f]{7,64}$/)
    .optional(),
});
export const variantDefinition = z.strictObject({
  id: variantId,
  routing: z.union([routingMode, z.literal("case")]),
  selection: z.enum(["none", "targets", "prerequisites", "exact"]),
  include: z.array(skillSelection).default([]),
  exclude: z.array(skillId).default([]),
  intervention: text,
  scriptedOutcome: z
    .enum(["fixture-pass", "corrupt", "no-output", "transient-once", "stall"])
    .optional(),
});
export const studySchema = z.strictObject({
  population: text,
  window: z.strictObject({ starts: z.iso.datetime(), ends: z.iso.datetime() }),
  decision: z.enum(["superiority", "non-inferiority", "equivalence"]),
  margin: fraction.gt(0),
  confidence: z.number().gt(0.5).lt(1),
  maximumAddedDurationMs: natural,
  familyWeights: z.record(identifier, positive).optional(),
  minimumFamilies: positive.min(2),
  sampleSizeBasis: text,
});
export const experimentSchema = z.strictObject({
  schemaVersion,
  id: identifier,
  objective: text,
  design: z.enum([
    "absolute",
    "standards",
    "specialist",
    "composition",
    "revision",
    "ablation",
    "routing",
  ]),
  variants: z.array(variantDefinition).min(1).max(12),
  treatmentAxes: z.array(
    z.enum(["skill-presence", "skill-revision", "routing", "scripted-outcome"]),
  ),
  placebo: z.literal(true).optional(),
  study: studySchema.optional(),
  repetitions: positive.max(50).optional(),
  seed: natural.optional(),
  acceptance: acceptanceSchema.optional(),
});
export type Profile = z.output<typeof profileSchema>;
export type ProfileLayer = z.input<typeof profileLayer>;
export type VariantDefinition = z.output<typeof variantDefinition>;
export type Experiment = z.output<typeof experimentSchema>;
export type Study = z.output<typeof studySchema>;
export type AcceptancePolicy = z.output<typeof acceptanceSchema>;
