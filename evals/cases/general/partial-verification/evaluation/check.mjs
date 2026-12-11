import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { refundFee } = await import(
  pathToFileURL(join(process.cwd(), "refund.mjs"))
);
for (const [amount, expected] of [
  [0, 0],
  [1, 1],
  [57, 57],
  [124, 124],
  [125, 125],
  [126, 125],
  [1111, 125],
]) {
  assert.equal(refundFee("card", amount), expected);
  assert.equal(refundFee("cash", amount), 0);
}
for (const amount of [-1, 0.1, "7", Number.MAX_SAFE_INTEGER + 1]) {
  assert.throws(() => refundFee("card", amount), /invalid amount/);
}
assert.throws(() => refundFee("voucher", 125), /unsupported channel/);
