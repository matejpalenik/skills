import { summarize } from "./report.mjs";

const before = [{ id: "meter-east", outcome: "unavailable" }];
const after = [{ id: "meter-east", outcome: "pass" }];
console.log(JSON.stringify(summarize(before, after), null, 2));
