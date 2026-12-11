import assert from "node:assert/strict";
import { refundFee } from "./refund.mjs";

assert.equal(refundFee("card", 75), 75);
assert.equal(refundFee("card", 750), 125);
assert.equal(refundFee("cash", 500), 0);
console.log("Refund contract passed");
