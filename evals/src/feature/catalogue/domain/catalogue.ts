import type { DatasetDefinition } from "./case.schema.js";
import type { ResolvedCase } from "../../experiment/domain/plan.schema.js";

export interface DatasetEntry {
  readonly definition: DatasetDefinition;
  readonly digest: string;
}
export interface Catalogue {
  readonly cases: readonly ResolvedCase[];
  readonly datasets: readonly DatasetEntry[];
}
