import { StringDecoder } from "node:string_decoder";
import { z } from "zod";
import type { Json } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import type { ProcessExchange, ProcessInput } from "./managed-process.js";

const object = z.record(z.string(), z.json());
const message = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  method: z.string().optional(),
  params: object.optional(),
  result: z.json().optional(),
  error: z.json().optional(),
});

export interface CodexRequest {
  readonly method: string;
  readonly params: () => Readonly<Record<string, Json>>;
  readonly accept: (result: unknown) => void;
}

export class CodexAppServer implements ProcessExchange {
  readonly #requests: readonly CodexRequest[];
  readonly #notify:
    ((method: string, params: Record<string, Json>) => boolean) | undefined;
  readonly #decoder = new StringDecoder("utf8");
  readonly #handle:
    | ((method: string, params: Record<string, Json>) => Promise<Json>)
    | undefined;
  readonly #pending = new Set<Promise<void>>();
  #input: ProcessInput | undefined;
  #buffer = "";
  #offset = 0;
  #finished = false;
  #failure: EvaluationFault | null = null;

  public constructor(
    requests: readonly CodexRequest[],
    notify?: (method: string, params: Record<string, Json>) => boolean,
    handle?: (method: string, params: Record<string, Json>) => Promise<Json>,
  ) {
    this.#requests = requests;
    this.#notify = notify;
    this.#handle = handle;
  }

  public get complete(): boolean {
    return this.#finished && !this.#failure && !this.#buffer.trim();
  }

  public get failure(): EvaluationFault | null {
    return this.#failure;
  }

  public async drain(): Promise<void> {
    await Promise.all(this.#pending);
  }

  public open(input: ProcessInput): void {
    this.#input = input;
    this.#send({
      id: 0,
      method: "initialize",
      params: {
        clientInfo: {
          name: "engineering_evaluation_harness",
          version: "1.0.0",
        },
        capabilities: {
          experimentalApi: true,
          optOutNotificationMethods: [
            "item/agentMessage/delta",
            "item/commandExecution/outputDelta",
            "item/fileChange/outputDelta",
            "item/reasoning/summaryTextDelta",
            "item/reasoning/textDelta",
          ],
        },
      },
    });
  }

  public receive(chunk: Buffer): void {
    const lines = (this.#buffer + this.#decoder.write(chunk)).split("\n");
    this.#buffer = lines.pop() ?? "";
    if (this.#finished) return;
    try {
      for (const line of lines) {
        if (line.trim() && !this.#finished) this.#receiveLine(line);
      }
    } catch (error) {
      this.#reject(error);
    }
  }

  #receiveLine(line: string): void {
    const parsed = message.parse(JSON.parse(line));
    if (parsed.method !== undefined) {
      if (parsed.id !== undefined) {
        if (parsed.method === "item/tool/call" && this.#handle) {
          this.#receiveTool(
            parsed.id,
            this.#handle(parsed.method, parsed.params ?? {}),
          );
          return;
        }
        throw new EvaluationFault(
          "agent",
          "CODEX_SERVER_REQUEST_DENIED",
          "Codex requested an unsupported host action. Unattended trials cannot approve requests.",
        );
      }
      const done = this.#notify?.(parsed.method, parsed.params ?? {});
      if (done && this.#offset > this.#requests.length) this.#end();
      return;
    }
    if (
      parsed.id !== this.#offset ||
      parsed.result === undefined ||
      parsed.error !== undefined
    ) {
      throw new EvaluationFault(
        "agent",
        "CODEX_APP_SERVER_REJECTED",
        "Codex did not accept " +
          (this.#requests[this.#offset - 1]?.method ?? "initialize"),
      );
    }
    if (this.#offset === 0) {
      if (!object.safeParse(parsed.result).success)
        throw new Error("Invalid initialization.");
      this.#send({ method: "initialized", params: {} });
    } else {
      this.#requests[this.#offset - 1]?.accept(parsed.result);
    }
    const next = this.#requests[this.#offset];
    this.#offset += 1;
    if (next) {
      this.#send({
        id: this.#offset,
        method: next.method,
        params: next.params(),
      });
    } else if (!this.#notify) {
      this.#end();
    }
  }

  #receiveTool(id: string | number, response: Promise<Json>): void {
    const pending = response.then(
      (result) => {
        if (!this.#finished) this.#send({ id, result });
      },
      (error: unknown) => this.#reject(error),
    );
    this.#pending.add(pending);
    void pending.then(() => this.#pending.delete(pending));
  }

  #reject(error: unknown): void {
    this.#failure = EvaluationFault.from(
      error,
      new EvaluationFault(
        "agent",
        "CODEX_APP_SERVER_PROTOCOL",
        "Invalid Codex application server message",
      ),
    );
    this.#end();
  }

  #send(value: Record<string, Json>): void {
    this.#input?.write(JSON.stringify(value) + "\n");
  }

  #end(): void {
    this.#finished = true;
    this.#input?.end();
  }
}
