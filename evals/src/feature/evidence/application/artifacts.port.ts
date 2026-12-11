import type { z } from "zod";
import type { RunId } from "../../execution/application/ports.js";
import type {
  Attempt,
  Manifest,
  TrialResult,
} from "../../execution/domain/records.schema.js";
import type { ExperimentPlan } from "../../experiment/domain/experiment-plan.js";
import type {
  Plan,
  PlannedTrial,
} from "../../experiment/domain/plan.schema.js";

export interface Stored<T> {
  readonly value: T;
  readonly sha256: string;
}

export interface Finalization {
  readonly records: readonly string[];
  readonly summary: string;
  readonly failures: string;
}

export interface RunRecords {
  readonly path: string;
  write(path: string, value: unknown, mutable?: boolean): Promise<string>;
  read<T extends z.ZodType>(
    path: string,
    schema: T,
  ): Promise<Stored<z.output<T>>>;
  optional<T extends z.ZodType>(
    path: string,
    schema: T,
  ): Promise<Stored<z.output<T>> | null>;
  manifest(): Promise<Manifest>;
  plan(): Promise<ExperimentPlan>;
  log(event: unknown): Promise<void>;
  files(path: string): Promise<string[]>;
  result(
    trial: PlannedTrial,
    finalized?: Finalization,
  ): Promise<TrialResult | null>;
  attempts(
    trial: PlannedTrial,
    finalized?: Finalization,
  ): Promise<Array<Stored<Attempt>>>;
  seals(): Promise<void>;
  seal(
    terminal: Manifest["status"],
    plan: string,
    paths: readonly string[],
  ): Promise<string>;
  finalization(): Promise<Finalization | null>;
  claim(recover: boolean): Promise<() => Promise<void>>;
}

export interface RunStore {
  create(
    id: RunId,
    cap: number,
    inputs: { readonly plan: Plan; readonly manifest: Manifest },
  ): Promise<RunRecords>;
}

export interface SecretRedaction {
  clean(value: string): string;
}
