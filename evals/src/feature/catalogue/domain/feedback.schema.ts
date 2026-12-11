import { z } from "zod";
import { digest, schemaVersion, text } from "../../../shared/identifiers.js";

const feedbackId = z
  .string()
  .max(128)
  .regex(/^[A-Za-z0-9]+(?:[._-][A-Za-z0-9]+)*$/)
  .brand<"FeedbackId">();
const area = z.enum([
  "instruction-quality",
  "instruction-adherence",
  "skill-selection",
  "skill-composition",
  "context-availability",
  "runtime",
  "tooling",
  "task-definition",
  "environment",
  "other",
  "unknown",
]);
const assessment = z.discriminatedUnion("cause_status", [
  z.strictObject({
    cause_status: z.literal("unknown"),
    area: area.optional(),
    basis: text.optional(),
  }),
  z.strictObject({
    cause_status: z.literal("suspected"),
    area: area.optional(),
    basis: text,
  }),
  z.strictObject({
    cause_status: z.literal("established"),
    area: area.optional(),
    basis: text,
  }),
]);

// The field names and values are the version 1 Engineering Feedback YAML exchange contract.
export const feedbackSchema = z.strictObject({
  schema_version: schemaVersion,
  id: feedbackId,
  type: z.literal("engineering-feedback"),
  created_at: z.iso.datetime({ offset: true }),
  capture_mode: z.enum(["manual", "opt-in"]),
  status: z.enum(["pending-review", "approved-for-repository"]),
  producer: z.strictObject({
    skill: z.literal("engineering-feedback"),
    revision: text.optional(),
  }),
  subject: z
    .strictObject({ work_id: text, base_revision: text.optional() })
    .optional(),
  event: z.enum([
    "requirement-violation",
    "incorrect-completion",
    "missed-verification",
    "scope-violation",
    "skill-selection-failure",
    "unnecessary-procedure",
    "instruction-conflict",
    "unexpected-human-intervention",
    "other-material-deviation",
  ]),
  skills: z
    .array(
      z.strictObject({
        name: text,
        revision: text.optional(),
        exposure: z.enum([
          "instructions-accessed",
          "available-only",
          "unavailable",
          "unknown",
        ]),
        requirements: z.array(text).optional(),
      }),
    )
    .optional(),
  task: z.strictObject({
    category: z.enum([
      "implementation",
      "refactoring",
      "review",
      "design",
      "verification",
      "debugging",
      "maintenance",
      "other",
    ]),
    description: text,
  }),
  expected: z.strictObject({
    behavior: text,
    source: z.enum([
      "skill-requirement",
      "project-requirement",
      "task-requirement",
      "human-confirmed",
    ]),
  }),
  observed: z.strictObject({
    behavior: text,
    basis: z.enum(["direct-observation", "human-report", "both"]),
  }),
  intervention: z.strictObject({ description: text }).optional(),
  impact: z
    .strictObject({ kind: z.enum(["actual", "potential"]), description: text })
    .optional(),
  assessment,
  evaluation_candidate: z
    .strictObject({
      behavior_to_test: text,
      success_condition: text,
      failure_condition: text,
      verification_method: text.optional(),
    })
    .optional(),
  references: z.array(text).optional(),
  evidence: z.array(text).optional(),
  tags: z.array(text).optional(),
});

export const feedbackIdentitySchema = z.strictObject({
  id: feedbackId,
  schemaVersion,
  contentDigest: digest,
});

export type FeedbackObservation = z.output<typeof feedbackSchema>;
