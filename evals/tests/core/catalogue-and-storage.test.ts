import {
  mkdtemp,
  mkdir,
  writeFile,
  rm,
  symlink,
  link,
  readFile,
} from "node:fs/promises";
import { tmpdir, hostname } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { CanonicalJson } from "../../src/shared/canonical.js";
import { caseId, runId } from "../../src/shared/identifiers.js";
import { DatasetIndependence } from "../../src/feature/catalogue/domain/dataset-independence.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { SkillCatalogue } from "../../src/feature/catalogue/infrastructure/skill-catalogue.js";
import { RequirementCoverage } from "../../src/feature/catalogue/domain/coverage.js";
import { ArtifactStore } from "../../src/feature/evidence/infrastructure/artifact-store.js";
import { ExperimentPlan } from "../../src/feature/experiment/domain/experiment-plan.js";
import { planSchema } from "../../src/feature/experiment/domain/plan.schema.js";

const packagePath = new URL("../../", import.meta.url).pathname.replace(
  /\/$/,
  "",
);
const temp = async () => await mkdtemp(join(tmpdir(), "eeh-conformance-"));

it("quarantines a renamed fixture and task across development and validation", async () => {
  const harness = await Harness.open(packagePath);
  const { data } = await harness.plan({
    controlled: false,
    overrides: {},
    selection: { dataset: "offline" },
  });
  const source = data.cases[0]!;
  const candidate = {
    ...source,
    definition: {
      ...source.definition,
      id: caseId.parse("fixture.renamed"),
      family: "different-family",
    },
    task: "Perform the check below. " + source.task,
    fixture: source.fixture.map((file) => ({
      ...file,
      path: "renamed/" + file.path,
    })),
  };
  expect(() => DatasetIndependence.quarantine([source], [candidate])).toThrow(
    expect.objectContaining({ code: "VALIDATION_OVERLAP" }),
  );
  expect(() =>
    DatasetIndependence.quarantine(
      [source],
      [
        {
          ...candidate,
          task: "Review type-safe database migration boundaries.",
          fixture: [
            SafeFiles.file("brief.md", Buffer.from("Different fixture")),
          ],
        },
      ],
    ),
  ).not.toThrow();
});

it("preserves the original evaluation catalogue as new skills are discovered", async () => {
  const harness = await Harness.open(packagePath);
  const { skills, catalogue } = await harness.definitions();
  const originalScope = [
    "application-verification",
    "debugging",
    "formal-verification",
    "general-engineering-standards",
    "property-based-verification",
    "python-engineering-standards",
    "technical-design",
    "typescript-engineering-standards",
  ];
  expect(
    catalogue.datasets.map(({ definition }) => definition.category),
  ).toEqual(["development", "regression"]);
  for (const id of originalScope) {
    const skill = skills.find((entry) => entry.id === id);
    if (!skill) throw new Error("Missing required initial skill " + id);
    expect(
      catalogue.cases.filter(
        ({ definition }) =>
          definition.level === "individual-skill" &&
          definition.skills.includes(skill.id) &&
          !definition.tags.some((tag) => tag === "harness-integration"),
      ).length,
    ).toBeGreaterThanOrEqual(3);
  }
  expect(
    catalogue.cases
      .filter(
        ({ definition }) =>
          definition.level === "composition" ||
          definition.level === "end-to-end",
      )
      .map(({ definition }) => definition.id),
  ).toEqual(
    expect.arrayContaining([
      "composition.automatic-copy-edit",
      "composition.automatic-fulfillment",
      "composition.debugging-runtime-reset",
      "composition.design-formal-seal",
      "composition.typescript-rate-plan",
    ]),
  );
  await expect(harness.catalogue(packagePath)).rejects.toThrow(
    "outside the maintenance repository",
  );
});

