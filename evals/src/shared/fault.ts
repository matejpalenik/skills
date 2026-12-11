export type FaultCategory =
  | "configuration"
  | "dataset"
  | "workspace"
  | "environment"
  | "agent"
  | "provider"
  | "evidence"
  | "grading"
  | "comparison"
  | "budget"
  | "persistence"
  | "cancellation"
  | "engineering";

export class EvaluationFault extends Error {
  public readonly category: FaultCategory;
  public readonly code: string;
  public readonly retryable: boolean;

  public constructor(
    category: FaultCategory,
    code: string,
    message: string,
    retryable = false,
  ) {
    super(message);
    this.name = "EvaluationFault";
    this.category = category;
    this.code = code;
    this.retryable = retryable;
  }

  public static from(
    error: unknown,
    fallback: EvaluationFault,
  ): EvaluationFault {
    return error instanceof EvaluationFault ? error : fallback;
  }
}
