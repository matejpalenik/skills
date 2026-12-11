import { AssertionError } from "node:assert";

try {
  const { verifyAcceptance } = await import("./acceptance.mjs");
  await verifyAcceptance();
  console.log(JSON.stringify({ result: "passed" }));
} catch (error) {
  const failed = error instanceof AssertionError;
  console.error(error.message);
  console.log(JSON.stringify({ result: failed ? "assertion-failed" : "execution-error" }));
  process.exitCode = failed ? 1 : 70;
}
