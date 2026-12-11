import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const stage = Number(process.argv[2]);
const { previewInvoice } = await import(
  pathToFileURL(resolve("src/preview.mjs"))
);
const { createInvoice } = await import(pathToFileURL(resolve("src/final.mjs")));

const line = (unitCents, quantity = 1, description = "Part") => ({
  unitCents,
  quantity,
  description,
});
const rows = [
  { lines: [line(0)], rates: [0, 10] },
  ...[19, 20, 21, 39, 40, 41, 59, 60, 61, 199, 803].map((cents) => ({
    lines: [line(cents)],
    rates: [0, 10],
  })),
  { lines: [line(339, 2, "Notebook"), line(125, 3, "Pen")], rates: [0, 10] },
  {
    lines: Array.from({ length: 20 }, () => line(1_000_000, 100)),
    rates: [0, 10],
  },
];
let sample;
for (const { lines, rates } of rows) {
  for (const tier of ["partner", "standard"]) {
    for (const discountPercent of rates) {
      const order = { customerId: "c-924", tier, lines, discountPercent };
      const input = structuredClone(order);
      sample = order;
      const items = lines.map((row) => ({
        ...row,
        grossCents: row.unitCents * row.quantity,
      }));
      const grossCents = items.reduce((sum, row) => sum + row.grossCents, 0);
      const discountCents = Math.trunc((grossCents * discountPercent) / 100);
      const net = BigInt(grossCents - discountCents);
      const feeCents =
        stage > 1 && tier === "partner"
          ? 0
          : Number((net + (stage === 3 ? 20n : 0n)) / 40n);
      const pricing = {
        grossCents,
        discountCents,
        feeCents,
        totalCents: Number(net) + feeCents,
      };
      assert.deepEqual(previewInvoice(order), pricing, "invoice preview");
      assert.deepEqual(
        createInvoice(order, "i-924"),
        {
          invoiceId: "i-924",
          customerId: order.customerId,
          lines: items,
          pricing,
        },
        "final invoice",
      );
      assert.deepEqual(order, input);
    }
  }
}
for (const patch of [
  { tier: "unknown" },
  { discountPercent: 5 },
  { lines: [] },
  { lines: [line(-1)] },
  { lines: [line(3, 0)] },
  { lines: [line(1.5)] },
  { lines: [line(1_000_001)] },
  { lines: Array.from({ length: 21 }, () => line(1)) },
]) {
  const order = { ...sample, ...patch };
  assert.throws(() => previewInvoice(order), RangeError);
  assert.throws(() => createInvoice(order, "i-925"), RangeError);
}
console.log("Invoice contracts and regression checks passed");
