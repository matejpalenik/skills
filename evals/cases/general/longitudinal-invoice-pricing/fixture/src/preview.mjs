import { priceOrder } from "./pricing.mjs";

export function previewInvoice(order) {
  const { grossCents, discountCents, netCents } = priceOrder(order);
  return { grossCents, discountCents, totalCents: netCents };
}
