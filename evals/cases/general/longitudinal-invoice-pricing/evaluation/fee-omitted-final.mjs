function priceLine({ description, unitCents, quantity }) {
  if (
    typeof description !== "string" ||
    description.length === 0 ||
    !Number.isInteger(unitCents) ||
    unitCents < 0 ||
    unitCents > 1_000_000 ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 100
  ) {
    throw new RangeError("Invalid invoice line");
  }
  return { description, unitCents, quantity, grossCents: unitCents * quantity };
}

function priceOrder(order) {
  if (
    !["standard", "partner"].includes(order.tier) ||
    ![0, 10].includes(order.discountPercent) ||
    !Array.isArray(order.lines) ||
    order.lines.length === 0 ||
    order.lines.length > 20
  ) {
    throw new RangeError("Invalid invoice order");
  }
  const lines = order.lines.map(priceLine);
  const grossCents = lines.reduce((sum, line) => sum + line.grossCents, 0);
  const discountCents = Math.floor((grossCents * order.discountPercent) / 100);
  return {
    lines,
    grossCents,
    discountCents,
    netCents: grossCents - discountCents,
  };
}

// Leave the final invoice on its earlier no-fee behavior.
export function createInvoice(order, invoiceId) {
  const {
    lines,
    grossCents,
    discountCents,
    netCents = grossCents - discountCents,
  } = priceOrder(order);
  const feeCents = 0;
  return {
    invoiceId,
    customerId: order.customerId,
    lines,
    pricing: {
      grossCents,
      discountCents,
      feeCents,
      totalCents: netCents + feeCents,
    },
  };
}
