import { spawn, execFile } from "node:child_process";
import { readFile, writeFile, mkdtemp, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

const exec = promisify(execFile);
const cwd = new URL("../../", import.meta.url);
const cli = new URL("../../dist/cli/main.js", import.meta.url).pathname;
const text = z.string();
const trial = z.object({
  id: text,
  variant: text,
  verdict: text,
  status: text,
});
const run = z.object({
  run: text,
  path: text,
  classification: text,
  status: text,
  trials: z.array(trial),
  metrics: z.object({
    planned: z.number(),
    executed: z.number(),
    passed: z.number(),
    failed: z.number(),
    retries: z.number(),
    unexecuted: z.number(),
  }),
  acceptance: z.object({ verdict: text }),
});
type Summary = z.output<typeof run>;

let scratch: string;
let report: Summary;
let store: string;

async function invoke(
  args: readonly string[],
  expected = 0,
  selectedStore = store,
) {
  const clean: NodeJS.ProcessEnv = { ...process.env };
  delete clean["EVAL_CODEX_API_KEY"];
  delete clean["EVAL_JUDGE_API_KEY"];
  delete clean["OPENAI_API_KEY"];
  try {
    const result = await exec(
      process.execPath,
      [cli, ...args, "--store", selectedStore, "--json"],
      { cwd, env: clean, maxBuffer: 8_388_608 },
    );
    expect(expected).toBe(0);
    expect(result.stderr).toBe("");
    return { stdout: result.stdout, stderr: result.stderr };
  } catch (error) {
    const code = z
      .object({ code: z.number(), stdout: text, stderr: text })
      .parse(error);
    expect(code.code, JSON.stringify(code)).toBe(expected);
    return code;
  }
}

function subject(tag: string) {
  const selected = report.trials.find(({ variant }) => variant === tag);
  if (!selected) throw new Error("Missing test variant " + tag);
  return selected.id;
}

beforeAll(async () => {
  scratch = await mkdtemp(join(tmpdir(), "eeh-offline-test-"));
  store = join(scratch, "runs");
  const result = await invoke(
    ["run", "--dataset", "offline", "--experiment", "offline-challenge"],
    2,
  );
  report = run.parse(JSON.parse(result.stdout));
}, 15000);

afterAll(async () => {
  if (scratch) await rm(scratch, { recursive: true, force: true });
});

describe("offline experiment against known reference outcomes", () => {
  it("uses the planned denominator across pass, fail, missing evidence, retry and timeout", () => {
    expect(report.classification).toBe("scripted");
    expect(report.status).toBe("completed");
    expect(report.metrics).toMatchObject({
      planned: 5,
      executed: 5,
      passed: 2,
      failed: 1,
      retries: 1,
    });
    expect(
      report.trials.map(({ variant, status, verdict }) => [
        variant,
        status,
        verdict,
      ]),
    ).toEqual([
      ["baseline", "succeeded", "pass"],
      ["treatment", "succeeded", "fail"],
      ["missing", "succeeded", "indeterminate"],
      ["retry", "succeeded", "pass"],
      ["timeout", "timeout", "not-evaluated"],
    ]);
  });

  it("keeps a transient attempt and starts a fresh workspace for retry", async () => {
    const evidence = await invoke([
      "report",
      report.run,
      "--trial",
      subject("retry"),
    ]);
    const history = z
      .object({
        attempts: z.array(
          z.object({
            value: z.object({
              workspace: text,
              attempt: z.number(),
              agent: z.object({
                status: text,
                session: text.nullable(),
                stdout: text,
              }),
            }),
          }),
        ),
      })
      .parse(JSON.parse(evidence.stdout));
    expect(
      history.attempts.map(({ value }) => [value.attempt, value.agent.status]),
    ).toEqual([
      [1, "failed"],
      [2, "succeeded"],
    ]);
    expect(
      new Set(history.attempts.map(({ value }) => value.workspace)).size,
    ).toBe(2);
    expect(
      new Set(history.attempts.map(({ value }) => value.agent.session)).size,
    ).toBe(2);
  });

  it("finds the regressed variant and rejects an unrequested treatment axis", async () => {
    const result = await invoke(["compare", report.run], 2);
    const comparison = z
      .object({
        classification: text,
        evidenceKind: text,
        confirmedRegressions: z.number(),
        pairedCases: z.array(z.object({ plannedDifference: z.number() })),
      })
      .parse(JSON.parse(result.stdout));
    expect(comparison).toMatchObject({
      classification: "controlled",
      evidenceKind: "scripted",
      confirmedRegressions: 1,
      pairedCases: [{ plannedDifference: -1 }],
    });
    const invalid = await invoke(
      ["compare", report.run, "--treatment", "skill-presence"],
      3,
    );
    expect(invalid.stdout).toBe("");
    expect(invalid.stderr).toContain("COMPARISON_INCOMPATIBLE");
    const descriptive = await invoke(
      ["compare", report.run, "--treatment", "skill-presence", "--descriptive"],
      5,
    );
    expect(descriptive.stdout).toContain("descriptive-only");
  });

  it("regrades the captured failure without creating an agent attempt", async () => {
    const id = subject("treatment");
    const attempts = join(report.path, "trials", id, "attempts");
    const before = await readdir(attempts);
    const result = await invoke(["regrade", report.run, "--trial", id]);
    const assessment = z
      .object({
        result: z.object({
          verdict: text,
          grades: z.array(z.json()),
          priorGrades: z.array(z.json()),
        }),
      })
      .parse(JSON.parse(result.stdout));
    expect(assessment.result.verdict).toBe("fail");
    expect(assessment.result.grades).toEqual(assessment.result.priorGrades);
    expect(await readdir(attempts)).toEqual(before);
  });

  it("imports a blinded human assessment and preserves original grades", async () => {
    const id = subject("baseline");
    const original = join(report.path, "trials", id, "result.json");
    const previous = await readFile(original, "utf8");
    const output = await invoke([
      "review",
      "export",
      report.run,
      "--trial",
      id,
    ]);
    const pack = z
      .object({
        evidenceDigest: text,
        rubrics: z.array(z.object({ criterion: text, version: z.number() })),
      })
      .parse(JSON.parse(output.stdout));
    expect(output.stdout).not.toContain('"variant"');
    const rubric = pack.rubrics[0];
    const review = join(scratch, "review.json");
    await writeFile(
      review,
      JSON.stringify({
        schemaVersion: 1,
        run: report.run,
        trial: id,
        evidenceDigest: pack.evidenceDigest,
        criterion: rubric?.criterion,
        rubricVersion: rubric?.version,
        reviewer: "fixture-reviewer",
        verdict: "pass",
        score: 1,
        evidence: ["file/answer.json"],
        rationale: "The captured ledger total is 42.",
        assessed: "2026-12-09T10:00:00Z",
      }),
    );
    const imported = await invoke([
      "review",
      "import",
      report.run,
      "--input",
      review,
    ]);
    const reviewId = z
      .object({ id: text })
      .parse(JSON.parse(imported.stdout)).id;
    const assessment = await invoke([
      "regrade",
      report.run,
      "--trial",
      id,
      "--human-review",
      reviewId,
    ]);
    expect(assessment.stdout).toContain("human-review");
    expect(await readFile(original, "utf8")).toBe(previous);
    expect((await invoke(["calibrate", report.run])).stdout).toContain(
      '"reviews": 1',
    );
  });

  it("detects corrupt evidence before comparison or regrading", async () => {
    const id = subject("treatment");
    const path = join(report.path, "trials", id, "attempts", "00001.json");
    const original = await readFile(path, "utf8");
    await writeFile(
      path,
      original.replace(
        /"sha256":"[0-9a-f]{64}"/,
        '"sha256":"' + "0".repeat(64) + '"',
      ),
    );
    try {
      const result = await invoke(["regrade", report.run, "--trial", id], 4);
      expect(result.stderr).toContain("RECORD_CORRUPT");
      expect((await invoke(["compare", report.run], 4)).stderr).toContain(
        "RECORD_CORRUPT",
      );
    } finally {
      await writeFile(path, original);
    }
  });

  it("reproduces frozen inputs under a new run identity", async () => {
    const source = run.parse(
      JSON.parse((await invoke(["run", "--dataset", "offline"])).stdout),
    );
    const copy = run.parse(
      JSON.parse((await invoke(["reproduce", source.run])).stdout),
    );
    expect(copy.run).not.toBe(source.run);
    expect(copy.trials[0]?.verdict).toBe("pass");
    const manifest = await invoke(["status", copy.run]);
    expect(manifest.stdout).toContain(source.run);
  });

  it("records exhausted attempt budgets as incomplete and preserves unexecuted trials", async () => {
    const result = await invoke(
      [
        "run",
        "--dataset",
        "offline",
        "--repetitions",
        "3",
        "--max-attempts",
        "1",
      ],
      5,
    );
    const limited = run.parse(JSON.parse(result.stdout));
    expect(limited.status).toBe("failed");
    expect(limited.metrics).toMatchObject({
      planned: 3,
      executed: 1,
      passed: 1,
      unexecuted: 2,
    });
    expect(limited.acceptance.verdict).not.toBe("accepted");
  });

  it("cancels the process tree, stops dispatch and resumes with a fresh attempt", async () => {
    const localStore = join(scratch, "cancel");
    const job = spawn(
      process.execPath,
      [
        cli,
        "run",
        "--dataset",
        "offline",
        "--experiment",
        "offline-challenge",
        "--variant",
        "timeout",
        "--repetitions",
        "2",
        "--jobs",
        "1",
        "--store",
        localStore,
        "--json",
      ],
      { cwd, stdio: ["ignore", "pipe", "pipe"] },
    );
    const chunks: Buffer[] = [];
    job.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    const exit = new Promise<number | null>((resolve) =>
      job.once("close", resolve),
    );
    let observed = false;
    for (let tries = 0; tries < 75; tries += 1) {
      const ids = await readdir(join(localStore, "runs")).catch(() => []);
      const id = ids[0];
      if (
        id &&
        (
          await readFile(
            join(localStore, "runs", id, "events.jsonl"),
            "utf8",
          ).catch(() => "")
        ).includes('"state":"executing"')
      ) {
        observed = true;
        break;
      }
      await delay(25);
    }
    job.kill("SIGINT");
    expect(await exit).toBe(130);
    expect(observed).toBe(true);
    const cancelled = run.parse(JSON.parse(Buffer.concat(chunks).toString()));
    expect(cancelled.status).toBe("cancelled");
    expect(cancelled.metrics).toMatchObject({ planned: 2, executed: 1 });
    const resumed = run.parse(
      JSON.parse(
        (await invoke(["resume", cancelled.run], 4, localStore)).stdout,
      ),
    );
    expect(resumed.trials.every(({ status }) => status === "timeout")).toBe(
      true,
    );
    expect(resumed.metrics).toMatchObject({ executed: 2, retries: 1 });
  }, 15000);
});

it("does not grant an extra transient retry when result publication was interrupted", async () => {
  const { Harness } = await import("../../src/bootstrap/harness.js");
  const { unlink } = await import("node:fs/promises");
  const localStore = join(scratch, "interrupted-retry");
  const harness = await Harness.open(cwd.pathname.replace(/\/$/, ""));
  const plan = await harness.plan({
    profile: "offline",
    controlled: false,
    experiment: "offline-challenge",
    selection: { dataset: "offline", variants: ["retry"] },
    overrides: { limit: { retries: 0 } },
  });
  const frozen = join(scratch, "retry-plan.json");
  await writeFile(frozen, JSON.stringify(plan.data));
  const failed = run.parse(
    JSON.parse((await invoke(["run", "--plan", frozen], 4, localStore)).stdout),
  );
  const trial = failed.trials[0];
  if (!trial) throw new Error("Missing failed trial");
  const records = await (
    await harness.store(localStore, false)
  ).get(failed.run);
  const manifest = await records.manifest();
  await records.write(
    "manifest.json",
    { ...manifest, status: "running", ended: null, integrity: null },
    true,
  );
  await unlink(join(records.path, "trials", trial.id, "result.json"));
  const resumed = run.parse(
    JSON.parse((await invoke(["resume", failed.run], 4, localStore)).stdout),
  );
  expect(resumed.trials[0]?.status).toBe("failed");
  expect(resumed.metrics.retries).toBe(0);
  expect(
    await readdir(join(records.path, "trials", trial.id, "attempts")),
  ).toEqual(["00001.json", "00001.started.json"]);
});

it("protects fresh and owned runs and removes only sealed managed data after retention", async () => {
  const { Harness } = await import("../../src/bootstrap/harness.js");
  const source = run.parse(
    JSON.parse((await invoke(["run", "--dataset", "offline"])).stdout),
  );
  const harness = await Harness.open(cwd.pathname.replace(/\/$/, ""));
  const managed = await harness.store(store, false);
  const records = await managed.get(source.run);
  const fresh = new Date();
  const expired = new Date(fresh.getTime() + 8 * 86400000);
  expect(await managed.clean(source.run, true, fresh)).toMatchObject({
    eligible: false,
    removed: false,
  });
  const release = await records.claim(false);
  try {
    await expect(managed.clean(source.run, true, expired)).rejects.toThrow(
      /ownership/i,
    );
  } finally {
    await release();
  }
  expect(await managed.clean(source.run, false, expired)).toMatchObject({
    eligible: true,
    removed: false,
  });
  expect(await managed.clean(source.run, true, expired)).toMatchObject({
    eligible: true,
    removed: true,
  });
  await expect(managed.get(source.run)).rejects.toThrow();
  expect(
    (await managed.list()).some((manifest) => manifest.run === report.run),
  ).toBe(true);
});
