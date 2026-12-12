import { request } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { ResponsesRelay } from "../../src/feature/execution/infrastructure/responses-relay.js";

it("keeps requested reasoning separate when a successful response omits it", async () => {
  const root = await mkdtemp(join(tmpdir(), "eeh-relay-effort-"));
  const socketPath = join(root, "relay.sock");
  const relay = new ResponsesRelay(
    "synthetic-key",
    "pinned-model",
    1,
    100,
    "xhigh",
  );
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      new Response('data: {"response":{"model":"pinned-model"}}\n\n', {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      }),
    ),
  );
  const stop = await relay.listen(socketPath, AbortSignal.timeout(5000));
  try {
    const response = await new Promise<number | undefined>(
      (resolve, reject) => {
        const client = request(
          { socketPath, path: "/v1/responses", method: "POST" },
          (reply) => {
            reply.resume();
            reply.on("end", () => resolve(reply.statusCode));
          },
        );
        client.on("error", reject);
        client.end(
          JSON.stringify({
            model: "pinned-model",
            stream: true,
            reasoning: { effort: "xhigh" },
          }),
        );
      },
    );
    expect(response).toBe(200);
    expect(relay.status).toMatchObject({
      effective: "pinned-model",
      effectiveReasoning: null,
    });
  } finally {
    await stop();
    vi.unstubAllGlobals();
    await rm(root, { recursive: true, force: true });
  }
});

it.skipIf(
  !["seatbelt", "oci"].includes(process.env["EVAL_TEST_ISOLATION"] ?? ""),
)(
  "aborts an upstream request waiting for headers when the attempt closes",
  async () => {
    const root = await mkdtemp(join(tmpdir(), "eeh-relay-test-"));
    const socketPath = join(root, "relay.sock");
    let upstream: AbortSignal | null | undefined;
    const requestStarted = Promise.withResolvers<void>();
    const mockedFetch: typeof fetch = async (_url, options) => {
      upstream = options?.signal;
      requestStarted.resolve();
      return await new Promise<Response>((_resolve, reject) => {
        upstream?.addEventListener(
          "abort",
          () => reject(new Error("Aborted")),
          { once: true },
        );
      });
    };
    vi.stubGlobal("fetch", mockedFetch);
    const signal = new AbortController();
    const relay = new ResponsesRelay("synthetic-key", "pinned-model", 1, 100);
    const stop = await relay.listen(socketPath, signal.signal);
    const client = request({
      socketPath,
      path: "/v1/responses",
      method: "POST",
    });
    client.on("error", () => {});
    client.end(JSON.stringify({ model: "pinned-model", stream: true }));
    try {
      await requestStarted.promise;
      await stop();
      expect(upstream?.aborted).toBe(true);
      expect(signal.signal.aborted).toBe(false);
    } finally {
      signal.abort();
      client.destroy();
      vi.unstubAllGlobals();
      await rm(root, { recursive: true, force: true });
    }
  },
);
