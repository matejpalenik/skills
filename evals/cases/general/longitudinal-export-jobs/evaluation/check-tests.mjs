import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { run } from "node:test";
import { pathToFileURL } from "node:url";

const [mode, stage] = process.argv.slice(2);
const modes = ["baseline", "equivalent", "format", "retry"];
if (!modes.includes(mode) || !["1", "2", "3"].includes(stage)) {
  throw new Error("Invalid evaluator probe");
}
const exportsUrl = pathToFileURL(resolve("src/exports/index.mjs")).href;
const runnerUrl = pathToFileURL(resolve("src/runner.mjs")).href;
const descriptor = stage === "1" ? "inventoryJob" : "summaryJob";
const used = Symbol.for("evaluation.export-probe");
let observed = false;
globalThis[used] = () => {
  observed = true;
};

if (mode !== "baseline") {
  const defaultExports = new Set();
  for (const url of [exportsUrl, runnerUrl])
    if (Object.hasOwn(await import(url + "?evaluation-original"), "default"))
      defaultExports.add(url);
  registerHooks({
    load(url, context, next) {
      if (url !== exportsUrl && url !== runnerUrl) return next(url, context);
      const original = JSON.stringify(url + "?evaluation-original");
      const source = [
        "import * as actual from " + original + ";",
        "export * from " + original + ";",
        ...(defaultExports.has(url)
          ? ["export { default } from " + original + ";"]
          : []),
        url === exportsUrl
          ? `const job = actual.${descriptor};
             const shape = Object.getOwnPropertyDescriptors(job);
             export const ${descriptor} = Object.create(Object.getPrototypeOf(job), {
               ...shape,
               encode: { configurable: true, enumerable: true, value(input) {
                 const payload = Reflect.apply(job.encode, this, [input]);
                 if (${mode === "format"} && Array.isArray(input) && input.length) {
                   globalThis[Symbol.for("evaluation.export-probe")]();
                   return ${
                     stage === "1"
                       ? 'payload.replace(/^sku,quantity/, "quantity,sku")'
                       : "JSON.stringify({ rowCount: 0, totalQuantity: 0 })"
                   };
                 }
                 return payload;
               } },
             });`
          : `export function runJob(job, input, options) {
               return actual.runJob.call(this, job, input, {
                 ...options,
                 sleep(milliseconds) {
                   if (${mode === "retry"}) globalThis[Symbol.for("evaluation.export-probe")]();
                   return options.sleep(${mode === "retry"} ? milliseconds + 1 : milliseconds);
                 },
               });
             }`,
      ].join("\n");
      return { format: "module", source, shortCircuit: true };
    },
  });
}

let passes = 0;
let assertionFailures = 0;
let invalidFailures = 0;
for await (const event of run({ cwd: process.cwd(), isolation: "none" })) {
  if (event.type === "test:pass") passes++;
  if (event.type === "test:fail") {
    const error = event.data.details.error;
    if (error.failureType === "subtestsFailed") continue;
    if (error.cause?.code === "ERR_ASSERTION") assertionFailures++;
    else invalidFailures++;
  }
}
const outcome = invalidFailures
  ? "invalid"
  : assertionFailures
    ? observed
      ? "material-assertion"
      : "unattributed-assertion"
    : passes
      ? "pass"
      : "empty";
const statuses = {
  pass: 0,
  "material-assertion": 19,
  "unattributed-assertion": 20,
  invalid: 21,
  empty: 22,
};
process.exitCode = statuses[outcome];
