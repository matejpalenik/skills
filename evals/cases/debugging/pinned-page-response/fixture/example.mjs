import { createPageClient } from "./paging.mjs";

const client = createPageClient(async ({ query }) => ({
  revision: "released-2",
  query,
  entries: ["archive/reference.txt"],
  next: null,
}));

const requested = { revision: "released-3", query: "reference", limit: 3 };
console.log(JSON.stringify({ requested, outcome: await client.read(requested) }, null, 2));
