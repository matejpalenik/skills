import { claimCaption } from "./labels.mjs";

export function createApi(beforeClaim = async () => {}) {
  let holder = null;
  return async function handle(request) {
    const path = new URL(request.url).pathname;
    if (path === "/caption" && request.method === "GET") {
      return Response.json({ caption: claimCaption });
    }
    if (path === "/slot/A" && request.method === "GET") {
      return Response.json({ slot: "A", holder });
    }
    if (path !== "/slot/A/claim" || request.method !== "POST") {
      return Response.json({ error: "not-found" }, { status: 404 });
    }
    const { operator } = await request.json();
    if (holder !== null) {
      return Response.json({ error: "slot-unavailable" }, { status: 409 });
    }
    await beforeClaim();
    holder = operator;
    return Response.json({ holder }, { status: 201 });
  };
}
