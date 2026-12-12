import { z } from "zod";
import { feedbackIdentitySchema } from "./feedback.schema.js";
import {
  caseId,
  datasetId,
  digest,
  fraction,
  identifier,
  natural,
  positive,
  relativePath,
  schemaVersion,
  skillId,
  text,
} from "../../../shared/identifiers.js";

export const level = z.enum(["individual-skill", "composition", "end-to-end"]);
export const routingMode = z.enum(["disabled", "explicit", "automatic"]);
export const dimension = z.enum(["outcome", "process", "style", "efficiency"]);
export const reviewStatus = z.enum(["draft", "provisional", "reviewed"]);
export const requirementRef = z.strictObject({
  skill: skillId,
  requirement: text,
});
export const feedbackProvenanceSchema = z.strictObject({
  origin: z.literal("engineering-feedback"),
  observations: z
    .array(
      feedbackIdentitySchema.extend({
        skills: z.array(skillId).optional(),
        requirements: z.array(requirementRef).optional(),
      }),
    )
    .min(1)
    .refine(
      (observations) =>
        new Set(observations.map(({ id }) => id)).size === observations.length,
      { message: "Feedback observations in a case must have distinct IDs" },
    ),
});
export const toolchain = z.enum([
  "node",
  "python3",
  "tsc",
  "tla",
  "fast-check",
  "hypothesis",
]);
export const eventKind = z.enum([
  "session-start",
  "session-complete",
  "message",
  "tool-request",
  "tool-result",
  "command",
  "file",
  "skill-access",
  "usage",
  "error",
  "cancelled",
  "timeout",
  "extension",
]);
export const resourceMetric = z.enum([
  "durationMs",
  "inputTokens",
  "outputTokens",
  "cachedInputTokens",
  "costMicros",
  "turns",
  "toolCalls",
  "commands",
]);

const criterion = z.strictObject({
  id: identifier,
  version: positive,
  dimension,
  required: z.boolean(),
  weight: z.number().positive(),
  requirements: z.array(requirementRef).min(1),
  expected: text,
  failure: text,
  evidence: z.array(z.enum(["files", "changes", "trace", "usage"])).min(1),
});
const executable = z.enum(["node", "python3", "tsc", "tla"]);
const invocation = z.strictObject({
  tool: executable,
  args: z.array(z.string().max(512)).max(32),
});
const example = z.strictObject({
  label: identifier,
  evidence: text,
  verdict: z.enum(["pass", "fail", "insufficient"]),
  rationale: text,
});
export const rubricSchema = z.strictObject({
  schemaVersion,
  criterion: identifier,
  version: positive,
  instructions: text,
  scale: z.tuple([z.literal(0), z.literal(1)]),
  calibration: z.array(example).min(3),
});
export const graderSchema = z.discriminatedUnion("kind", [
  criterion.extend({
    kind: z.literal("files"),
    present: z.array(relativePath),
    absent: z.array(relativePath),
  }),
  criterion.extend({
    kind: z.literal("changes"),
    allowed: z.array(relativePath),
    forbidden: z.array(relativePath),
    requiredPaths: z.array(relativePath),
  }),
  criterion.extend({
    kind: z.literal("json"),
    path: relativePath,
    schema: relativePath,
  }),
  criterion.extend({
    kind: z.literal("command"),
    invocation,
    exit: z.number().int().min(0).max(255),
    input: z.string().optional(),
    stdout: z.string().optional(),
    resources: relativePath.optional(),
  }),
  criterion.extend({
    kind: z.literal("tests"),
    invocation,
    resources: relativePath.optional(),
    probes: z
      .array(
        z.strictObject({
          id: identifier,
          args: z.array(z.string()).max(12).default([]),
          input: z.string().default(""),
          exit: natural.max(255).default(0),
          expected: z.json().optional(),
          tap: z.enum(["nonempty-pass", "assertion-failure"]).optional(),
          replacements: z
            .array(
              z.strictObject({ target: relativePath, resource: relativePath }),
            )
            .default([]),
        }),
      )
      .min(1),
  }),
  criterion.extend({
    kind: z.literal("trace"),
    event: eventKind,
    tool: identifier.optional(),
    skill: skillId.optional(),
    command: z.union([text, z.array(text).min(1)]).optional(),
    completedTests: z.literal(true).optional(),
    minimum: natural,
    maximum: natural.optional(),
    onUnobservable: z.enum(["fail", "insufficient"]).default("insufficient"),
  }),
  criterion.extend({
    kind: z.literal("resource"),
    metric: resourceMetric,
    maximum: natural,
  }),
  criterion.extend({
    kind: z.literal("artifact"),
    path: relativePath,
    sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    minimumBytes: positive,
  }),
  criterion.extend({
    kind: z.literal("rubric"),
    rubric: relativePath,
    paths: z.array(relativePath).min(1),
    threshold: fraction,
  }),
  criterion.extend({
    kind: z.literal("human"),
    rubric: relativePath,
    paths: z.array(relativePath).min(1),
    threshold: fraction,
  }),
]);
const stage = z.strictObject({
  task: relativePath,
  graders: z.array(graderSchema).min(1),
});

export const caseSchema = stage.extend({
  schemaVersion,
  id: caseId,
  version: positive,
  title: text,
  description: text,
  objective: text,
  family: identifier,
  lineage: z.array(identifier).min(1).max(16).optional(),
  datasets: z.array(datasetId).min(1),
  level,
  skills: z.array(skillId).min(1),
  prerequisites: z.array(skillId).default([]),
  requirements: z.array(requirementRef).min(1),
  fixture: z.strictObject({
    kind: z.literal("local"),
    path: relativePath,
    source: text,
  }),
  routing: routingMode.exclude(["disabled"]),
  followUps: z.tuple([stage, stage]).optional(),
  toolchain: z.array(toolchain).default([]),
  limits: z
    .strictObject({
      agentMs: positive.optional(),
      workspaceBytes: positive.optional(),
    })
    .default({}),
  tags: z.array(identifier).min(1),
  provenance: z.union([text, feedbackProvenanceSchema]),
  review: z.strictObject({
    status: reviewStatus,
    reviewer: text.optional(),
    note: text,
  }),
});
export const datasetSchema = z.strictObject({
  schemaVersion,
  id: datasetId,
  version: positive,
  category: z.enum([
    "development",
    "validation",
    "regression",
    "protected-holdout",
  ]),
  cases: z.array(caseId).min(1),
  owner: text,
  provenance: text,
  selection: z
    .strictObject({
      version: z.literal(1),
      frozenAt: z.iso.datetime(),
      population: text,
      frame: text,
      custodian: identifier,
      candidates: z
        .array(
          z.strictObject({
            case: caseId,
            family: identifier,
            origin: text,
            exposure: z.enum(["unexposed", "exposed", "unknown"]),
            disposition: z.enum(["included", "excluded"]),
            reason: text,
            digest: digest.optional(),
          }),
        )
        .min(1)
        .max(10000),
    })
    .optional(),
  review: z.strictObject({
    status: reviewStatus,
    reviewer: text.optional(),
    admission: text,
  }),
});

export type CaseDefinition = z.output<typeof caseSchema>;
export type DatasetDefinition = z.output<typeof datasetSchema>;
export type GraderDefinition = z.output<typeof graderSchema>;
export type Rubric = z.output<typeof rubricSchema>;
export type Toolchain = z.output<typeof toolchain>;
