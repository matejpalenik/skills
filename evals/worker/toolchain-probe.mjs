import { spawnSync } from "node:child_process";
import { stripVTControlCharacters } from "node:util";

const checks = {
  node: { command: ["node", "--version"], exit: 0 },
  python3: { command: ["python3", "--version"], exit: 0 },
  tsc: { command: ["tsc", "--version"], exit: 0 },
  tla: {
    command: ["java", "-cp", "/opt/eeh/tla2tools.jar", "tlc2.TLC", "-help"],
    exit: 1,
    marker: "TLC - provides model checking",
  },
  "fast-check": {
    command: ["node", "-p", 'require("fast-check/package.json").version'],
    exit: 0,
  },
  hypothesis: {
    command: [
      "python3",
      "-c",
      "import hypothesis; print(hypothesis.__version__)",
    ],
    exit: 0,
  },
};

export function reportToolchains(required) {
  if (
    new Set(required).size !== required.length ||
    required.some((name) => !Object.hasOwn(checks, name))
  ) {
    throw new Error("Unrecognized or duplicate toolchain in worker preflight");
  }
  const tools = {};
  for (const name of required) {
    const {
      command: [executable, ...args],
      exit,
      marker,
    } = checks[name];
    const result = spawnSync(executable, args, {
      encoding: "utf8",
      timeout: 3000,
      killSignal: "SIGKILL",
      maxBuffer: 65536,
    });
    const lines = stripVTControlCharacters(result.stdout ?? "")
      .trim()
      .split(/\r?\n/);
    const version =
      marker === undefined
        ? lines[0]
        : lines.find((line) => line.includes(marker))?.trim();
    tools[name] =
      !result.error && result.status === exit && version
        ? version.slice(0, 140)
        : null;
  }
  process.stdout.write(JSON.stringify({ schemaVersion: 1, tools }) + "\n");
}

if (import.meta.main) reportToolchains(process.argv.slice(2));
