import { lstat } from "node:fs/promises";
import { Socket } from "node:net";
import { expect, it, vi } from "vitest";
import { ManagedProcess } from "../../src/feature/execution/infrastructure/managed-process.js";
import type { ProcessResult } from "../../src/feature/execution/infrastructure/managed-process.js";
import { OciSandbox } from "../../src/feature/execution/infrastructure/oci-sandbox.js";
import { Configuration } from "../../src/feature/experiment/application/configuration.js";
import { runId } from "../../src/shared/identifiers.js";
import { assertDenied, assertPeer } from "../../worker/isolation-canary.mjs";

vi.mock("node:fs/promises", { spy: true });

function connection() {
  const socket = new Socket();
  const timer = vi.spyOn(socket, "setTimeout").mockReturnValue(socket);
  const destroy = vi.spyOn(socket, "destroy").mockReturnValue(socket);
  return { socket, timer, destroy };
}

it("accepts the pinned sandbox denial and rejects inconclusive failures", async () => {
  for (const [event, code, error] of [
    ["error", "EPERM", null],
    ["error", "ENOBUFS", /unexpected.*ENOBUFS/i],
    ["connect", undefined, /connected/i],
    ["timeout", undefined, /timed out/i],
  ] as const) {
    const { socket, timer, destroy } = connection();
    const check = assertDenied(socket);
    if (event === "timeout") {
      const callback = timer.mock.calls[0]?.[1];
      if (!callback) throw new Error("Missing timeout callback");
      callback();
    } else if (event === "connect") socket.emit("connect");
    else socket.emit("error", Object.assign(new Error("synthetic"), { code }));
    if (error) await expect(check).rejects.toThrow(error);
    else await expect(check).resolves.toBeUndefined();
    expect(destroy).toHaveBeenCalledOnce();
  }
});

it("matches the full positive canary and rejects incomplete responses", async () => {
  const expected = "peer-ready";
  for (const [chunks, accepted] of [
    [["peer", "-ready"], true],
    [["peer"], false],
  ] as const) {
    const { socket, destroy } = connection();
    const check = assertPeer(socket, expected);
    for (const chunk of chunks) socket.emit("data", chunk);
    socket.emit("end");
    if (accepted) await expect(check).resolves.toBeUndefined();
    else await expect(check).rejects.toThrow(/incomplete/i);
    expect(destroy).toHaveBeenCalledOnce();
  }
});

const profile = Configuration.profile(
  {},
  {},
  {
    agent: {
      sandbox: "oci",
      ociRuntime: "podman",
      image: "sha256:" + "a".repeat(64),
    },
  },
);

function completed(exit: number, stdout = ""): ProcessResult {
  return {
    status: "exited",
    exit,
    stdout,
    stderr: "",
    signal: null,
    durationMs: 1,
  };
}

it.each(["disappears", "is replaced"])(
  "does not confirm teardown when the Podman service socket %s",
  async (change) => {
    const platform = Object.getOwnPropertyDescriptor(process, "platform");
    if (!platform) throw new Error("Missing platform descriptor");
    const socketStat = await lstat("/tmp", { bigint: true });
    const replacement = await lstat("/tmp", { bigint: true });
    replacement.ino += 1n;
    vi.spyOn(socketStat, "isSocket").mockReturnValue(true);
    vi.spyOn(replacement, "isSocket").mockReturnValue(true);
    const inspectSocket = vi.mocked(lstat);
    let changed = false;
    inspectSocket.mockImplementation(() => {
      if (!changed) return Promise.resolve(socketStat);
      if (change === "is replaced") return Promise.resolve(replacement);
      return Promise.reject(new Error("Missing service socket"));
    });
    const uid = vi.spyOn(process, "getuid").mockReturnValue(1000);
    try {
      Object.defineProperty(process, "platform", {
        ...platform,
        value: "linux",
      });
      vi.stubEnv("XDG_RUNTIME_DIR", "/test-runtime");
      vi.stubEnv("XDG_DATA_HOME", "/alternative-store");
      const processRunner = new ManagedProcess();
      const run = vi
        .spyOn(processRunner, "run")
        .mockImplementation(({ args }) => {
          if (args.includes("run")) {
            changed = true;
            return Promise.resolve({ ...completed(137), status: "timeout" });
          }
          return Promise.resolve(
            completed(
              change === "disappears" && args.includes("--remote") ? 125 : 0,
            ),
          );
        });
      await expect(
        new OciSandbox(processRunner).run({
          profile,
          name: "eeh-podman-connection-test",
          workdir: "/workspace",
          mounts: [],
          command: ["/bin/true"],
          timeoutMs: 1000,
        }),
      ).rejects.toMatchObject({ code: "OCI_TEARDOWN_UNCONFIRMED" });
      expect(run.mock.calls.map(([{ args }]) => args[0])).toEqual(["--remote"]);
    } finally {
      inspectSocket.mockRestore();
      uid.mockRestore();
      vi.unstubAllEnvs();
      Object.defineProperty(process, "platform", platform);
    }
  },
);

