import { ExecutionPolicy } from "../domain/execution-policy.js";
import { profileLayer, profileSchema } from "../domain/profile.schema.js";
import type { Profile, ProfileLayer } from "../domain/profile.schema.js";

export class Configuration {
  private constructor() {}

  public static profile(
    repository: ProfileLayer,
    selected: ProfileLayer,
    overrides: ProfileLayer,
  ): Profile {
    const defaults = profileSchema.parse({
      schemaVersion: 1,
      id: "local",
      agent: {
        adapter: "scripted",
        model: null,
        reasoning: null,
        sandbox: "portable-trusted",
        ociRuntime: "docker",
        network: "none",
        image: null,
      },
      limit: {
        maxTrials: 150,
        maxAttempts: 300,
        agentConcurrency: 1,
        graderConcurrency: 1,
        agentMs: 900000,
        inactivityMs: 300000,
        graderMs: 300000,
        modelCalls: 24,
        modelOutputTokens: 8192,
        outputBytes: 524288,
        artifactBytes: 67108864,
        workspaceBytes: 4194304,
        memoryMb: 768,
        cpus: 1,
        retries: 1,
        backoffMs: 100,
      },
      judge: {
        mode: "disabled",
        model: null,
        base: "openai",
        maxOutputTokens: 1400,
        inputBytes: 24576,
      },
      budget: { mode: "none" },
      artifacts: { visibility: "local", retainDays: 30 },
      repetitions: 1,
      acceptance: {
        id: "development",
        maxMandatoryFailures: 0,
        minCoverage: 1,
      },
    });
    let profile = defaults;
    for (const layer of [repository, selected, overrides]) {
      const edit = profileLayer.parse(layer);
      profile = profileSchema.parse({
        ...profile,
        ...edit,
        agent: { ...profile.agent, ...edit.agent },
        limit: { ...profile.limit, ...edit.limit },
        judge: { ...profile.judge, ...edit.judge },
        artifacts: { ...profile.artifacts, ...edit.artifacts },
      });
    }
    ExecutionPolicy.validate(profile);
    return profile;
  }
}
