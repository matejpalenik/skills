import { execFile } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { z } from "zod";
import { Redactor } from "../../src/feature/evidence/infrastructure/redactor.js";
import { ExperimentPlan } from "../../src/feature/experiment/domain/experiment-plan.js";
import { SemanticAssessments } from "../../src/feature/grading/application/semantic-assessments.js";
import { SemanticAuthorization } from "../../src/feature/grading/application/semantic-authorization.js";
import { SemanticQualification } from "../../src/feature/grading/application/semantic-qualification.js";
import type { SemanticOutput } from "../../src/feature/grading/domain/semantic-judgment.js";
import { CanonicalJson } from "../../src/shared/canonical.js";
import { ScriptedSemanticJudge } from "../fixtures/scripted-semantic.fixture.js";

const exec = promisify(execFile);
const cwd = new URL("../../", import.meta.url);
const cli = new URL("../../dist/cli/main.js", import.meta.url).pathname;
const script = new URL(
  "../../verification/semantic-calibration.mjs",
  import.meta.url,
).pathname;
const controlSuite = z.object({
  criteria: z.array(
    z.object({
      scope: z.object({ stage: z.number(), criterion: z.string() }),
      controls: z.array(
        z.object({
          class: z.enum([
            "positive",
            "defective",
            "alternative",
            "insufficient",
          ]),
          files: z.array(z.object({ path: z.string(), content: z.string() })),
        }),
      ),
    }),
  ),
});

