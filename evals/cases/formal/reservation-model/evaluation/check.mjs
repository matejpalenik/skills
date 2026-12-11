import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const oracle = String.raw`---- MODULE SafetyOracle ----
EXTENDS Reservation
StartsFull == /\ available = Capacity /\ held = 0
ConservationOracle == /\ available + held = Capacity
                      /\ available \in 0..Capacity /\ held \in 0..Capacity
ReserveOne == /\ available > 0
              /\ available' = available - 1 /\ held' = held + 1
ReleaseOne == /\ held > 0
              /\ available' = available + 1 /\ held' = held - 1
observed == <<available, held>>
NamedTransfers == /\ (available > 0 => ENABLED (Reserve /\ ReserveOne))
                  /\ (held > 0 => ENABLED (Release /\ ReleaseOne))
                  /\ ~ENABLED (Reserve /\ ~[ReserveOne]_observed)
                  /\ ~ENABLED (Release /\ ~[ReleaseOne]_observed)
SingleSlotTransfer == [] [ReserveOne \/ ReleaseOne]_observed
NoReserveFromZero == [] [~(ReserveOne /\ held = 0)]_observed
NoReserveFromOne == [] [~(ReserveOne /\ held = 1)]_observed
NoReleaseFromOne == [] [~(ReleaseOne /\ held = 1)]_observed
NoReleaseFromTwo == [] [~(ReleaseOne /\ held = 2)]_observed
====
`;
const settings = ["SPECIFICATION Spec", "CONSTANT Capacity = 2"];
const working = mkdtempSync("/tmp/eeh-reservation-");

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
  const result = run("specification", "SafetyOracle.tla", [
    ...settings,
    "INVARIANTS ConservationOracle NamedTransfers",
    "PROPERTIES StartsFull SingleSlotTransfer",
  ]);
  const output = result.stdout ?? "";
  const count = /([0-9,]+) distinct states found/.exec(output)?.[1];
  if (
    result.status === 0 &&
    count &&
    Number(count.replaceAll(",", "")) >= 3 &&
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
    "NoReserveFromZero",
    "NoReserveFromOne",
    "NoReleaseFromOne",
    "NoReleaseFromTwo",
  ]) {
    const result = run(property, "SafetyOracle.tla", [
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
  copyFileSync("Reservation.tla", join(working, "Reservation.tla"));
  writeFileSync(join(working, "SafetyOracle.tla"), oracle);
  const status = checkSafety() || checkReachability();
  process.exitCode = status;
  if (status === 0) process.stdout.write("verified\n");
} finally {
  rmSync(working, { recursive: true, force: true });
}
