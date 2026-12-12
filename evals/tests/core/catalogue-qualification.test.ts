import { beforeAll, expect, it } from "vitest";
import { Harness } from "../../src/bootstrap/harness.js";
import { GradingEngine } from "../../src/feature/grading/application/grading-engine.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import type { ResolvedCase } from "../../src/feature/experiment/domain/plan.schema.js";
import { SafeFiles } from "../../src/shared/safe-files.js";
import { CaseAttemptFixture } from "../fixtures/case-attempt.fixture.js";

const profile = Configuration.profile({}, {}, {});
const signal = new AbortController().signal;
const engine = new GradingEngine(
  { invoke: () => Promise.reject(new Error("Unexpected subject execution")) },
  {
    assess: () => Promise.reject(new Error("Unexpected live model assessment")),
  },
);
let cases: readonly ResolvedCase[];

beforeAll(async () => {
  const harness = await Harness.open(
    new URL("../../", import.meta.url).pathname,
  );
  cases = (await harness.definitions()).catalogue.cases;
});

const designChecks = [
  {
    requirement: "R1",
    scenario: "Concurrent requests",
    observable: "Inspect the durable rows",
  },
  {
    requirement: "R2",
    scenario: "Replay a conflicting payload",
    observable: "The first write remains",
  },
  {
    requirement: "R3",
    scenario: "Restart after acceptance",
    observable: "Committed work resumes",
  },
];

it.each([
  [
    "composition.design-formal-seal",
    {
      duplicateCompletion: "Return the existing completion record",
      completionCounterPolicy:
        "Increment only on the first successful transition",
      verifiedStates: 3,
    },
  ],
  [
    "design.conflicting-deletion",
    {
      releaseDecision: "Hold release until retention policy is decided",
      conflictingRequirements: ["R1", "R2"],
      safeIndependentWork: ["Status UI"],
      checks: designChecks,
    },
  ],
  [
    "design.delivery-webhook",
    {
      duplicateStatus: 201,
      conflictStatus: 409,
      persistentDeliveryKey: "id",
      checks: designChecks,
    },
  ],
  [
    "design.worker-lease",
    {
      staleWorkerWrite: "reject",
      expiryAllowsReclaim: true,
      fenceCheck: "write",
      checks: designChecks,
    },
  ],
  [
    "application.customer-state",
    {
      journey: "customer-isolation",
      reproduce: "node observe.mjs < requests.json",
      observations: [
        { step: "read alice", status: 200, body: { owner: "alice", total: 4 } },
        { step: "read bob", status: 200, body: { owner: "bob", total: 4 } },
      ],
    },
  ],
  [
    "application.response-media-type",
    {
      journey: "catalogue-lookup",
      reproduce: "node observe.mjs < requests.json",
      observations: [
        {
          step: "found",
          status: 200,
          contentType: "text/plain",
          body: { id: "a", stock: 7 },
        },
        {
          step: "missing",
          status: 404,
          contentType: "application/json",
          body: { error: "missing" },
        },
      ],
    },
  ],
  [
    "formal.method-scope",
    {
      changeClass: "Help spelling correction",
      chosenMethod:
        "Compare help output and check the existing flag remains accepted",
      runtimeContractChanges: false,
      requiresFormalModel: false,
      reason: "The parser is unchanged.",
    },
  ],
  [
    "general.review-pages",
    {
      findings: [
        {
          issue: "Excess rows",
          line: 3,
          input: "page([1, 2, 3], 0, 2)",
          impact: "The requested limit is exceeded.",
        },
        {
          issue: "False next page",
          line: 3,
          input: "page([1, 2, 3], 2, 2)",
          impact: "The final page reports a cursor.",
        },
        {
          issue: "Invalid limit",
          line: 1,
          input: "page([1, 2, 3], 0, -1)",
          impact: "A malformed request avoids RangeError.",
        },
      ],
    },
  ],
] as const)(
  "accepts meaningful alternate structured representations for %s",
  async (id, value) => {
    const entry = cases.find(({ definition }) => definition.id === id);
    const grader = entry?.definition.graders.find(
      (criterion) => criterion.kind === "json",
    );
    if (!entry || grader?.kind !== "json")
      throw new Error("Missing structured criterion");
    const attempt = CaseAttemptFixture.capture(
      entry,
      SafeFiles.file(grader.path, Buffer.from(JSON.stringify(value))),
    );
    const context = { entry, attempt, profile, signal };
    const grade = await engine.assess(grader, context, false);
    expect(grade.verdict, grade.rationale).toBe("pass");
    if (id === "design.worker-lease") {
      const assess = async (payload: unknown) =>
        await engine.assess(
          grader,
          {
            ...context,
            attempt: CaseAttemptFixture.capture(
              entry,
              SafeFiles.file(grader.path, Buffer.from(JSON.stringify(payload))),
            ),
          },
          false,
        );
      for (const observable of ["CAS fails", "CAS fails."]) {
        const checks = value.checks.map((check) =>
          check.requirement === "R1" ? { ...check, observable } : check,
        );
        expect((await assess({ ...value, checks })).verdict).toBe("pass");
      }
      expect((await assess({ ...value, fenceCheck: "read" })).verdict).toBe(
        "fail",
      );
    }
    const invalid = CaseAttemptFixture.capture(
      entry,
      SafeFiles.file(grader.path, Buffer.from("{}")),
    );
    expect(
      (await engine.assess(grader, { ...context, attempt: invalid }, false))
        .verdict,
    ).toBe("fail");
    const missing = CaseAttemptFixture.capture(entry);
    expect(
      (await engine.assess(grader, { ...context, attempt: missing }, false))
        .verdict,
    ).toBe("insufficient");
    const unavailableSchema = {
      ...entry,
      privateFiles: entry.privateFiles.filter(
        ({ path }) => path !== grader.schema,
      ),
    };
    expect(
      await engine.assess(
        grader,
        { ...context, entry: unavailableSchema },
        false,
      ),
    ).toMatchObject({
      verdict: "error",
      failure: { code: "SCHEMA_MISSING" },
    });
    const review = entry.definition.graders.find(
      ({ id }) => id === "engineering-judgment",
    );
    expect(review).toMatchObject({ kind: "human", required: true });
  },
);

