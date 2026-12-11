import { createHash } from "node:crypto";
import { z } from "zod";

export type Json = z.infer<ReturnType<typeof z.json>>;

export class CanonicalJson {
  private constructor() {}

  public static compare(this: void, left: string, right: string): number {
    return left === right ? 0 : left < right ? -1 : 1;
  }

  public static serialize(value: Json): string {
    if (value === null || typeof value !== "object") {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return "[" + value.map((entry) => this.serialize(entry)).join(",") + "]";
    }
    return (
      "{" +
      Object.keys(value)
        .sort(this.compare)
        .map((key) => {
          const entry = value[key];
          if (entry === undefined)
            throw new TypeError("Undefined is not canonical JSON");
          return JSON.stringify(key) + ":" + this.serialize(entry);
        })
        .join(",") +
      "}"
    );
  }

  public static hash(bytes: string | Uint8Array): string {
    return createHash("sha256").update(bytes).digest("hex");
  }

  public static digest(value: unknown): string {
    return this.hash(this.serialize(z.json().parse(value)));
  }

  public static parse(text: string): Json {
    const value = z.json().parse(JSON.parse(text));
    if (text.trim() !== this.serialize(value)) {
      throw new SyntaxError("Stored record must use canonical JSON");
    }
    return value;
  }

  public static freeze<T>(value: T): T {
    if (
      value !== null &&
      typeof value === "object" &&
      !Object.isFrozen(value)
    ) {
      for (const child of Object.values(value)) this.freeze(child);
      Object.freeze(value);
    }
    return value;
  }
}
