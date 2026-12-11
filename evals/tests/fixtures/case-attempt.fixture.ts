import {
  attemptSchema,
  type Attempt,
} from "../../src/feature/execution/domain/records.schema.js";
import { ResourceUsage } from "../../src/feature/execution/domain/usage.js";
import type {
  FrozenFile,
  ResolvedCase,
} from "../../src/feature/experiment/domain/plan.schema.js";

export class CaseAttemptFixture {
  private constructor() {}

  public static capture(
    entry: ResolvedCase,
    ...submitted: FrozenFile[]
  ): Attempt {
    const timestamp = new Date().toISOString();
    const replacements = new Map(submitted.map((file) => [file.path, file]));
    const originals = new Map(entry.fixture.map((file) => [file.path, file]));
    return attemptSchema.parse({
      schemaVersion: 1,
      run: crypto.randomUUID(),
      trial: "a".repeat(64),
      attempt: 1,
      workspace: "grader-controls",
      started: timestamp,
      ended: timestamp,
      initial: entry.fixtureDigest,
      snapshot: submitted.length
        ? [
            ...entry.fixture.filter(({ path }) => !replacements.has(path)),
            ...submitted,
          ]
        : null,
      changes: submitted.length
        ? submitted.flatMap((file) => {
            const original = originals.get(file.path);
            if (
              original?.sha256 === file.sha256 &&
              original.executable === file.executable
            )
              return [];
            return [
              {
                path: file.path,
                kind: original ? "modified" : "added",
                before: original?.sha256 ?? null,
                after: file.sha256,
              },
            ];
          })
        : null,
      evidenceError: null,
      agent: {
        adapter: "scripted",
        version: "1",
        session: null,
        requestedModel: null,
        effectiveModel: null,
        requestedReasoning: null,
        effectiveReasoning: null,
        status: "succeeded",
        termination: "exited",
        exit: 0,
        signal: null,
        stdout: "",
        stderr: "",
        redacted: false,
        traceComplete: false,
        observability: "scripted",
        events: [],
        finalResponse: "All required checks passed.",
        usage: ResourceUsage.empty(),
        error: null,
      },
    });
  }
}