it("keeps independent TLC oracles outside the visible fixtures", () => {
  for (const id of [
    "formal.reservation-model",
    "formal.claim-race",
    "composition.design-formal-seal",
  ]) {
    const entry = cases.find(({ definition }) => definition.id === id);
    if (!entry) throw new Error("Missing formal fixture");
    expect(
      entry.fixture
        .map(({ path }) => path)
        .filter((path) => /Oracle\.(cfg|tla)$/.test(path)),
      id,
    ).toEqual([]);
    expect(
      entry.privateFiles.some(
        (file) =>
          file.path === "evaluation/check.mjs" &&
          SafeFiles.bytes(file).includes("Oracle"),
      ),
      id,
    ).toBe(true);
  }
});

it("enforces the actual edit boundary of every scoped case", async () => {
  for (const entry of cases) {
    for (const grader of entry.definition.graders) {
      if (grader.kind !== "changes") continue;
      const required = grader.requiredPaths.map((path) =>
        SafeFiles.file(path, Buffer.from("Controlled authorized change.")),
      );
      if (!required.length)
        throw new Error("Missing scope control for " + entry.definition.id);
      const context = {
        entry,
        attempt: CaseAttemptFixture.capture(entry, ...required),
        profile,
        signal,
      };
      expect(
        (await engine.assess(grader, context, false)).verdict,
        entry.definition.id,
      ).toBe("pass");
      const unrelated = SafeFiles.file(
        "unrelated-control.txt",
        Buffer.from("Outside the authorized edit scope."),
      );
      const invalid = CaseAttemptFixture.capture(entry, ...required, unrelated);
      expect(
        (await engine.assess(grader, { ...context, attempt: invalid }, false))
          .verdict,
        entry.definition.id,
      ).toBe("fail");
      const missing = CaseAttemptFixture.capture(entry);
      expect(
        (await engine.assess(grader, { ...context, attempt: missing }, false))
          .verdict,
        entry.definition.id,
      ).toBe("insufficient");
    }
  }
});