it("requires the recorded Podman store before reconciling interrupted work", async () => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform");
  if (!platform) throw new Error("Missing platform descriptor");
  const inspectSocket = vi
    .mocked(lstat)
    .mockRejectedValue(new Error("No service socket"));
  const signal = AbortSignal.timeout(10000);
  try {
    Object.defineProperty(process, "platform", { ...platform, value: "linux" });
    vi.stubEnv("XDG_DATA_HOME", "/test-store");
    vi.stubEnv("XDG_RUNTIME_DIR", "/test-runtime");
    vi.stubEnv("EVAL_CODEX_API_KEY", "synthetic-agent-key");
    vi.stubEnv("EVAL_JUDGE_API_KEY", "synthetic-judge-key");
    vi.stubEnv("CONTAINER_HOST", "tcp://127.0.0.1:49152");
    const processRunner = new ManagedProcess();
    const run = vi
      .spyOn(processRunner, "run")
      .mockImplementation(({ args, env }) => {
        expect(args[0]).toBe("--remote=false");
        expect(env["XDG_DATA_HOME"]).toBe("/test-store");
        for (const secret of [
          "EVAL_CODEX_API_KEY",
          "EVAL_JUDGE_API_KEY",
          "CONTAINER_HOST",
        ])
          expect(env).not.toHaveProperty(secret);
        if (args.includes("info"))
          return Promise.resolve(
            completed(
              0,
              '[true,"/test-store/containers/storage","/test-runtime/containers"]\n',
            ),
          );
        if (args.includes("image"))
          return Promise.resolve(
            completed(0, "a".repeat(64) + " linux/arm64\n"),
          );
        return Promise.resolve(completed(0));
      });
    const { image, podmanStore } = await new OciSandbox(processRunner).inspect(
      profile,
      signal,
    );
    expect(image).toBe("a".repeat(64) + " linux/arm64");
    if (!podmanStore) throw new Error("Missing Podman store digest");
    expect(podmanStore).toMatch(/^[a-f0-9]{64}$/);
    const owner = runId.parse(crypto.randomUUID());
    for (const previous of [undefined, "b".repeat(64)]) {
      await expect(
        new OciSandbox(processRunner).reconcile(owner, profile, previous),
      ).rejects.toMatchObject({
        code: "OCI_TEARDOWN_UNCONFIRMED",
      });
    }
    expect(run.mock.calls.some(([{ args }]) => args.includes("ps"))).toBe(
      false,
    );
    await expect(
      new OciSandbox(processRunner).reconcile(owner, profile, podmanStore),
    ).resolves.toBeUndefined();
    expect(run.mock.lastCall?.[0].args).toContain(
      "label=io.engineering.evals.run=" + owner,
    );
  } finally {
    inspectSocket.mockRestore();
    vi.unstubAllEnvs();
    Object.defineProperty(process, "platform", platform);
  }
});
