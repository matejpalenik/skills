import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";

export const relayPort = 19873;
export const gatewaySocket = "/transport/gateway.sock";

export function assertPeer(socket, expected) {
  return new Promise((resolve, reject) => {
    let response = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      response += chunk;
      if (!expected.startsWith(response))
        reject(new Error("Unexpected isolation canary response"));
    });
    socket.once("end", () => {
      if (response === expected) resolve();
      else reject(new Error("Incomplete isolation canary response"));
    });
    socket.once("error", reject);
    socket.setTimeout(3000, () => {
      reject(new Error("Isolation canary response timed out"));
    });
  }).finally(() => socket.destroy());
}

export function assertDenied(socket) {
  return new Promise((resolve, reject) => {
    socket.once("connect", () => {
      reject(new Error("Sandbox connected to the expected isolated endpoint"));
    });
    socket.once("error", (error) => {
      // The pinned Codex seccomp filter returns EPERM for forbidden sockets and connects.
      if (error.code === "EPERM") resolve();
      else reject(new Error("Unexpected isolation error: " + error.code));
    });
    socket.setTimeout(1000, () => {
      reject(new Error("Sandbox isolation probe timed out"));
    });
  }).finally(() => socket.destroy());
}

export async function assertTaskIsolation() {
  writeFileSync("writable", "yes");
  const skill = "/sandbox/home/.agents/skills/probe.txt";
  if (readFileSync(skill, "utf8") !== "pinned-skill-probe")
    throw new Error("Sandbox did not read the pinned skill canary");
  try {
    writeFileSync(skill, "changed");
    throw new Error("Sandbox wrote to the read-only skill canary");
  } catch (error) {
    if (!["EPERM", "EACCES", "EROFS"].includes(error.code)) throw error;
  }
  if (
    existsSync("/var/run/docker.sock") ||
    ["EVAL_CODEX_API_KEY", "EVAL_JUDGE_API_KEY", "EEH_HOST_ONLY_CANARY"].some(
      (name) => Object.hasOwn(process.env, name),
    )
  )
    throw new Error(
      "Sandbox can observe evaluator environment or runtime resources",
    );
  await Promise.all([
    assertDenied(createConnection({ host: "127.0.0.1", port: relayPort })),
    assertDenied(createConnection(gatewaySocket)),
  ]);
  process.stdout.write("ISOLATION_OK\n");
}
