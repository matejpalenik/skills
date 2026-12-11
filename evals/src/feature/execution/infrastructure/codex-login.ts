import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { EvaluationFault } from "../../../shared/fault.js";
import type { Redactor } from "../../evidence/infrastructure/redactor.js";

const login = z.object({
  auth_mode: z.literal("chatgpt"),
  tokens: z.object({
    access_token: z.string().min(8),
    id_token: z.string().min(8),
    refresh_token: z.string(),
    account_id: z.string().min(1),
  }),
});
const expiration = z.object({ exp: z.number().int().positive() });

export class CodexLogin {
  private constructor() {}

  public static async prepare(
    home: string,
    redactor: Redactor,
    validForMs: number,
    now = Date.now(),
  ): Promise<string> {
    const invalid = new EvaluationFault(
      "provider",
      "CODEX_LOGIN_REQUIRED",
      "Native Codex requires a private file-backed ChatGPT login. Run codex login on this Mac.",
    );
    const source = await open(
      join(home, "auth.json"),
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    ).catch(() => {
      throw invalid;
    });
    let value: unknown;
    try {
      const metadata = await source.stat();
      if (
        !metadata.isFile() ||
        metadata.nlink !== 1 ||
        metadata.uid !== process.getuid?.() ||
        (metadata.mode & 0o077) !== 0 ||
        metadata.size > 65536
      )
        throw invalid;
      const bytes = await source.readFile();
      if (bytes.length !== metadata.size) throw invalid;
      value = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw invalid;
    } finally {
      await source.close();
    }
    const cache = login.safeParse(value);
    if (!cache.success) throw invalid;
    const tokens = cache.data.tokens;
    redactor.register([
      tokens.access_token,
      tokens.id_token,
      tokens.refresh_token,
    ]);
    const payload = tokens.access_token.split(".")[1];
    let exp: number | undefined;
    try {
      if (payload) {
        exp = expiration.safeParse(
          JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
        ).data?.exp;
      }
    } catch {
      throw invalid;
    }
    if (!exp || exp * 1000 <= now + validForMs) {
      throw new EvaluationFault(
        "provider",
        "CODEX_LOGIN_EXPIRES",
        "Refresh the Codex sign-in before the bounded native evaluation.",
      );
    }
    return JSON.stringify({
      auth_mode: "chatgpt",
      OPENAI_API_KEY: null,
      tokens: { ...tokens, refresh_token: "" },
      last_refresh: new Date(now).toISOString(),
    });
  }
}
