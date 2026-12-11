import { preview, invoice } from "./billing.mjs";

import { readFileSync } from "node:fs";
const input = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify({ preview: preview(input), total: invoice(input) }));
