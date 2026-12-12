import { parseDocument } from "yaml";
import { z } from "zod";
import { EvaluationFault } from "../../../shared/fault.js";
import { skillId } from "../../../shared/identifiers.js";

const manifestSchema = z.object({
  name: skillId,
  description: z.string().trim().min(1),
  dependencies: z.array(skillId).default([]),
  metadata: z.object({ responsibility: z.string().optional() }).optional(),
});

export class SkillManifest {
  private constructor() {}

  public static parse(raw: string, path: string) {
    const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(raw)?.[1];
    if (!header)
      throw new EvaluationFault(
        "configuration",
        "SKILL_MANIFEST_INVALID",
        "Missing YAML frontmatter: " + path,
      );
    const document = parseDocument(header, { uniqueKeys: true });
    if (document.errors.length)
      throw new EvaluationFault(
        "configuration",
        "SKILL_MANIFEST_INVALID",
        "Invalid YAML frontmatter: " + path,
      );
    const metadata = manifestSchema.parse(document.toJS({ maxAliasCount: 0 }));
    return {
      id: metadata.name,
      name: /^# (.+)$/mu.exec(raw)?.[1] ?? metadata.name,
      description: metadata.description,
      responsibility: metadata.metadata?.responsibility ?? metadata.description,
      dependencies: metadata.dependencies,
    };
  }
}
