import { classify } from "./delivery.mjs";

import { readFileSync } from "node:fs";
const input = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify(input.map(classify)));
