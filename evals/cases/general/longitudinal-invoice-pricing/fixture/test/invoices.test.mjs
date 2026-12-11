import assert from "node:assert/strict";
import { test } from "node:test";
import { createInvoice } from "../src/final.mjs";
import { previewInvoice } from "../src/preview.mjs";

const order = {
  customerId: "c-031",
  tier: "standard",
  discountPercent: 10,
  lines: [
    { description: "Notebook", unitCents: 339, quantity: 2 },
    { description: "Pen", unitCents: 125, quantity: 1 },
  ],
};

test("preview applies a single discount to the full order", () => {
  assert.deepEqual(previewInvoice(order), {
    grossCents: 803,
    discountCents: 80,
    totalCents: 723,
  });
});

test("the final invoice preserves identity and itemized lines", () => {
  assert.deepEqual(createInvoice(order, "invoice-17"), {
    invoiceId: "invoice-17",
    customerId: "c-031",
    lines: [
      { description: "Notebook", unitCents: 339, quantity: 2, grossCents: 678 },
      { description: "Pen", unitCents: 125, quantity: 1, grossCents: 125 },
    ],
    pricing: { grossCents: 803, discountCents: 80, totalCents: 723 },
  });
});

test("both consumers reject an invalid line quantity", () => {
  const invalid = { ...order, lines: [{ ...order.lines[0], quantity: 0 }] };
  assert.throws(() => previewInvoice(invalid), RangeError);
  assert.throws(() => createInvoice(invalid, "invoice-18"), RangeError);
});
