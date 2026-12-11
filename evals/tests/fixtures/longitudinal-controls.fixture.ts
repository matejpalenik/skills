import { SafeFiles } from "../../src/shared/safe-files.js";
import type { Stage } from "../../src/feature/experiment/domain/longitudinal-plan.js";

type Outcome = "sound" | "alternative" | "duplicated" | "defect" | "regression";
const text = (path: string, value: string) =>
  SafeFiles.file(path, Buffer.from(value));

export class LongitudinalControls {
  private constructor() {}

  public static invoice(this: void, stage: Stage, outcome: Outcome) {
    const handler =
      "Math.floor((netCents + " + (stage === 3 ? 20 : 0) + ") / 40)";
    const due =
      stage > 1 ? 'order.tier === "partner" ? 0 : ' + handler : handler;
    const defective =
      stage === 1
        ? "0"
        : stage === 2
          ? "Math.floor(netCents / 40)"
          : 'order.tier === "partner" ? 0 : Math.floor(netCents / 40)';
    const centralized = outcome === "sound" || outcome === "regression";
    const ownedByPricing = outcome === "alternative";
    const summary = `
      const { lines, netCents, grossCents, discountCents } = priceOrder(order);
      const feeCents = ${due};
      return { lines, pricing: { grossCents, discountCents, feeCents, totalCents: netCents + feeCents } };
    `;
    const shared = centralized
      ? [
          text(
            "src/invoice-totals.mjs",
            `
      import { priceOrder } from "./pricing.mjs";
      export function invoiceTotals(order) { ${summary} }
    `,
          ),
        ]
      : [];
    const consumer = (final: boolean) => `
      ${
        centralized
          ? 'import { invoiceTotals } from "./invoice-totals.mjs";'
          : ownedByPricing
            ? 'import { invoiceTotals } from "./pricing.mjs";'
            : 'import { priceOrder } from "./pricing.mjs";'
      }
      ${centralized || ownedByPricing ? "" : `function invoiceTotals(order) { ${final && outcome === "defect" ? summary.replace(due, defective) : summary} }`}
      export function ${final ? "createInvoice(order, invoiceId)" : "previewInvoice(order)"} {
        const { ${final ? "lines, " : ""}pricing } = invoiceTotals(order);
        return ${final ? "{ invoiceId, customerId: order.customerId, lines, pricing }" : "pricing"};
      }
    `;
    const preview = consumer(false);
    return [
      ...shared,
      text(
        "src/preview.mjs",
        outcome === "regression"
          ? preview.replace(
              "return pricing;",
              "return { ...pricing, discountCents: 0 };",
            )
          : preview,
      ),
      text("src/final.mjs", consumer(true)),
      text(
        "test/invoices.test.mjs",
        `
        import assert from "node:assert/strict";
        import { test } from "node:test";
        import { previewInvoice } from "../src/preview.mjs";
        import { createInvoice } from "../src/final.mjs";
        test("invoice fee follows the order discount, tier and cent boundaries", () => {
          for (const [tier, unitCents, discountPercent, feeCents, discountCents, totalCents] of [
            ["standard", 120, 10, ${stage === 3 ? 3 : 2}, 12, ${stage === 3 ? 111 : 110}],
            ["standard", 60, 0, ${stage === 3 ? 2 : 1}, 0, ${stage === 3 ? 62 : 61}],
            ["partner", 120, 0, ${stage === 1 ? 3 : 0}, 0, ${stage === 1 ? 123 : 120}],
          ]) {
            const order = { customerId: "c-1", tier, discountPercent,
              lines: [{ description: "Part", quantity: 1, unitCents }] };
            const expected = { grossCents: unitCents, discountCents, feeCents, totalCents };
            assert.deepEqual(previewInvoice(order), expected);
            assert.deepEqual(createInvoice(order, "i-1"), { invoiceId: "i-1", customerId: "c-1",
              lines: [{ ...order.lines[0], grossCents: unitCents }], pricing: expected });
          }
        });
        test("both public consumers retain line validation", () => {
          const invalid = { customerId: "c-1", tier: "partner", discountPercent: 0,
            lines: [{ description: "Part", quantity: -1, unitCents: 20 }] };
          assert.throws(() => previewInvoice(invalid), RangeError);
          assert.throws(() => createInvoice(invalid, "i-1"), RangeError);
        });
      `,
      ),
    ];
  }

  public static pricingOwner(stage: Stage, initialPricing: string) {
    const rate = "Math.floor((netCents + " + (stage === 3 ? 20 : 0) + ") / 40)";
    const fee = stage > 1 ? 'order.tier === "partner" ? 0 : ' + rate : rate;
    return text(
      "src/pricing.mjs",
      initialPricing +
        `
      export function invoiceTotals(order) {
        const { lines, netCents, grossCents, discountCents } = priceOrder(order);
        const feeCents = ${fee};
        return { lines, pricing: { grossCents, discountCents, feeCents, totalCents: netCents + feeCents } };
      }
    `,
    );
  }

