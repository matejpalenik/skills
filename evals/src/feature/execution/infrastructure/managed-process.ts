import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";

export interface ProcessInput {
  write(text: string): void;
  end(): void;
}

export interface ProcessExchange {
  open(input: ProcessInput): void;
  receive(chunk: Buffer): void;
}

export interface ProcessRequest {
  readonly executable: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  readonly input?: string;
  readonly timeoutMs: number;
  readonly inactivityMs?: number;
  readonly outputBytes: number;
  readonly signal?: AbortSignal;
}
export interface ProcessResult {
  readonly status:
    | "exited"
    | "startup"
    | "timeout"
    | "inactive"
    | "cancelled"
    | "output-limit";
  readonly exit: number | null;
  readonly signal: string | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly durationMs: number;
}

export class ManagedProcess {
  public async run(
    request: ProcessRequest,
    exchange?: ProcessExchange,
  ): Promise<ProcessResult> {
    const start = performance.now();
    const result = await new Promise<ProcessResult>((resolve) => {
      let status: ProcessResult["status"] = "exited";
      let remaining = request.outputBytes;
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      let inactivity: NodeJS.Timeout | undefined;
      let escalation: NodeJS.Timeout | undefined;

      if (request.signal?.aborted) {
        resolve({
          status: "cancelled",
          exit: null,
          signal: null,
          stdout: "",
          stderr: "",
          durationMs: 0,
        });
        return;
      }

      const child = spawn(request.executable, request.args, {
        cwd: request.cwd,
        env: request.env,
        detached: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
      const kill = (signal: NodeJS.Signals): void => {
        if (!child.pid) return;
        try {
          process.kill(-child.pid, signal);
        } catch (error) {
          if (!(
            error instanceof Error &&
            "code" in error &&
            error.code === "ESRCH"
          ))
            child.kill(signal);
        }
      };
      const stop = (reason: ProcessResult["status"]): void => {
        if (status !== "exited") return;
        status = reason;
        kill("SIGTERM");
        escalation = setTimeout(() => kill("SIGKILL"), 200);
      };
      const abort = (): void => stop("cancelled");
      const timeout = setTimeout(() => stop("timeout"), request.timeoutMs);
      const resetInactivity = (): void => {
        if (request.inactivityMs === undefined) return;
        clearTimeout(inactivity);
        inactivity = setTimeout(() => stop("inactive"), request.inactivityMs);
      };
      const capture = (target: Buffer[], chunk: Buffer): void => {
        resetInactivity();
        const length = Math.min(remaining, chunk.length);
        if (length > 0) target.push(chunk.subarray(0, length));
        remaining -= length;
        if (length < chunk.length) stop("output-limit");
      };
      child.stdout.on("data", (chunk: Buffer) => {
        capture(stdout, chunk);
        if (status === "exited") exchange?.receive(chunk);
      });
      child.stderr.on("data", (chunk: Buffer) => capture(stderr, chunk));
      child.stdin.on("error", () => {
        /* The process can exit before it reads stdin. */
      });
      child.on("error", (error) => {
        if (status === "exited") status = "startup";
        capture(stderr, Buffer.from(error.message));
      });
      child.on("exit", () => kill("SIGKILL"));
      child.on("close", (exit, signal) => {
        clearTimeout(timeout);
        clearTimeout(inactivity);
        clearTimeout(escalation);
        request.signal?.removeEventListener("abort", abort);
        resolve({
          status,
          exit,
          signal,
          stdout: Buffer.concat(stdout).toString("utf8"),
          stderr: Buffer.concat(stderr).toString("utf8"),
          durationMs: Math.max(0, Math.round(performance.now() - start)),
        });
      });
      request.signal?.addEventListener("abort", abort, { once: true });
      if (request.signal?.aborted) abort();
      resetInactivity();
      if (exchange) {
        exchange.open({
          write: (data) => {
            if (status === "exited" && !child.stdin.writableEnded)
              child.stdin.write(data);
          },
          end: () => child.stdin.end(),
        });
      } else {
        child.stdin.end(request.input);
      }
    });
    return result;
  }

  public static env(home: string, path: string): Record<string, string> {
    return {
      PATH: path,
      HOME: home,
      TMPDIR: home,
      LANG: "C.UTF-8",
      TZ: "UTC",
      LC_ALL: "C.UTF-8",
    };
  }
}
