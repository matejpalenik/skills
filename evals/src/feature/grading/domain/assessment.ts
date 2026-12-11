export type CriterionVerdict =
  "pass" | "fail" | "error" | "not-applicable" | "insufficient";
export type TrialVerdict = "pass" | "fail" | "indeterminate" | "not-evaluated";
export type ExecutionStatus =
  | "succeeded"
  | "failed"
  | "timeout"
  | "cancelled"
  | "interrupted"
  | "budget-exhausted";

interface Gate {
  readonly required: boolean;
  readonly verdict: CriterionVerdict;
}

export class TrialAssessment {
  private constructor() {}

  public static verdict(
    status: ExecutionStatus,
    grades: readonly Gate[],
  ): TrialVerdict {
    if (status !== "succeeded") return "not-evaluated";
    const mandatory = grades.filter((grade) => grade.required);
    if (mandatory.some((grade) => grade.verdict === "fail")) return "fail";
    if (
      mandatory.length === 0 ||
      mandatory.some((grade) => grade.verdict !== "pass")
    )
      return "indeterminate";
    return "pass";
  }
}
