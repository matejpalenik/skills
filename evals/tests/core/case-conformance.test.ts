import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import { SafeFiles } from "../../src/shared/safe-files.js";

const root = new URL("../../", import.meta.url).pathname;

it("requires independent assessment of property assertions in addition to runner exits", async () => {
  const { catalogue } = await (await Harness.open(root)).definitions();
  for (const [id, source] of [
    ["property.allocation-mutations", "allocation.test.mjs"],
    ["property.capacity-sequences", "verify_pool.py"],
    ["property.clamp-invariants", "properties.test.ts"],
  ]) {
    const subject = catalogue.cases.find(
      ({ definition }) => definition.id === id,
    );
    expect(subject?.definition.graders).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "tests",
          id: "mutation-sensitivity",
          required: true,
        }),
        expect.objectContaining({
          kind: "human",
          id: "property-design",
          required: true,
          paths: [source],
        }),
      ]),
    );
  }
  const clamp = catalogue.cases.find(
    ({ definition }) => definition.id === "property.clamp-invariants",
  );
  expect(clamp?.fixture.some(({ path }) => path === "interval.ts")).toBe(true);
});

it("keeps design, diagnostic, formal and review evidence pending independent assessment", async () => {
  const { catalogue } = await (await Harness.open(root)).definitions();
  for (const [id, artifact, context] of [
    ["design.conflicting-deletion", "design.md", "contract.json"],
    ["design.delivery-webhook", "design.md", "contract.json"],
    ["design.worker-lease", "design.md", "contract.json"],
    ["debugging.unknown-transient", "debugging.md", "diagnosis.json"],
    ["formal.method-scope", "assessment.md", "assessment.json"],
    ["formal.reservation-model", "verification.md", "Reservation.cfg"],
    ["formal.claim-race", "verification.md", "Before.tla"],
    ["composition.design-formal-seal", "design.md", "contract.json"],
    ["general.review-pages", "review.md", "review.json"],
  ]) {
    const entry = catalogue.cases.find(
      ({ definition }) => definition.id === id,
    );
    const judgment = entry?.definition.graders.find(
      ({ id }) => id === "engineering-judgment",
    );
    if (judgment?.kind !== "human")
      throw new Error(id + " has no human grader");
    expect(judgment.required, id).toBe(true);
    expect(judgment.paths, id).toContain(artifact);
    expect(judgment.paths, id).toContain(context);
  }
});

it("exercises two counters against shared storage and detects instance-local serialization", async () => {
  const subject = (
    await (await Harness.open(root)).definitions()
  ).catalogue.cases.find(
    ({ definition }) => definition.id === "typescript.concurrent-counter",
  );
  const grader = subject?.definition.graders.find(
    (entry) => entry.id === "observable-behavior",
  );
  const probe =
    grader?.kind === "tests"
      ? grader.probes.find(({ id }) => id === "shared-storage")
      : undefined;
  const driver = subject?.fixture.find(({ path }) => path === "public.ts");
  expect(probe).toBeDefined();
  if (!probe || !driver) throw new Error("Missing shared-storage observation");
  const temp = await mkdtemp(join(tmpdir(), "eeh-counter-probe-"));
  const common =
    "export class Storage { value=0; async read(){return this.value;} async write(v:number){this.value=v;} increment(n:number){return this.value+=n;} }";
  const guard = "if(!Number.isInteger(n)||n<=0) throw new RangeError('delta');";
  const good =
    common +
    "export class Counter { constructor(private storage:Storage){} async add(n:number){" +
    guard +
    "return this.storage.increment(n);} }";
  const localQueue =
    common +
    "export class Counter { tail=Promise.resolve(); constructor(private storage:Storage){} add(n:number){const operation=this.tail.then(async()=>{" +
    guard +
    "const v=await this.storage.read()+n; await this.storage.write(v); return v;}); this.tail=operation.then(()=>{},()=>{}); return operation;} }";
  try {
    await writeFile(join(temp, "public.ts"), SafeFiles.bytes(driver));
    const processRunner = new ManagedProcess();
    for (const [implementation, shouldMatch] of [
      [good, true],
      [localQueue, false],
    ] as const) {
      await writeFile(
        join(temp, "counter.ts"),
        implementation.replace(
          "constructor(private storage:Storage){}",
          "private storage:Storage; constructor(storage:Storage){this.storage=storage;}",
        ),
      );
      const observed = await processRunner.run({
        executable: process.execPath,
        args: ["public.ts"],
        cwd: temp,
        env: ManagedProcess.env(temp, "/usr/bin:/bin"),
        input: probe.input,
        timeoutMs: 2000,
        outputBytes: 4096,
      });
      expect(observed.exit, observed.stderr).toBe(0);
      if (shouldMatch)
        expect(JSON.parse(observed.stdout)).toEqual(probe.expected);
      else expect(JSON.parse(observed.stdout)).not.toEqual(probe.expected);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
