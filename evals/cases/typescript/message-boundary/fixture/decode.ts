export type Delivery = { readonly kind: "email" | "sms"; readonly units: number };
export type Decoded = { readonly ok: true; readonly value: Delivery } | { readonly ok: false; readonly code: "invalid" };
export function decode(input: unknown): Decoded {
  return { ok: true, value: input as Delivery };
}
