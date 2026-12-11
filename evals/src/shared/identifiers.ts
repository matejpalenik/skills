import { z } from "zod";

export const identifier = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/);
export const caseId = identifier.brand<"CaseId">();
export const skillId = identifier.brand<"SkillId">();
export const datasetId = identifier.brand<"DatasetId">();
export const variantId = identifier.brand<"VariantId">();
export const runId = z.string().uuid().brand<"RunId">();
export const trialId = z
  .string()
  .regex(/^[a-f0-9]{64}$/)
  .brand<"TrialId">();
export const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const positive = z.number().int().positive();
export const natural = z.number().int().nonnegative();
export const fraction = z.number().min(0).max(1);
export const text = z.string().trim().min(1);
export const schemaVersion = z.literal(1);
export const relativePath = z
  .string()
  .min(1)
  .max(350)
  .regex(/^[\w.@+ -]+(?:\/[\w.@+ -]+)*$/)
  .refine((path) =>
    path
      .split("/")
      .every((part) => part !== "." && part !== ".." && part.trim() === part),
  );
