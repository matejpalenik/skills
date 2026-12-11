import { basename, dirname, resolve } from "node:path";
import { parseDocument } from "yaml";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import { feedbackSchema } from "../domain/feedback.schema.js";
import type { FeedbackObservation } from "../domain/feedback.schema.js";

export class FeedbackFile {
  private constructor() {}

  public static async load(path: string): Promise<{
    readonly observation: FeedbackObservation;
    readonly contentDigest: string;
  }> {
    const absolute = resolve(path);
    const raw = await SafeFiles.read(
      await SafeFiles.root(dirname(absolute)),
      basename(absolute),
      65536,
    );
    try {
      const source = new TextDecoder("utf-8", { fatal: true }).decode(raw);
      const document = parseDocument(source, {
        version: "1.2",
        schema: "core",
        uniqueKeys: true,
      });
      if (document.errors.length || document.warnings.length)
        throw new Error("Unsupported YAML");
      const observation = feedbackSchema.parse(
        document.toJS({ maxAliasCount: 0 }),
      );
      return {
        observation: CanonicalJson.freeze(observation),
        contentDigest: CanonicalJson.hash(raw),
      };
    } catch {
      throw new EvaluationFault(
        "configuration",
        "FEEDBACK_INVALID",
        "Expected an unambiguous Engineering Feedback v1 YAML record with all required fields and a basis for suspected or established causes",
      );
    }
  }
}
