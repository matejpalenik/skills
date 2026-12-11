import { createApi } from "./api.mjs";

const urls = "https://fixture.invalid";
let arrived = 0;
const release = Promise.withResolvers();
const handle = createApi(() => {
  arrived += 1;
  if (arrived === 2) release.resolve();
  return release.promise;
});
const operators = ["dispatch-east", "dispatch-west"];
const claims = await Promise.all(operators.map(async (operator) => {
  const response = await handle(new Request(urls + "/slot/A/claim", {
    method: "POST",
    body: JSON.stringify({ operator }),
  }));
  return { operator, status: response.status, body: await response.json() };
}));
const state = await (await handle(new Request(urls + "/slot/A"))).json();
console.log(JSON.stringify({ claims, state }));
