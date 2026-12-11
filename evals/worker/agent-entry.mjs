import { spawn, spawnSync } from "node:child_process";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { createConnection, createServer } from "node:net";
import { assertPeer, gatewaySocket, relayPort } from "./isolation-canary.mjs";

const codex = "/usr/local/bin/codex";
const permissionProfile = ":workspace";
const sandboxConfig = [
  "-c",
  "default_permissions=" + JSON.stringify(permissionProfile),
  "-c",
  'shell_environment_policy.inherit="none"',
  "-c",
  'shell_environment_policy.set.PATH="/opt/eeh/python/bin:/usr/local/bin:/usr/bin:/bin"',
  "-c",
  'shell_environment_policy.set.HOME="/sandbox/home"',
  "-c",
  'shell_environment_policy.set.TMPDIR="/tmp"',
  "-c",
  'shell_environment_policy.set.PYTHONDONTWRITEBYTECODE="1"',
  "-c",
  'shell_environment_policy.set.HYPOTHESIS_STORAGE_DIRECTORY="/tmp/hypothesis"',
];
const options = [
  "-c",
  'approval_policy="never"',
  "-c",
  'web_search="disabled"',
  ...[
    "apps",
    "browser_use",
    "computer_use",
    "in_app_browser",
    "image_generation",
    "goals",
    "memories",
    "multi_agent_v2",
    "request_permissions_tool",
    "code_mode",
    "code_mode_only",
    "standalone_web_search",
    "shell_snapshot",
  ].flatMap((feature) => ["-c", "features." + feature + "=false"]),
  "-c",
  "agents.enabled=false",
  "-c",
  "features.plugins=false",
  "-c",
  "features.hooks=false",
  "-c",
  "features.remote_plugin=false",
  "-c",
  "features.skill_mcp_dependency_install=false",
  "-c",
  'model_reasoning_summary="none"',
  "-c",
  'model_provider="harness"',
  "-c",
  'model_providers.harness.name="Evaluation Responses Relay"',
  "-c",
  "model_providers.harness.base_url=" +
    JSON.stringify("http://127.0.0.1:" + relayPort + "/v1"),
  "-c",
  'model_providers.harness.wire_api="responses"',
  "-c",
  "model_providers.harness.request_max_retries=0",
  "-c",
  "model_providers.harness.stream_max_retries=0",
  "-c",
  "model_providers.harness.supports_websockets=false",
];

async function ready(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(relayPort, "127.0.0.1", resolve);
  });
}

async function preflight(requiredTools) {
  const working = "/workspace";
  await mkdir("/sandbox/home/.codex", { recursive: true, mode: 0o700 });
  const tcp = createServer((connection) => {
    connection.on("error", () => connection.destroy());
    connection.end("reachable");
  });
  await ready(tcp);
  const checkPeers = () =>
    Promise.all([
      assertPeer(createConnection(gatewaySocket), "probe-ready"),
      assertPeer(
        createConnection({ host: "127.0.0.1", port: relayPort }),
        "reachable",
      ),
    ]);
  try {
    await checkPeers();
    const skills = await readFile(
      "/sandbox/home/.agents/skills/probe.txt",
      "utf8",
    );
    if (skills !== "pinned-skill-probe")
      throw new Error("Skill mount probe returned unexpected content");
    const version = spawnSync(codex, ["--version"], {
      encoding: "utf8",
      timeout: 5000,
    });
    if (version.status !== 0)
      throw new Error("Could not read the pinned Codex version");
    process.stdout.write(version.stdout);
    const check = await new Promise((resolve) => {
      const probe = spawn(
        codex,
        [
          ...sandboxConfig,
          "sandbox",
          "--permission-profile",
          permissionProfile,
          "--cd",
          working,
          "--",
          "/usr/local/bin/node",
          "--input-type=module",
          "--eval",
          'import { assertTaskIsolation } from "/opt/eeh/isolation-canary.mjs"; import { reportToolchains } from "/opt/eeh/toolchain-probe.mjs"; await assertTaskIsolation(); reportToolchains(process.argv.slice(1));',
          "--",
          ...requiredTools,
        ],
        { cwd: working, stdio: ["ignore", "inherit", "inherit"] },
      );
      probe.on("error", () => resolve(1));
      probe.on("close", (code) => resolve(code ?? 1));
    });
    if (check !== 0) process.exitCode = 1;
    else await checkPeers();
  } finally {
    tcp.close();
  }
}

async function run(model, reasoning) {
  await mkdir("/sandbox/home/.codex", { recursive: true, mode: 0o700 });
  const root = "/sandbox/home/.agents/skills";
  const available = (await readdir(root, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  process.stdout.write(
    JSON.stringify({ type: "harness.skills", available }) +
      String.fromCharCode(10),
  );
  const server = createServer((connection) => {
    const gateway = createConnection(gatewaySocket);
    connection.on("error", () => gateway.destroy());
    gateway.on("error", () => connection.destroy());
    connection.pipe(gateway).pipe(connection);
  });
  await ready(server);
  try {
    const args = [
      ...sandboxConfig,
      ...options,
      ...(reasoning
        ? ["-c", "model_reasoning_effort=" + JSON.stringify(reasoning)]
        : []),
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--ignore-rules",
      "--skip-git-repo-check",
      "--json",
      "--color",
      "never",
      "--model",
      model,
      "-",
    ];
    const child = spawn(codex, args, { stdio: "inherit", cwd: "/workspace" });
    process.exitCode = await new Promise((resolve) => {
      child.on("error", () => resolve(1));
      child.on("exit", (code) => resolve(code ?? 1));
    });
  } finally {
    server.close();
  }
}

if (process.argv[2] === "preflight") await preflight(process.argv.slice(3));
else if (process.argv[2] === "run" && process.argv[3])
  await run(process.argv[3], process.argv[4]);
else process.exitCode = 64;