it("discovers the actual manifest within a distribution wrapper and reports unevaluated skills", async () => {
  const root = await temp();
  try {
    const bundle = join(root, "skills", "product-bundle");
    const source = join(bundle, "engineering-observation");
    await mkdir(join(source, "assets"), { recursive: true });
    await mkdir(join(bundle, "examples"), { recursive: true });
    await writeFile(
      join(bundle, "examples", "sample.yaml"),
      "private_example: true\n",
    );
    await writeFile(
      join(source, "SKILL.md"),
      "---\nname: engineering-observation\ndescription: A controlled test fixture.\n---\n# Observation\n\n## Scope\n",
    );
    await writeFile(
      join(source, "assets", "template.yaml"),
      "schema_version: 1\n",
    );
    const discovered = await new SkillCatalogue(root, ["skills"]).discover();
    expect(
      discovered.map(({ id, manifest, files }) => ({
        id,
        manifest,
        files: files.map(({ path }) => path),
      })),
    ).toEqual([
      {
        id: "engineering-observation",
        manifest: "skills/product-bundle/engineering-observation/SKILL.md",
        files: ["SKILL.md", "assets/template.yaml"],
      },
    ]);
    expect(RequirementCoverage.report(discovered, [])).toMatchObject([
      { skill: "engineering-observation", status: "unevaluated", cases: [] },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("changes skill identity when a bundled reference changes and rejects duplicate manifests", async () => {
  const root = await temp();
  try {
    await mkdir(join(root, "skills", "first", "references"), {
      recursive: true,
    });
    const manifest =
      "---\nname: one\ndescription: A controlled test fixture.\n---\n# One\n\n## Scope\n";
    await writeFile(join(root, "skills/first/SKILL.md"), manifest);
    const reference = join(root, "skills/first/references/example.md");
    await writeFile(reference, "First\n");
    const catalogue = new SkillCatalogue(root, ["skills"]);
    const first = await catalogue.discover();
    await writeFile(reference, "Second\n");
    const second = await catalogue.discover();
    expect(second[0]?.digest).not.toBe(first[0]?.digest);
    expect(second[0]?.files.map((file) => file.path)).toEqual([
      "SKILL.md",
      "references/example.md",
    ]);
    await mkdir(join(root, "skills", "second"));
    await writeFile(join(root, "skills/second/SKILL.md"), manifest);
    await expect(catalogue.discover()).rejects.toThrow("unique skill names");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("restores only internally consistent, policy-valid plans", async () => {
  const harness = await Harness.open(packagePath);
  const request = {
    controlled: false,
    experiment: "offline-challenge",
    overrides: {},
    selection: {
      dataset: "offline",
      variants: ["baseline", "treatment"],
      repetitions: 2,
      seed: 32,
    },
  };
  const initial = await harness.plan(request);
  expect((await harness.plan(request)).data.digest).toBe(initial.data.digest);
  expect(initial.data.trials).toHaveLength(4);
  expect(Object.isFrozen(initial.data.trials[0])).toBe(true);
  await expect(
    harness.plan({
      ...request,
      selection: { dataset: "offline", case: "no-such-case" },
    }),
  ).rejects.toThrow("empty");
  const cloned = planSchema.parse(initial.data);
  cloned.profile.budget = { mode: "strict", unit: "tokens", limit: 1 };
  const { digest: previous, ...body } = cloned;
  expect(previous).toBe(initial.data.digest);
  expect(() =>
    ExperimentPlan.restore({ ...body, digest: CanonicalJson.digest(body) }),
  ).toThrow(/strict/i);
});

it("rejects links, escapes, ambiguous JSON and unmanaged storage", async () => {
  const root = await temp();
  try {
    await writeFile(join(root, "fixture.txt"), "a");
    await symlink("fixture.txt", join(root, "link.txt"));
    await expect(SafeFiles.capture(root, 1024)).rejects.toThrow(
      /unsupported filesystem entry/i,
    );
    await expect(SafeFiles.read(root, "link.txt", 1024)).rejects.toThrow(
      /symbolic/i,
    );
    expect(() =>
      SafeFiles.json(Buffer.from('{"id":"one","id":"two"}')),
    ).toThrow(/duplicate/i);
    await expect(ArtifactStore.open(root, true)).rejects.toThrow();
    expect(await readFile(join(root, "fixture.txt"), "utf8")).toBe("a");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("accepts atomically published content after a crash leaves its staging link and refuses overwrites", async () => {
  const root = await temp();
  try {
    const store = await ArtifactStore.open(join(root, "store"), true);
    const artifacts = await store.create(
      runId.parse(crypto.randomUUID()),
      1024,
    );
    await artifacts.write("record.json", { state: "finished" });
    await link(
      join(artifacts.path, "record.json"),
      join(artifacts.path, "staging.tmp"),
    );
    const schema = z.object({ state: z.string() });
    expect((await artifacts.read("record.json", schema)).value.state).toBe(
      "finished",
    );
    await expect(
      artifacts.write("record.json", { state: "new" }),
    ).rejects.toThrow();
    expect((await artifacts.read("record.json", schema)).value.state).toBe(
      "finished",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("claims once and verifies stale ownership before scheduling recovered work", async () => {
  const root = await temp();
  try {
    const artifacts = await (
      await ArtifactStore.open(join(root, "store"), true)
    ).create(runId.parse(crypto.randomUUID()), 4096);
    const release = await artifacts.claim(false);
    await expect(artifacts.claim(true)).rejects.toThrow(/ownership/i);
    await release();
    await artifacts.write("owner.json", {
      host: hostname(),
      pid: 2147483647,
      token: crypto.randomUUID(),
    });
    await expect(artifacts.claim(false)).rejects.toThrow(/ownership/i);
    await (
      await artifacts.claim(true)
    )();
    await artifacts.write("owner.json", {
      host: "different-host",
      pid: 2147483647,
      token: crypto.randomUUID(),
    });
    await expect(artifacts.claim(true)).rejects.toThrow(/ownership/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("lists around an interrupted run publication without accepting it as a valid run", async () => {
  const root = await temp();
  try {
    const store = await ArtifactStore.open(join(root, "store"), true);
    await store.create(runId.parse(crypto.randomUUID()), 4096);
    await expect(store.list()).resolves.toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("loads a separately controlled synthetic dataset only by explicit selection", async () => {
  const root = await temp();
  try {
    const harness = await Harness.open(packagePath);
    const { catalogue } = await harness.definitions();
    const publicCase = catalogue.cases.find(
      ({ definition }) => definition.id === "harness.arithmetic",
    );
    const publicDataset = catalogue.datasets.find(
      ({ definition }) => definition.id === "offline",
    );
    if (!publicCase || !publicDataset)
      throw new Error("Missing synthetic fixtures");
    await mkdir(join(root, "datasets"));
    await mkdir(join(root, "cases", "fixture", "fixture"), { recursive: true });
    await mkdir(join(root, "cases", "fixture", "evaluation"));
    const review = { status: "reviewed", reviewer: "fixture-reviewer" };
    await writeFile(
      join(root, "datasets/synthetic-test.json"),
      JSON.stringify({
        ...publicDataset.definition,
        id: "synthetic-test",
        category: "protected-holdout",
        cases: ["synthetic.private"],
        review: { ...review, admission: "Test-only controlled source" },
      }),
    );
    const item = join(root, "cases", "fixture");
    await writeFile(
      join(item, "case.json"),
      JSON.stringify({
        ...publicCase.definition,
        id: "synthetic.private",
        family: "synthetic-private-canary",
        datasets: ["synthetic-test"],
        review: { ...review, note: "Synthetic policy conformance only" },
      }),
    );
    await writeFile(
      join(item, "task.md"),
      "Use this synthetic controlled arithmetic case, then record the sum.",
    );
    await writeFile(join(item, "fixture/numbers.txt"), "10 + 32");
    for (const resource of publicCase.privateFiles) {
      await writeFile(join(item, resource.path), SafeFiles.bytes(resource));
    }
    const selected = (await harness.catalogue(root)).catalogue;
    expect(selected.cases.map(({ definition }) => definition.id)).toEqual([
      "synthetic.private",
    ]);
    expect(
      catalogue.cases.some(
        ({ definition }) => definition.id === "synthetic.private",
      ),
    ).toBe(false);
    await expect(
      harness.plan({
        holdout: root,
        controlled: false,
        overrides: {},
        selection: {},
      }),
    ).rejects.toThrow(/select the protected dataset explicitly/i);
    await expect(
      harness.plan({
        holdout: root,
        controlled: false,
        overrides: {},
        selection: { dataset: "synthetic-test" },
      }),
    ).rejects.toThrow(/protected execution/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
