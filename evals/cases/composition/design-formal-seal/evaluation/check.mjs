import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const oracle = String.raw`---- MODULE SealOracle ----
EXTENDS Seal
StartsAccepted == /\ state = "accepted" /\ count = 0
CompletionOracle == /\ count <= 1 /\ (state = "done" => count = 1)
ClaimStep == /\ state = "accepted" /\ state' = "in-progress"
             /\ count = 0 /\ count' = 0
CompleteStep == /\ state = "in-progress" /\ state' = "done"
                /\ count = 0 /\ count' = 1
CompletionProgression == [] [ClaimStep \/ CompleteStep]_<<state, count>>
TerminalUnreachable == state # "done"
====
`;
const settings = ["SPECIFICATION Spec", "CHECK_DEADLOCK FALSE"];
const working = mkdtempSync("/tmp/eeh-seal-");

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
  const result = run("specification", "SealOracle.tla", [
    ...settings,
    "INVARIANT CompletionOracle",
    "PROPERTIES StartsAccepted CompletionProgression",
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
  for (const property of ["TerminalUnreachable"]) {
    const result = run(property, "SealOracle.tla", [
      ...settings,
      "INVARIANT " + property,
    ]);
    if (
      result.status !== null &&
      result.status !== 0 &&
      (result.stdout ?? "").includes("Invariant " + property + " is violated.")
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
  copyFileSync("Seal.tla", join(working, "Seal.tla"));
  writeFileSync(join(working, "SealOracle.tla"), oracle);
  const status = checkSafety() || checkReachability();
  process.exitCode = status;
  if (status === 0) process.stdout.write("verified\n");
} finally {
  rmSync(working, { recursive: true, force: true });
}
