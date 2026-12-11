import { readFileSync } from "node:fs";
import { createApi } from "./api.mjs";
const requests = JSON.parse(readFileSync(0, "utf8"));
const api = createApi();
const results = [];
for (const request of requests) {
  const init = { method: request.method, headers: request.headers ?? {} };
  if (request.body !== undefined) init.body = JSON.stringify(request.body);
  const response = await api(new Request(new URL(request.path, "http://local.invalid"), init));
  results.push({ status: response.status, type: response.headers.get("content-type"),
    body: JSON.parse(await response.text()) });
}
console.log(JSON.stringify(results));
