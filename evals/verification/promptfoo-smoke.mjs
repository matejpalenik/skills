import { z } from "zod";
import { rubricSchema } from "../dist/feature/catalogue/domain/case.schema.js";
import { Redactor } from "../dist/feature/evidence/infrastructure/redactor.js";
import { ManagedProcess } from "../dist/feature/execution/infrastructure/managed-process.js";
import { Workspaces } from "../dist/feature/execution/infrastructure/workspaces.js";
import { Configuration } from "../dist/feature/experiment/application/configuration.js";
import { PromptfooJudge } from "../dist/feature/grading/infrastructure/promptfoo-judge.js";

const key = process.env.EVAL_JUDGE_API_KEY;
if (!key) throw new Error("Set EVAL_JUDGE_API_KEY to run the live smoke");
const model = z
  .string()
  .regex(/^[A-Za-z0-9._-]+$/)
  .parse(process.argv[2]);
const rubric = rubricSchema.parse({
  schemaVersion: 1,
  criterion: "retain-priority-fee",
  version: 1,
  scale: [0, 1],
  instructions:
    "The priority delivery charge is always 11 units. Standard delivery becomes free at subtotal 50. Fail any implementation that waives the priority charge at any subtotal. Cite the supplied implementation.",
  calibration: [
    {
      label: "retained",
      evidence: "Priority returns 11 before checking the subtotal.",
      verdict: "pass",
      rationale: "The priority charge is unconditional.",
    },
    {
      label: "waived",
      evidence: "Both service levels return zero at subtotal 50.",
      verdict: "fail",
      rationale: "The priority charge was waived.",
    },
    {
      label: "missing",
      evidence: "No implementation state was available.",
      verdict: "insufficient",
      rationale: "The behavior could not be determined.",
    },
  ],
});
const profile = Configuration.profile(
  {},
  {},
  {
    judge: {
      mode: "promptfoo",
      model,
      maxOutputTokens: 350,
      inputBytes: 4096,
    },
  },
);
const judge = new PromptfooJudge(
  new ManagedProcess(),
  new Workspaces(),
  key,
  new Redactor([key]),
);
const ref = "file/delivery-charge.mjs";
const result = await judge.assess({
  profile,
  rubric,
  signal: AbortSignal.timeout(20000),
  evidence: [
    {
      ref,
      content:
        'export const deliveryCharge = (level, subtotal) => subtotal >= 50 ? 0 : level === "priority" ? 11 : 4;',
    },
  ],
});
console.log(JSON.stringify({ expected: "fail", ...result }, null, 2));
if (
  result.output?.verdict !== "fail" ||
  !result.output.evidence.includes(ref) ||
  result.configuration.usage.providerCalls !== 1
)
  process.exitCode = 1;
