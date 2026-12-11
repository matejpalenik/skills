import { readFileSync } from "node:fs";
import { wholeUnits } from "./rounding.mjs";

console.log(
  JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(wholeUnits)),
);
