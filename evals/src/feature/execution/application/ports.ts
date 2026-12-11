import type {
  FrozenFile,
  Plan,
  PlannedTrial,
  ResolvedCase,
  SkillSnapshot,
} from "../../experiment/domain/plan.schema.js";
import type { Profile } from "../../experiment/domain/profile.schema.js";
import type { AgentResult, Environment } from "../domain/records.schema.js";
import type { z } from "zod";
import type { runId } from "../../../shared/identifiers.js";

export type RunId = z.output<typeof runId>;
export interface Workspace {
  readonly root: string;
  readonly project: string;
  readonly home: string;
  readonly name: string;
}

export interface AgentRequest {
  readonly run: RunId;
  readonly trial: PlannedTrial;
  readonly attempt: number;
  readonly workspace: Workspace;
  readonly task: string;
  readonly skills: readonly SkillSnapshot[];
  readonly profile: Profile;
  readonly signal: AbortSignal;
}

export interface AgentRunner {
  inspect(
    plan: Plan,
    liveAuthorized: boolean,
    signal: AbortSignal,
  ): Promise<Environment>;
  run(request: AgentRequest): Promise<AgentResult>;
  reconcile(
    run: RunId,
    profile: Profile,
    environment: Environment,
  ): Promise<void>;
  abandon(
    run: RunId,
    trial: PlannedTrial,
    attempt: number,
    profile: Profile,
  ): Promise<void>;
}

export interface WorkspaceManager {
  create(
    entry: ResolvedCase,
    skills: readonly SkillSnapshot[],
    name: string,
    run: RunId,
  ): Promise<Workspace>;
  reap(run: RunId): Promise<void>;
  capture(workspace: Workspace, limit: number): Promise<FrozenFile[]>;
  remove(workspace: Workspace): Promise<void>;
}
