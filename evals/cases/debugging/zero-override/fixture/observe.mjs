import { preferredDiscount } from "./pricing.mjs";

import { readFileSync } from "node:fs";
const input = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify(input.map(preferredDiscount)));
