import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { CanonicalJson } from "../shared/canonical.js";
import { EvaluationFault } from "../shared/fault.js";
import {
  caseSchema,
  datasetSchema,
  rubricSchema,
} from "../feature/catalogue/domain/case.schema.js";
import { feedbackSchema } from "../feature/catalogue/domain/feedback.schema.js";
import {
  experimentSchema,
  profileLayer,
  repositorySchema,
} from "../feature/experiment/domain/profile.schema.js";
import { semanticOutputSchema } from "../feature/grading/domain/semantic-protocol.js";
import { semanticPolicySchema } from "../feature/experiment/domain/semantic-policy.schema.js";
import { planSchema } from "../feature/experiment/domain/plan.schema.js";
import {
  attemptSchema,
  judgeOutputSchema,
  manifestSchema,
  resultSchema,
  reviewSchema,
} from "../feature/execution/domain/records.schema.js";

export class Schemas {
  private constructor() {}

  public static async publish(
    directory: string,
    check: boolean,
  ): Promise<readonly string[]> {
    const definitions = {
      case: caseSchema,
      feedback: feedbackSchema,
      dataset: datasetSchema,
      experiment: experimentSchema,
      profile: profileLayer,
      repository: repositorySchema,
      rubric: rubricSchema,
      plan: planSchema,
      manifest: manifestSchema,
      attempt: attemptSchema,
      result: resultSchema,
      review: reviewSchema,
      judge: judgeOutputSchema,
      "semantic-judge": semanticOutputSchema,
      "semantic-policy": semanticPolicySchema,
    };
    for (const [name, schema] of Object.entries(definitions)) {
      const io = [
        "case",
        "feedback",
        "dataset",
        "experiment",
        "profile",
        "repository",
        "rubric",
      ].includes(name)
        ? "input"
        : "output";
      const document = z.toJSONSchema(schema, {
        target: "draft-07",
        io,
        unrepresentable: "any",
      });
      const value =
        JSON.stringify(
          CanonicalJson.parse(
            CanonicalJson.serialize(z.json().parse(document)),
          ),
          null,
          2,
        ) + "\n";
      const file = join(directory, name + ".schema.json");
      if (check) {
        if ((await readFile(file, "utf8")) !== value) {
          throw new EvaluationFault(
            "configuration",
            "SCHEMA_OUT_OF_DATE",
            "Regenerate schema: " + name,
          );
        }
      } else {
        await writeFile(file, value);
      }
    }
    return Object.keys(definitions);
  }
}
