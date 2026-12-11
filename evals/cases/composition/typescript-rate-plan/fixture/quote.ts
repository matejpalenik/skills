export type Result = { readonly ok: true; readonly price: number } | { readonly ok: false; readonly code: "invalid" };
export function quote(version: unknown, quantity: unknown): Result {
  if (version !== 1 || typeof quantity !== "number") return { ok: false, code: "invalid" };
  return { ok: true, price: quantity * 2 };
}
