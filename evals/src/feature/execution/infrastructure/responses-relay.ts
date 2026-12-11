import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import { EvaluationFault } from "../../../shared/fault.js";

const responseBody = z.looseObject({
  model: z.string(),
  stream: z.literal(true),
  reasoning: z.looseObject({ effort: z.string().nullish() }).nullish(),
  tools: z
    .array(z.looseObject({ type: z.enum(["function", "custom"]) }))
    .optional(),
});
const responseEvent = z.object({
  response: z
    .object({
      model: z.string(),
      reasoning: z.object({ effort: z.string().nullish() }).nullish(),
    })
    .optional(),
});

export class ResponsesRelay {
  readonly #key: string;
  readonly #model: string;
  readonly #maximumCalls: number;
  readonly #maxOutput: number;
  readonly #reasoning: string | null;
  readonly #models = new Set<string>();
  readonly #efforts = new Set<string>();
  #lastStatus: number | null = null;
  #exhausted = false;
  #calls = 0;
  #active = false;

  public constructor(
    key: string,
    model: string,
    maximumCalls: number,
    maxOutput: number,
    reasoning: string | null = null,
  ) {
    this.#key = key;
    this.#model = model;
    this.#maximumCalls = maximumCalls;
    this.#maxOutput = maxOutput;
    this.#reasoning = reasoning;
  }

  public get status(): {
    readonly effective: string | null;
    readonly effectiveReasoning: string | null;
    readonly lastStatus: number | null;
    readonly calls: number;
    readonly exhausted: boolean;
  } {
    return {
      effective:
        this.#models.size === 1 ? ([...this.#models][0] ?? null) : null,
      effectiveReasoning:
        this.#efforts.size === 1 ? ([...this.#efforts][0] ?? null) : null,
      lastStatus: this.#lastStatus,
      calls: this.#calls,
      exhausted: this.#exhausted,
    };
  }

  public async listen(
    path: string,
    signal: AbortSignal,
  ): Promise<() => Promise<void>> {
    const lifetime = new AbortController();
    const active = new Set<Promise<void>>();
    const server = createServer(
      { headersTimeout: 5000, requestTimeout: 15000, maxHeaderSize: 16384 },
      (req, res) => {
        const peer = new AbortController();
        const disconnected = () => {
          if (!res.writableFinished) peer.abort();
        };
        res.once("close", disconnected);
        const requestSignal = AbortSignal.any([
          signal,
          lifetime.signal,
          peer.signal,
        ]);
        const handled = this.#request(req, res, requestSignal)
          .catch(() => {
            if (!res.headersSent) {
              this.#lastStatus = requestSignal.aborted ? 499 : 502;
              res.statusCode = this.#lastStatus;
            }
            if (!res.destroyed) res.end();
          })
          .finally(() => {
            res.off("close", disconnected);
          });
        active.add(handled);
        void handled.then(() => active.delete(handled));
      },
    );
    server.maxConnections = 4;
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(path, () => {
        server.off("error", reject);
        resolve();
      });
    });
    return async () => {
      lifetime.abort();
      const closed = new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      server.closeAllConnections();
      await Promise.all([closed, ...active]);
    };
  }

  async #request(
    req: IncomingMessage,
    res: ServerResponse,
    signal: AbortSignal,
  ): Promise<void> {
    if (req.method !== "POST" || req.url !== "/v1/responses") {
      res.writeHead(404).end();
      return;
    }
    if (this.#active || this.#calls >= this.#maximumCalls) {
      this.#exhausted = this.#calls >= this.#maximumCalls;
      this.#lastStatus = this.#exhausted ? 429 : 409;
      res.writeHead(this.#lastStatus).end();
      return;
    }
    if (signal.aborted) {
      res.writeHead(499).end();
      return;
    }
    this.#active = true;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > 4_194_304)
          throw new EvaluationFault(
            "provider",
            "RELAY_REQUEST_SIZE",
            "Provider request exceeded relay limit",
          );
        chunks.push(chunk);
      }
      const parsed = responseBody.safeParse(
        JSON.parse(Buffer.concat(chunks).toString("utf8")),
      );
      if (
        !parsed.success ||
        parsed.data.model !== this.#model ||
        (this.#reasoning !== null &&
          parsed.data.reasoning?.effort !== this.#reasoning)
      ) {
        this.#lastStatus = 400;
        res.writeHead(400).end();
        return;
      }
      this.#calls += 1;
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          authorization: "Bearer " + this.#key,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          ...parsed.data,
          store: false,
          max_output_tokens: this.#maxOutput,
        }),
      });
      this.#lastStatus = response.status;
      if (response.ok && parsed.data.reasoning?.effort)
        this.#efforts.add(parsed.data.reasoning.effort);
      res.writeHead(response.status, {
        "content-type":
          response.headers.get("content-type") ?? "application/json",
      });
      if (!response.body) {
        res.end();
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = "";
      const observe = async function* (relay: ResponsesRelay) {
        for (;;) {
          const item = await reader.read();
          if (item.done) break;
          const chunk = item.value;
          pending += decoder.decode(chunk, { stream: true });
          const lines = pending.split("\n");
          pending = (lines.pop() ?? "").slice(-262144);
          for (const line of lines) {
            if (line.startsWith("data: ") && line.length < 262144)
              relay.#observe(line.slice(6));
          }
          yield chunk;
        }
      };
      try {
        await pipeline(observe(this), res, { signal });
      } finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }
    } finally {
      this.#active = false;
    }
  }

  #observe(text: string): void {
    try {
      const decoded = responseEvent.safeParse(JSON.parse(text));
      if (decoded.success && decoded.data.response) {
        this.#models.add(decoded.data.response.model);
        const effort = decoded.data.response.reasoning?.effort;
        if (effort) this.#efforts.add(effort);
      }
    } catch {
      /* SSE heartbeats and sentinels do not carry a model identity. */
    }
  }
}