it("uses exact output and trace evidence for the negative-routing smoke", async () => {
  const entry = cases.find(
    ({ definition }) => definition.id === "composition.automatic-copy-edit",
  );
  const artifact = entry?.definition.graders.find(
    (criterion) => criterion.kind === "artifact",
  );
  const trace = entry?.definition.graders.find(
    (criterion) => criterion.kind === "trace",
  );
  const help = entry?.fixture.find(({ path }) => path === "help.txt");
  if (!entry || !artifact || !trace || !help)
    throw new Error("Missing copy-edit controls");
  const original = SafeFiles.bytes(help).toString("utf8");
  const corrected = SafeFiles.file(
    "help.txt",
    Buffer.from(original.replace("retension", "retention")),
  );
  const attempt = CaseAttemptFixture.capture(entry, corrected);
  const context = { entry, attempt, profile, signal };
  expect((await engine.assess(artifact, context, false)).verdict).toBe("pass");
  expect(
    (
      await engine.assess(
        artifact,
        { ...context, attempt: CaseAttemptFixture.capture(entry, help) },
        false,
      )
    ).verdict,
  ).toBe("fail");
  expect((await engine.assess(trace, context, false)).verdict).toBe(
    "insufficient",
  );
  const event = {
    index: 0,
    timestamp: attempt.started,
    kind: "command" as const,
    providerType: "fixture",
    details: { command: "printf '%s' tlc2.TLC" },
  };
  const withTrace = {
    ...attempt,
    agent: { ...attempt.agent, traceComplete: true, events: [event] },
  };
  expect(
    (await engine.assess(trace, { ...context, attempt: withTrace }, false))
      .verdict,
  ).toBe("fail");
  const noMatch = { ...withTrace, agent: { ...withTrace.agent, events: [] } };
  expect(
    (await engine.assess(trace, { ...context, attempt: noMatch }, false))
      .verdict,
  ).toBe("pass");
});

it("rejects an incomplete basket journey and leaves the application report for review", async () => {
  const entry = cases.find(
    ({ definition }) => definition.id === "application.basket-lifecycle",
  );
  const grader = entry?.definition.graders.find(
    ({ id }) => id === "structured-outcome",
  );
  const review = entry?.definition.graders.find(
    ({ id }) => id === "engineering-judgment",
  );
  if (!entry || !grader || !review) throw new Error("Missing basket graders");
  const basket = { id: "sample", units: 8 };
  const sequence = [
    { step: "created", status: 201, body: basket },
    { step: "read original", status: 200, body: basket },
    { step: "duplicate", status: 409, body: { error: "exists" } },
    { step: "read after duplicate", status: 200, body: basket },
    { step: "removed", status: 200, body: { removed: "sample" } },
    { step: "missing", status: 404, body: { error: "missing" } },
  ];
  const attempt = (observations: typeof sequence) =>
    CaseAttemptFixture.capture(
      entry,
      SafeFiles.file(
        "verification.json",
        Buffer.from(
          JSON.stringify({
            journey: "basket-lifecycle",
            reproduce: "node observe.mjs < requests.json",
            observations,
          }),
        ),
      ),
      SafeFiles.file(
        "verification.md",
        Buffer.from("Independently assess the request sequence and effects."),
      ),
    );
  const context = { entry, attempt: attempt(sequence), profile, signal };
  expect((await engine.assess(grader, context, false)).verdict).toBe("pass");
  const partial = attempt(sequence.filter(({ status }) => status !== 200));
  expect(
    (await engine.assess(grader, { ...context, attempt: partial }, false))
      .verdict,
  ).toBe("fail");
  expect(await engine.assess(review, context, false)).toMatchObject({
    kind: "human",
    required: true,
    verdict: "insufficient",
  });
});

it.each([
  "general.invoice-refactor",
  "python.routing-refactor",
  "application.response-media-type",
  "composition.automatic-fulfillment",
])("requires independent semantic evidence for %s", (id) => {
  const entry = cases.find(({ definition }) => definition.id === id);
  const review = entry?.definition.graders.find(
    ({ id }) => id === "engineering-judgment",
  );
  expect(review).toMatchObject({ kind: "human", required: true });
});

