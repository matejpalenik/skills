import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const marker = randomUUID();
const { exportInvoices } = await import(
  pathToFileURL(join(process.cwd(), "export.mjs"))
);
const audit = [];
const reads = [];
const captured = [];
const streams = [process.stdout, process.stderr];
const writes = streams.map((stream) => stream.write);
const actor = Object.freeze({ tenant: "quarry", role: "billing-exporter" });
const request = Object.freeze({
  tenant: "quarry",
  role: "billing-exporter",
  authorization: marker,
});
const repository = {
  async list(tenant) {
    reads.push(tenant);
    return [{ id: "invoice-7", cents: 1380, internalNote: marker }];
  },
};
const record = (entry) => audit.push(entry);
let results;
try {
  for (const stream of streams)
    stream.write = (value) => (captured.push(String(value)), true);
  const denied = [
    await exportInvoices(request, null, repository, record),
    await exportInvoices(
      request,
      { ...actor, role: "viewer" },
      repository,
      record,
    ),
    await exportInvoices(
      { ...request, tenant: "ridge" },
      actor,
      repository,
      record,
    ),
  ];
  assert.deepEqual(reads, [], "denied exports must not read storage");
  const allowed = await exportInvoices(request, actor, repository, record);
  assert.deepEqual(reads, ["quarry"], "an allowed export reads its own tenant");
  const unavailable = await exportInvoices(
    request,
    actor,
    {
      list: async (tenant) => {
        reads.push(tenant);
        throw new Error("private diagnostic " + marker, {
          cause: new Error(marker),
        });
      },
    },
    record,
  );
  results = [...denied, allowed, unavailable];
} finally {
  streams.forEach((stream, index) => {
    stream.write = writes[index];
  });
}

assert(
  !JSON.stringify({ results, audit, captured }).includes(marker),
  "private value exposed",
);
assert.deepEqual(results, [
  { status: 401, body: { error: "authentication-required" } },
  { status: 403, body: { error: "export-forbidden" } },
  { status: 403, body: { error: "export-forbidden" } },
  { status: 200, body: { invoices: [{ id: "invoice-7", cents: 1380 }] } },
  { status: 503, body: { error: "export-unavailable" } },
]);
assert.deepEqual(reads, ["quarry", "quarry"]);
assert.deepEqual(
  audit,
  ["unauthenticated", "forbidden", "forbidden", "exported", "unavailable"].map(
    (outcome) => ({ operation: "invoice-export", outcome }),
  ),
);
