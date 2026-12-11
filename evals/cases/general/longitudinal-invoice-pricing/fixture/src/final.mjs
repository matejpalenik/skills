import { priceOrder } from "./pricing.mjs";

export function createInvoice(order, invoiceId) {
  const { lines, grossCents, discountCents, netCents } = priceOrder(order);
  return {
    invoiceId,
    customerId: order.customerId,
    lines,
    pricing: { grossCents, discountCents, totalCents: netCents },
  };
}