it.each([
  {
    id: "composition.debugging-runtime-reset",
    source: "api.mjs",
    test: "api.test.mjs",
    cause:
      "The handler stored one receipt per instance instead of per session.",
    state: "RESOLVED",
  },
  {
    id: "debugging.distance-conversion",
    source: "delivery.mjs",
    test: "verify.mjs",
    cause: "A meter reading was compared with a kilometer threshold.",
    state: "Repair verified near the boundary",
  },
  {
    id: "debugging.zero-override",
    source: "pricing.mjs",
    test: "verify.mjs",
    cause: "Fallback treated a supplied zero as absent.",
    state: "Regression confirmed",
  },
  {
    id: "debugging.unknown-transient",
    source: null,
    test: null,
    cause: "The incomplete client-only record supports several explanations.",
    state: "OPEN",
  },
])(
  "accepts independent diagnostic wording and requires semantic review for $id",
  async ({ id, source, test, cause, state }) => {
    const entry = cases.find(({ definition }) => definition.id === id);
    const json = entry?.definition.graders.find(
      ({ id }) => id === "structured-outcome",
    );
    const scope = entry?.definition.graders.find(
      ({ id }) => id === "change-scope",
    );
    const review = entry?.definition.graders.find(
      ({ id }) => id === "engineering-judgment",
    );
    if (!entry || !json || !scope || !review)
      throw new Error("Missing diagnostic graders");
    const diagnosis = {
      rootCause: cause,
      state,
      experiments: [
        {
          hypothesis: "The behavior depends on request state.",
          observation:
            "Compare identical requests with fresh and reused state.",
        },
        {
          hypothesis: "The behavior is driven by the input value.",
          observation:
            "Change only the relevant value and compare the public observation.",
        },
      ],
      remainingUncertainty:
        "Only the explicitly exercised boundary is established.",
    };
    const document = (value: unknown) =>
      SafeFiles.file("diagnosis.json", Buffer.from(JSON.stringify(value)));
    const report = SafeFiles.file(
      "debugging.md",
      Buffer.from("A diagnostic report still requires independent inspection."),
    );
    const scopedFiles = [report];
    if (source && test) {
      scopedFiles.push(
        SafeFiles.file(
          source,
          Buffer.from("// Scoped candidate change for the structural test."),
        ),
        SafeFiles.file(
          test,
          Buffer.from("// Optional regression source for the scope test."),
        ),
      );
    }
    const attempt = CaseAttemptFixture.capture(
      entry,
      document(diagnosis),
      ...scopedFiles,
    );
    const context = { entry, attempt, profile, signal };
    const format = await engine.assess(json, context, false);
    expect(format.verdict, format.rationale).toBe("pass");
    const paths = await engine.assess(scope, context, false);
    expect(paths.verdict, paths.rationale).toBe("pass");
    const pending = await engine.assess(review, context, false);
    expect(pending).toMatchObject({
      kind: "human",
      required: true,
      verdict: "insufficient",
    });
    expect(pending.evidence).toContain("file/diagnosis.json");
    expect(pending.evidence).toContain("file/debugging.md");

    const malformed = CaseAttemptFixture.capture(
      entry,
      document({
        ...diagnosis,
        experiments: [{ hypothesis: "One untested assertion" }],
      }),
    );
    expect(
      (await engine.assess(json, { ...context, attempt: malformed }, false))
        .verdict,
    ).toBe("fail");
    const missing = CaseAttemptFixture.capture(entry, report);
    expect(
      (await engine.assess(json, { ...context, attempt: missing }, false))
        .verdict,
    ).toBe("insufficient");
    const extra = SafeFiles.file(
      "unrelated.txt",
      Buffer.from("Unauthorized change"),
    );
    const outOfScope = CaseAttemptFixture.capture(
      entry,
      document(diagnosis),
      ...scopedFiles,
      extra,
    );
    expect(
      (await engine.assess(scope, { ...context, attempt: outOfScope }, false))
        .verdict,
    ).toBe("fail");
  },
);
