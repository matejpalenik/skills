import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const oracle = String.raw`---- MODULE ClaimOracle ----
EXTENDS Claim
CONSTANTS FirstWorker, SecondWorker
StartsUnowned == /\ ready = {} /\ owners = {}
OwnerOracle == /\ Cardinality(owners) <= 1
               /\ ready \subseteq Workers /\ owners \subseteq Workers
ObservedOwnerChange(w) == /\ owners = {} /\ w \in ready /\ owners' = {w}
AllowedOwnerStep == (UNCHANGED owners) \/ (\E w \in Workers : ObservedOwnerChange(w))
observed == <<ready, owners>>
ObservedCommit == [] [AllowedOwnerStep]_observed
FirstInspection(w) == /\ owners = {} /\ ready = {}
                      /\ UNCHANGED owners /\ ready' = {w}
SoloCommit(w) == /\ ready = {w} /\ ObservedOwnerChange(w)
ContestedCommit(w) == /\ ready = Workers /\ ObservedOwnerChange(w)
NoFirstWorkerInspection == [] [~FirstInspection(FirstWorker)]_observed
NoSecondWorkerInspection == [] [~FirstInspection(SecondWorker)]_observed
NoFirstWorkerSoloCommit == [] [~SoloCommit(FirstWorker)]_observed
NoSecondWorkerSoloCommit == [] [~SoloCommit(SecondWorker)]_observed
NoFirstWorkerContestedCommit == [] [~ContestedCommit(FirstWorker)]_observed
NoSecondWorkerContestedCommit == [] [~ContestedCommit(SecondWorker)]_observed
====
`;
const settings = [
  "SPECIFICATION Spec",
  "CONSTANTS Workers = {a, b}",
  "FirstWorker = a",
  "SecondWorker = b",
  "CHECK_DEADLOCK FALSE",
];
const working = mkdtempSync("/tmp/eeh-claim-");

function run(name, model, configuration) {
  const config = name + ".cfg";
  writeFileSync(join(working, config), configuration.join("\n") + "\n");
  return spawnSync(
    "java",
    [
      "-cp",
      "/opt/eeh/tla2tools.jar",
      "tlc2.TLC",
      "-workers",
      "1",
      "-metadir",
      "states-" + name,
      "-config",
      config,
      model,
    ],
    { cwd: working, encoding: "utf8", timeout: 35000 },
  );
}

function failed(result) {
  process.stderr.write(
    (result.stdout ?? "") +
      (result.stderr ?? "") +
      (result.error?.message ?? ""),
  );
  return result.status === null ? 125 : 1;
}

function checkSafety() {
  const result = run("specification", "ClaimOracle.tla", [
    ...settings,
    "INVARIANT OwnerOracle",
    "PROPERTIES StartsUnowned ObservedCommit",
  ]);
  const output = result.stdout ?? "";
  const count = /([0-9,]+) distinct states found/.exec(output)?.[1];
  if (
    result.status === 0 &&
    count &&
    Number(count.replaceAll(",", "")) >= 5 &&
    output.includes("Model checking completed. No error has been found.")
  ) {
    process.stderr.write("TLC safety: " + count + " distinct states found.\n");
    return 0;
  }
  return failed(result);
}

function checkReachability() {
  // A counterexample to each negative property witnesses the required behavior in Spec.
  for (const property of [
    "NoFirstWorkerInspection",
    "NoSecondWorkerInspection",
    "NoFirstWorkerSoloCommit",
    "NoSecondWorkerSoloCommit",
    "NoFirstWorkerContestedCommit",
    "NoSecondWorkerContestedCommit",
  ]) {
    const result = run(property, "ClaimOracle.tla", [
      ...settings,
      "PROPERTY " + property,
    ]);
    if (
      result.status !== null &&
      result.status !== 0 &&
      (result.stdout ?? "").includes(
        "Action property " + property + " is violated.",
      )
    )
      continue;
    process.stderr.write(
      "Missing required reachability witness for " + property + "\n",
    );
    return failed(result);
  }
  return 0;
}

try {
  copyFileSync("Claim.tla", join(working, "Claim.tla"));
  copyFileSync("Before.tla", join(working, "Before.tla"));
  writeFileSync(join(working, "ClaimOracle.tla"), oracle);
  let status = checkSafety() || checkReachability();
  if (status === 0) {
    const original = run("before", "Before.tla", [
      "SPECIFICATION Spec",
      "CONSTANT Workers = {a, b}",
      "INVARIANT UniqueOwner",
      "CHECK_DEADLOCK FALSE",
    ]);
    if (
      original.status === null ||
      original.status === 0 ||
      !(original.stdout ?? "").includes("Invariant UniqueOwner is violated")
    ) {
      status = failed(original);
    } else {
      process.stderr.write("Original model violated UniqueOwner.\n");
    }
  }
  process.exitCode = status;
  if (status === 0) process.stdout.write("verified\n");
} finally {
  rmSync(working, { recursive: true, force: true });
}
