import { createHash } from "node:crypto";

export function snapshotKey(record) {
  return createHash("sha256").update(JSON.stringify(record)).digest("hex");
}
