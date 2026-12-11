import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { ExperimentPlan } from "../../src/feature/experiment/domain/experiment-plan.js";

const exec = promisify(execFile);
const cwd = new URL("../../", import.meta.url);
const cli = new URL("../../dist/cli/main.js", import.meta.url).pathname;

it("freezes two longitudinal case contracts and four counterbalanced pairs", async () => {
  const directory = await mkdtemp(join(tmpdir(), "eeh-long-plan-"));
  try {
    const destination = join(directory, "plan.json");
    const result = await exec(
      process.execPath,
      [cli, "longitudinal", "plan", "--out", destination, "--json"],
      { cwd },
    ).then(
      ({ stdout }) => JSON.parse(stdout) as unknown,
      (error: unknown) => ({ failure: String(error) }),
    );
    expect(result).toMatchObject({ pairs: 4, maxAgentAttempts: 24 });
    const plan = ExperimentPlan.restore(
      JSON.parse(await readFile(destination, "utf8")),
    ).data;
    expect(plan.profile.agent).toMatchObject({
      model: "gpt-6-luna",
      reasoning: "medium",
      sandbox: "seatbelt",
    });
    expect(plan.profile.judge.mode).toBe("disabled");
    expect(plan.cases).toHaveLength(2);
    expect(plan.trials.map(({ variant }) => variant)).toEqual([
      "baseline",
      "treatment",
      "treatment",
      "baseline",
      "treatment",
      "baseline",
      "baseline",
      "treatment",
    ]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}, 15000);
