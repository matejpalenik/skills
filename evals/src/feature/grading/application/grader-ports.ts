import type { RunId } from "../../execution/application/ports.js";
import type { FrozenFile } from "../../experiment/domain/plan.schema.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import type {
  Failure,
  Grade,
  JudgeOutput,
  Usage,
} from "../../execution/domain/records.schema.js";
import type {
  GraderDefinition,
  Rubric,
} from "../../catalogue/domain/case.schema.js";

export type ExecutableGrader = Extract<
  GraderDefinition,
  { kind: "command" | "tests" }
>;
export type VerificationObservation = Grade["verifier"][number];
export interface VerificationRequest {
  readonly owner?: RunId;
  readonly profile: Profile;
  readonly files: readonly FrozenFile[];
  readonly resources: FrozenFile | undefined;
  readonly invocation: ExecutableGrader["invocation"];
  readonly input: string;
  readonly signal: AbortSignal;
}

export interface CommandVerifier {
  invoke(request: VerificationRequest): Promise<VerificationObservation>;
}

export interface ReviewEvidence {
  readonly ref: string;
  readonly content: string;
}

export interface JudgeRequest {
  readonly owner?: RunId;
  readonly profile: Profile;
  readonly rubric: Rubric;
  readonly evidence: readonly ReviewEvidence[];
  readonly signal: AbortSignal;
}

export type JudgeResult = {
  readonly configuration: {
    readonly requested: string;
    readonly effective: string | null;
    readonly usage: Usage;
  };
} & (
  | { readonly output: JudgeOutput; readonly failure: null }
  | { readonly output: null; readonly failure: Failure }
);

export interface ModelJudge {
  assess(request: JudgeRequest): Promise<JudgeResult>;
}
