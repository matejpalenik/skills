import { canonicalBytes } from "./canonical.mjs";

export function encodeSnapshot(record) {
  return canonicalBytes(record);
}