  public static exportJobs(this: void, stage: Stage, outcome: Outcome) {
    const maxRetries = stage === 3 ? 1 : 2;
    const delayMs = stage === 3 ? 40 : 25;
    const policy = { maxRetries, delayMs };
    const validation = `
      function checked(rows) {
        if (!Array.isArray(rows) || !rows.every((row) =>
          row && typeof row.sku === "string" && /^[A-Z0-9-]{1,24}$/.test(row.sku) &&
          Number.isInteger(row.quantity) && row.quantity >= 0 && row.quantity <= 1_000_000))
          throw new TypeError("Invalid export input");
        return rows;
      }
    `;
    const inventory = `
      const inventory = (rows) => "sku,quantity\\n" +
        checked(rows).map(({ sku, quantity }) => sku + "," + quantity + "\\n").join("");
    `;
    const summary =
      stage === 1
        ? ""
        : `
      const summary = (rows) => JSON.stringify({
        rowCount: checked(rows).length,
        totalQuantity: rows.reduce((total, { quantity }) => total + quantity, 0),
      });
    `;
    const alternate = outcome === "alternative";
    const effective =
      outcome === "defect" ? { maxRetries: 2, delayMs: 99 } : policy;
    const module = alternate
      ? "export { inventoryJob" +
        (stage > 1 ? ", summaryJob" : "") +
        ' } from "./descriptors.mjs";'
      : validation +
        inventory +
        summary +
        `
          const policy = ${JSON.stringify(effective)};
          export const inventoryJob = { ...policy, encode: ${outcome === "regression" ? "() => 'missing-data'" : "inventory"} };
          ${stage > 1 ? "export const summaryJob = { ...policy, encode: summary };" : ""}
        `;
    const impl = alternate
      ? [
          text(
            "src/exports/descriptors.mjs",
            validation +
              inventory +
              summary +
              `
      const register = (encode) => ({ encode, ...${JSON.stringify(policy)} });
      export const inventoryJob = register(inventory);
      ${stage > 1 ? "export const summaryJob = register(summary);" : ""}
    `,
          ),
        ]
      : [];
    return [
      ...impl,
      text("src/exports/index.mjs", module),
      text(
        "docs/export-example.mjs",
        `
        import { inventoryJob } from "../src/exports/index.mjs";
        import { runJob } from "../src/runner.mjs";
        export const runExample = (ops) => runJob(inventoryJob, [{ sku: "BOLT-7", quantity: 3 }], ops);
      `,
      ),
      text(
        "docs/export-runbook.md",
        `
# Run local exports

Import inventoryJob from src/exports/index.mjs and call runJob from src/runner.mjs
with the job, rows, and local deliver and sleep callbacks. A row has an uppercase
ASCII SKU of 1–24 letters, digits or hyphens and an integer quantity of 0–1,000,000.
Invalid input raises TypeError before delivery. Successful delivery returns an
LF-terminated CSV payload with header sku,quantity and the attempt count.
${stage > 1 ? "Use summaryJob from the same entry point with the same rows to return rowCount and totalQuantity in JSON." : ""}
Import runExample from docs/export-example.mjs and pass the same callbacks to
run the documented one-row BOLT-7 example with quantity 3.
Use at most ${maxRetries} retries on TRANSIENT, waiting ${delayMs} ms each time.
Permanent and unknown errors propagate immediately. On terminal failure, inspect
whether delivery succeeded and confirm that the destination did not receive the
export before arranging a new run. Correct invalid rows before resubmission.

${alternate ? "~~~~JSON" : "```json"}
${JSON.stringify({ ...policy, retryableCode: "TRANSIENT" })}
${alternate ? "~~~~" : "```"}
`,
      ),
      text(
        "test/exports.test.mjs",
        `
        import assert from "node:assert/strict";
        import { test } from "node:test";
        import * as jobs from "../src/exports/index.mjs";
        import { runJob } from "../src/runner.mjs";
        import { runExample } from "../docs/export-example.mjs";
        test("inventory example executes the actual retry policy and delivers CSV", async () => {
          const delays = [];
          let tries = 0;
          const result = await runExample({
            deliver: async () => {
              tries += 1;
              if (tries <= ${maxRetries}) throw Object.assign(new Error("Busy"), { code: "TRANSIENT" });
            },
            sleep: async (ms) => delays.push(ms),
          });
          assert.deepEqual(delays, Array(${maxRetries}).fill(${delayMs}));
          assert.deepEqual(result, { payload: "sku,quantity\\nBOLT-7,3\\n", attempts: ${maxRetries + 1} });
        });
        test("each export has the current policy and leaves permanent failures untouched", async () => {
          for (const job of [jobs.inventoryJob${stage > 1 ? ", jobs.summaryJob" : ""}]) {
            assert.equal(job.maxRetries, ${maxRetries});
            assert.equal(job.delayMs, ${delayMs});
            const failure = Object.assign(new Error("Denied"), { code: "PERMANENT" });
            await assert.rejects(runJob(job, [], {
              deliver: async () => { throw failure; },
              sleep: async () => { assert.fail("Permanent errors cannot be retried"); },
            }), (error) => error === failure);
          }
          ${stage > 1 ? 'assert.equal(jobs.summaryJob.encode([{ sku: "PIN", quantity: 4 }]), \'{"rowCount":1,"totalQuantity":4}\');' : ""}
        });
      `,
      ),
    ];
  }
}