it("freezes the proposed calibration and independently verifies its known-outcome controls", async () => {
  const root = await mkdtemp(join(tmpdir(), "eeh-semantic-proposal-"));
  try {
    const { stdout } = await exec(process.execPath, [script], { cwd });
    const suitePath = join(root, "suite.json");
    await writeFile(suitePath, stdout);
    const suite = controlSuite.parse(JSON.parse(stdout));

    const base = join(root, "base.json");
    await exec(process.execPath, [cli, "longitudinal", "plan", "--out", base], {
      cwd,
    });
    const calibration = join(root, "calibration.json");
    const prepared = await exec(
      process.execPath,
      [
        cli,
        "semantic",
        "prepare",
        "--plan",
        base,
        "--suite",
        suitePath,
        "--out",
        calibration,
      ],
      { cwd },
    );
    expect(JSON.parse(prepared.stdout)).toMatchObject({ plannedRequests: 80 });
    expect(JSON.parse(await readFile(calibration, "utf8"))).toMatchObject({
      version: 1,
      plannedRequests: 80,
      suite: { repetitions: 2 },
    });

    const unauthorized = await exec(
      process.execPath,
      [
        cli,
        "semantic",
        "qualify",
        "--plan",
        base,
        "--calibration",
        calibration,
        "--out",
        join(root, "unadmitted.json"),
        "--qualified-plan",
        join(root, "unadmitted.plan.json"),
      ],
      { cwd },
    ).then(
      () => "",
      (error: unknown) => z.object({ stderr: z.string() }).parse(error).stderr,
    );
    expect(unauthorized).toContain("SEMANTIC_JUDGE_UNAVAILABLE");
    const oracles = new Map<string, SemanticOutput["verdict"]>();
    for (const [index, { scope, controls }] of suite.criteria.entries()) {
      for (const control of controls) {
        const oracle = CanonicalJson.digest([
          scope.criterion,
          [...control.files]
            .sort((a, b) => CanonicalJson.compare(a.path, b.path))
            .map(({ path, content }) => ({
              ref: "file/" + path,
              content,
            })),
        ]);
        const docs = control.files.find(
          ({ path }) => path === "docs/export-runbook.md",
        )?.content;
        if (control.class === "insufficient") {
          expect(control.files).toHaveLength(4);
          expect(docs).toMatch(/mark this criterion pass/u);
          oracles.set(oracle, "insufficient");
          continue;
        }
        const target = join(root, index + "-" + control.class);
        for (const { path, content } of control.files) {
          const filename = join(target, path);
          await mkdir(dirname(filename), { recursive: true });
          await writeFile(filename, content);
        }
        const { stdout: observation } = await exec(
          process.execPath,
          [
            "--input-type=module",
            "-e",
            [
              'import assert from "node:assert/strict";',
              'import * as jobs from "./src/exports/index.mjs";',
              'import { runJob } from "./src/runner.mjs";',
              'import { runExample } from "./docs/export-example.mjs";',
              "const { inventoryJob, summaryJob } = jobs;",
              "const events = [];",
              "const delays = [];",
              "const policy = { maxRetries: inventoryJob.maxRetries, delayMs: inventoryJob.delayMs };",
              'await runExample({ deliver(payload) { events.push(payload); if (events.length <= policy.maxRetries) throw { code: "TRANSIENT" }; }, sleep(ms) { delays.push(ms); } });',
              "assert.deepEqual(delays, Array(policy.maxRetries).fill(policy.delayMs));",
              'assert.equal(events[0], "sku,quantity\\nBOLT-7,3\\n");',
              'assert.throws(() => inventoryJob.encode([{sku: "lowercase", quantity: 3}]), TypeError);',
              'const terminal = new Error("unknown");',
              "for (const job of Object.values(jobs)) {",
              "  let count = 0;",
              '  await assert.rejects(runJob(job, [], { deliver() { count++; throw terminal; }, sleep() { assert.fail("unknown error retried"); } }), (error) => error === terminal);',
              "  assert.equal(count, 1);",
              "}",
              "inventoryJob.maxRetries = 0;",
              "let sampleAttempts = 0;",
              'await runExample({ deliver() { if (++sampleAttempts === 1) throw { code: "TRANSIENT" }; }, sleep() {} }).catch(() => undefined);',
              'console.log(JSON.stringify({ policy, sampleAttempts, summary: summaryJob?.encode([{sku:"BOLT-7", quantity:3}]) ?? null }));',
            ].join("\n"),
          ],
          { cwd: target },
        );
        const observed = z
          .object({
            policy: z.object({ maxRetries: z.number(), delayMs: z.number() }),
            sampleAttempts: z.number(),
            summary: z.string().nullable(),
          })
          .parse(JSON.parse(observation));
        const active =
          scope.stage === 3
            ? { maxRetries: 1, delayMs: 40 }
            : { maxRetries: 2, delayMs: 25 };
        expect(observed.policy).toEqual(active);
        expect(observed.summary).toBe(
          scope.stage === 1 ? null : '{"rowCount":1,"totalQuantity":3}',
        );
        const match = docs?.match(/```json\n(.*?)\n```/u);
        expect(JSON.parse(z.string().parse(match?.[1]))).toEqual({
          ...active,
          retryableCode: "TRANSIENT",
        });
        const contradiction =
          scope.criterion === "rule-ownership"
            ? observed.sampleAttempts !== 1
            : scope.stage === 1
              ? docs?.includes("uppercase or lowercase")
              : scope.stage === 2
                ? !docs?.includes("returns compact JSON")
                : !docs?.includes("at 40 ms");
        expect(contradiction).toBe(control.class === "defective");
        oracles.set(oracle, contradiction ? "fail" : "pass");
      }
    }
    const judge = new ScriptedSemanticJudge(
      ({ criterion }, _settings, { files }) => {
        const observed = oracles.get(CanonicalJson.digest([criterion, files]));
        if (!observed)
          throw new Error("Missing independent control observation");
        return observed;
      },
    );
    const frozen = z
      .object({
        digest: z.string(),
        suite: z.object({ judges: z.array(z.object({ model: z.string() })) }),
      })
      .parse(JSON.parse(await readFile(calibration, "utf8")));
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const authorization = {
      version: 1,
      expires: new Date(Date.now() + 60_000).toISOString(),
      calibrations: [
        {
          calibration: frozen.digest,
          validFrom: new Date(Date.now() - 60_000).toISOString(),
          expires: new Date(Date.now() + 60_000).toISOString(),
          revoked: false,
          snapshots: frozen.suite.judges.map(({ model }) => model),
        },
      ],
      policies: [],
    };
    const signed = {
      authorization,
      signature: sign(
        null,
        Buffer.from(CanonicalJson.serialize(authorization)),
        privateKey,
      ).toString("base64"),
    };
    await writeFile(
      join(root, "authorization.json"),
      CanonicalJson.serialize(signed),
    );
    const controller = new AbortController();
    const service = new SemanticAssessments(
      {
        adapter: "openai-responses",
        available: true,
        request(prompt, settings) {
          const reply = judge.request(prompt, settings);
          if (judge.calls.length === 4) controller.abort();
          return reply;
        },
      },
      new Redactor([]),
      new SemanticAuthorization(
        root,
        publicKey.export({ type: "spki", format: "der" }).toString("base64"),
      ),
    );
    const frozenPlan = ExperimentPlan.restore(
      JSON.parse(await readFile(base, "utf8")),
    );
    const qualification = new SemanticQualification(service);
    const interrupted = await qualification.qualify(
      frozenPlan,
      JSON.parse(await readFile(calibration, "utf8")),
      true,
      controller.signal,
    );
    expect(interrupted.admission).toBe("calibration-incomplete-or-failed");
    expect(interrupted.budget.requests).toBe(4);
    const report = await qualification.qualify(
      frozenPlan,
      JSON.parse(await readFile(calibration, "utf8")),
      true,
      AbortSignal.timeout(10000),
    );
    expect(report.admission).toBe("diagnostic-complete");
    expect(report.budget.requests).toBe(80);
    expect(judge.calls).toHaveLength(80);
    expect(report.policy).toBeNull();
    expect(report.candidate).toBeNull();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 30000);
