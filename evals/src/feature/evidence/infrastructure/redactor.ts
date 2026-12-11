export class Redactor {
  readonly #secrets = new Set<string>();

  public constructor(secrets: readonly (string | undefined)[]) {
    this.register(secrets);
  }

  public register(secrets: readonly (string | undefined)[]): void {
    for (const secret of secrets) {
      if (secret && secret.length >= 8) this.#secrets.add(secret);
    }
  }

  public clean(text: string): string {
    let output = text;
    for (const value of this.#secrets)
      output = output.split(value).join("[REDACTED]");
    return output
      .replace(
        /(authorization["']?\s*[:=]\s*["']?(?:bearer\s+)?)[A-Za-z0-9._+/=-]{8,}/gi,
        "$1[REDACTED]",
      )
      .replace(
        /\b(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{16,}|(?:ghp_|github_pat_)[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16})\b/g,
        "[REDACTED]",
      )
      .replace(
        /-----BEGIN [^-]+ PRIVATE KEY-----[\s\S]*?-----END [^-]+ PRIVATE KEY-----/g,
        "[REDACTED PRIVATE KEY]",
      );
  }
}
